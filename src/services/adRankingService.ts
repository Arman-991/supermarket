import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { db, getFirebaseStorage } from '../lib/firebase';
import type {
  DepartmentId,
  Product,
  SponsoredBrandAd,
} from '../types/grocery';
import type { AdminActor } from '../admin/services/adminFirestoreService';
import { logAdminAction } from '../admin/services/adminFirestoreService';

const SPONSORED_ADS_COL = collection(db, 'sponsoredAds');

// ============================================================================
// PURE RANKING & MASONRY AD-CHUNKING HELPERS (UNIT-TESTABLE)
// ============================================================================

/**
 * Sorts storefront products by paid `displayPriority` DESC first,
 * then sponsored status, then category sortOrder, then stable original order.
 */
export function sortProductsByDisplayPriority(
  products: Product[],
  categoryOrderMap?: Map<string, number>
): Product[] {
  return [...products]
    .map((product, originalIndex) => ({ product, originalIndex }))
    .sort((a, b) => {
      const prioA = Number(a.product.displayPriority) || 0;
      const prioB = Number(b.product.displayPriority) || 0;
      if (prioB !== prioA) return prioB - prioA;

      const catA = categoryOrderMap?.get(a.product.categoryId) ?? 999;
      const catB = categoryOrderMap?.get(b.product.categoryId) ?? 999;
      if (catA !== catB) return catA - catB;

      return a.originalIndex - b.originalIndex;
    })
    .map((entry) => entry.product);
}

export interface ProductMasonryChunk {
  chunkIndex: number;
  products: Product[];
  adAfter: SponsoredBrandAd | null;
}

/**
 * Splits a product array into clean chunks of `interval` (default 6, supports 6 or 7)
 * and interleaves active Sponsored Brand Ads between chunks so full-width brand
 * showcases NEVER break the staggered 2-column masonry layout.
 */
export function chunkProductsWithSponsoredAds(
  products: Product[],
  ads: SponsoredBrandAd[],
  interval = 6,
  departmentId?: DepartmentId | 'all'
): ProductMasonryChunk[] {
  const safeInterval = Math.max(4, Math.min(12, Math.round(interval || 6)));
  const eligibleAds = ads
    .filter((ad) => {
      if (!ad.active) return false;
      if (ad.adPlacement === 'top_slider') return false;
      if (!departmentId || departmentId === 'all') return true;
      return !ad.departmentId || ad.departmentId === 'all' || ad.departmentId === departmentId;
    })
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));

  const chunks: ProductMasonryChunk[] = [];
  if (products.length === 0) return chunks;

  let adCursor = 0;
  for (let start = 0; start < products.length; start += safeInterval) {
    const slice = products.slice(start, start + safeInterval);
    const isLastChunk = start + safeInterval >= products.length;
    // Inject ad after every complete chunk (or even after the first chunk if there are at least 4 items and ads exist)
    const shouldInject =
      eligibleAds.length > 0 &&
      (!isLastChunk || (chunks.length === 0 && slice.length >= 4));
    const adAfter = shouldInject
      ? eligibleAds[adCursor % eligibleAds.length]
      : null;
    if (shouldInject) adCursor += 1;

    chunks.push({
      chunkIndex: chunks.length,
      products: slice,
      adAfter,
    });
  }

  return chunks;
}

/**
 * Resolves the 3–4 showcase products for a SponsoredBrandAd:
 * prefers explicit `linkedProductIds`, then matches `brandName` / `brand`, then top active catalog items.
 */
export function resolveSponsoredAdProducts(
  ad: SponsoredBrandAd,
  allProducts: Product[],
  maxItems = 4
): Product[] {
  const activePool = allProducts.filter((p) => p.isActive !== false);
  const byId = new Map(activePool.map((p) => [p.id, p]));
  const selected: Product[] = [];
  const seen = new Set<string>();

  for (const pid of ad.linkedProductIds || []) {
    const found = byId.get(pid);
    if (found && !seen.has(found.id)) {
      selected.push(found);
      seen.add(found.id);
    }
    if (selected.length >= maxItems) return selected;
  }

  const brandNeedle = ad.brandName.trim().toLowerCase();
  if (brandNeedle) {
    for (const p of activePool) {
      if (seen.has(p.id)) continue;
      const pBrand = (p.brandName || p.brand || '').toLowerCase();
      const pName = `${p.nameEn} ${p.nameKu} ${p.nameAr}`.toLowerCase();
      if (pBrand.includes(brandNeedle) || pName.includes(brandNeedle)) {
        selected.push(p);
        seen.add(p.id);
        if (selected.length >= maxItems) return selected;
      }
    }
  }

  // Fallback to top active products in matching department
  for (const p of activePool) {
    if (seen.has(p.id)) continue;
    if (
      ad.departmentId &&
      ad.departmentId !== 'all' &&
      (p.departmentId || 'grocery') !== ad.departmentId
    ) {
      continue;
    }
    selected.push(p);
    seen.add(p.id);
    if (selected.length >= maxItems) break;
  }

  return selected;
}

/**
 * Curated Erbil brand showcases used seamlessly when Firestore `sponsoredAds` has no docs yet,
 * so the in-feed brand showcase experience works immediately out of the box.
 */
export function buildFallbackSponsoredAds(
  products: Product[]
): SponsoredBrandAd[] {
  const activeGrocery = products.filter(
    (p) => p.isActive !== false && (p.departmentId || 'grocery') === 'grocery'
  );
  if (activeGrocery.length < 4) return [];

  const firstGroup = activeGrocery.slice(0, 4).map((p) => p.id);
  const secondGroup = activeGrocery.slice(4, 8).map((p) => p.id);

  const defaults: SponsoredBrandAd[] = [
    {
      id: 'fallback-brand-almarai',
      brandName: 'Almarai Fresh',
      headlineKu: 'تازەیی ڕۆژانە لە مەراعی و بەرهەمە سەرەکییەکان',
      headlineAr: 'طزاجة يومية من المراعي والأساسيات المختارة',
      headlineEn: 'Daily Fresh Essentials • Featured Brand',
      taglineKu: 'باشترین نرخی هەولێر • ڕاستەوخۆ بۆ سەبەتەکەت',
      taglineAr: 'أفضل أسعار أربيل • أضف مباشرة إلى سلتك',
      taglineEn: 'Best Erbil prices • Direct add to basket',
      logoUrl: '/logo-icon.png',
      bannerImageUrl: activeGrocery[0]?.imageUrl || '',
      linkedProductIds: firstGroup,
      departmentId: 'grocery',
      active: true,
      sortOrder: 1,
      clicksCount: 0,
      impressionsCount: 0,
    },
  ];

  if (secondGroup.length >= 3) {
    defaults.push({
      id: 'fallback-brand-pantry',
      brandName: 'Erbil Pantry',
      headlineKu: 'بەرهەمە پڕفرۆشەکانی چێشتخانە بە نرخی کۆ',
      headlineAr: 'الأكثر مبيعاً للمطبخ بأسعار الجملة',
      headlineEn: 'Top Kitchen Staples • Wholesale Value',
      taglineKu: 'کوالیتی بەرز و پاشەکەوتی دڵنیا لە هەموو داواکارییەک',
      taglineAr: 'جودة عالية وتوفير مضمون في كل طلب',
      taglineEn: 'Verified quality & everyday savings in Erbil',
      logoUrl: '/logo-icon.png',
      bannerImageUrl: activeGrocery[4]?.imageUrl || '',
      linkedProductIds: secondGroup,
      departmentId: 'all',
      active: true,
      sortOrder: 2,
      clicksCount: 0,
      impressionsCount: 0,
    });
  }

  return defaults;
}

// ============================================================================
// FIRESTORE CRUD & BATCHED RANKING OPERATIONS
// ============================================================================

function toMillis(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return undefined;
}

function normalizeSponsoredAdDoc(
  id: string,
  data: Record<string, unknown>
): SponsoredBrandAd {
  return {
    id,
    brandName: String(data.brandName || 'Featured Brand'),
    headlineKu: String(data.headlineKu || data.headlineEn || ''),
    headlineAr: String(data.headlineAr || data.headlineEn || ''),
    headlineEn: String(data.headlineEn || data.brandName || 'Featured Brand'),
    taglineKu: String(data.taglineKu || data.taglineEn || ''),
    taglineAr: String(data.taglineAr || data.taglineEn || ''),
    taglineEn: String(data.taglineEn || ''),
    logoUrl: String(data.logoUrl || ''),
    bannerImageUrl: String(data.bannerImageUrl || ''),
    linkedProductIds: Array.isArray(data.linkedProductIds)
      ? data.linkedProductIds.map(String).filter(Boolean)
      : [],
    departmentId: (String(data.departmentId || 'all') as DepartmentId | 'all'),
    adPlacement:
      data.adPlacement === 'top_slider' ? 'top_slider' : 'in_feed',
    ...(typeof data.badgeTextKu === 'string' && data.badgeTextKu.trim()
      ? { badgeTextKu: data.badgeTextKu.trim().slice(0, 60) }
      : {}),
    ...(typeof data.badgeTextAr === 'string' && data.badgeTextAr.trim()
      ? { badgeTextAr: data.badgeTextAr.trim().slice(0, 60) }
      : {}),
    ...(typeof data.badgeTextEn === 'string' && data.badgeTextEn.trim()
      ? { badgeTextEn: data.badgeTextEn.trim().slice(0, 60) }
      : {}),
    active: Boolean(data.active ?? true),
    sortOrder: Number(data.sortOrder) || 0,
    clicksCount: Math.max(0, Number(data.clicksCount) || 0),
    impressionsCount: Math.max(0, Number(data.impressionsCount) || 0),
    createdAtMs: toMillis(data.createdAtMs ?? data.createdAt),
    updatedAtMs: toMillis(data.updatedAtMs ?? data.updatedAt),
  };
}

export function subscribeActiveSponsoredAds(
  onUpdate: (ads: SponsoredBrandAd[]) => void
): Unsubscribe {
  const activeQuery = query(SPONSORED_ADS_COL, where('active', '==', true));
  return onSnapshot(
    activeQuery,
    (snap) => {
      const list = snap.docs
        .map((d) =>
          normalizeSponsoredAdDoc(d.id, d.data() as Record<string, unknown>)
        )
        .filter((ad) => ad.active)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      onUpdate(list);
    },
    () => {
      onUpdate([]);
    }
  );
}

export async function fetchAllSponsoredAdsAdmin(): Promise<SponsoredBrandAd[]> {
  const snap = await getDocs(SPONSORED_ADS_COL);
  return snap.docs
    .map((d) =>
      normalizeSponsoredAdDoc(d.id, d.data() as Record<string, unknown>)
    )
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function saveSponsoredAdAdmin(
  actor: AdminActor,
  ad: Omit<SponsoredBrandAd, 'id' | 'clicksCount' | 'impressionsCount'> & {
    id?: string;
    clicksCount?: number;
    impressionsCount?: number;
  }
): Promise<SponsoredBrandAd> {
  const now = Date.now();
  const id =
    ad.id && ad.id.trim()
      ? ad.id.trim()
      : `ad_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const record: SponsoredBrandAd = {
    id,
    brandName: ad.brandName.trim().slice(0, 80),
    headlineKu: (ad.headlineKu || ad.headlineEn).trim().slice(0, 140),
    headlineAr: (ad.headlineAr || ad.headlineEn).trim().slice(0, 140),
    headlineEn: ad.headlineEn.trim().slice(0, 140),
    taglineKu: (ad.taglineKu || ad.taglineEn).trim().slice(0, 180),
    taglineAr: (ad.taglineAr || ad.taglineEn).trim().slice(0, 180),
    taglineEn: ad.taglineEn.trim().slice(0, 180),
    logoUrl: ad.logoUrl.trim().slice(0, 500),
    bannerImageUrl: ad.bannerImageUrl.trim().slice(0, 500),
    linkedProductIds: ad.linkedProductIds.slice(0, 24),
    departmentId: ad.departmentId || 'all',
    adPlacement: ad.adPlacement === 'top_slider' ? 'top_slider' : 'in_feed',
    ...(ad.badgeTextKu?.trim()
      ? { badgeTextKu: ad.badgeTextKu.trim().slice(0, 60) }
      : {}),
    ...(ad.badgeTextAr?.trim()
      ? { badgeTextAr: ad.badgeTextAr.trim().slice(0, 60) }
      : {}),
    ...(ad.badgeTextEn?.trim()
      ? { badgeTextEn: ad.badgeTextEn.trim().slice(0, 60) }
      : {}),
    active: Boolean(ad.active),
    sortOrder: Math.round(Number(ad.sortOrder) || 0),
    clicksCount: Math.max(0, Number(ad.clicksCount) || 0),
    impressionsCount: Math.max(0, Number(ad.impressionsCount) || 0),
    createdAtMs: ad.createdAtMs ?? now,
    updatedAtMs: now,
  };

  await setDoc(
    doc(db, 'sponsoredAds', id),
    {
      ...record,
      updatedAt: serverTimestamp(),
      ...(ad.id ? {} : { createdAt: serverTimestamp() }),
    },
    { merge: true }
  );

  await logAdminAction(
    actor,
    ad.id ? 'update_sponsored_ad' : 'create_sponsored_ad',
    'sponsoredAds',
    id,
    `${ad.id ? 'Updated' : 'Created'} sponsored brand ad for ${record.brandName}`,
    {
      brandName: record.brandName,
      active: record.active,
      linkedCount: record.linkedProductIds.length,
    }
  );

  return record;
}

export async function deleteSponsoredAdAdmin(
  actor: AdminActor,
  adId: string
): Promise<void> {
  await deleteDoc(doc(db, 'sponsoredAds', adId));
  await logAdminAction(
    actor,
    'delete_sponsored_ad',
    'sponsoredAds',
    adId,
    `Deleted sponsored brand ad ${adId}`,
    { adId }
  );
}

/**
 * Safely increments click or impression counters for real Firestore ads (ignores fallback IDs).
 */
export async function incrementSponsoredAdMetric(
  adId: string,
  metric: 'clicks' | 'impressions'
): Promise<void> {
  if (!adId || adId.startsWith('fallback-')) return;
  try {
    const field = metric === 'clicks' ? 'clicksCount' : 'impressionsCount';
    await updateDoc(doc(db, 'sponsoredAds', adId), {
      [field]: increment(1),
    });
  } catch {
    // non-fatal metric update
  }
}

export function uploadAdMediaToStorage(
  file: File,
  folder: 'logos' | 'banners',
  onProgress?: (percent: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const storageInstance = getFirebaseStorage();
    if (!storageInstance) {
      reject(
        new Error(
          'Firebase Storage is unavailable right now. Paste an image URL instead.'
        )
      );
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
    const storageRef = ref(
      storageInstance,
      `sponsored_ads/${folder}/${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 7)}.${ext}`
    );
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || 'image/png',
      cacheControl: 'public, max-age=31536000',
    });

    task.on(
      'state_changed',
      (snap) => {
        if (snap.totalBytes > 0) {
          onProgress?.(
            Math.round((snap.bytesTransferred / snap.totalBytes) * 100)
          );
        }
      },
      (err) => {
        reject(new Error(err?.message || 'Upload failed. Paste an image URL instead.'));
      },
      async () => {
        try {
          resolve(await getDownloadURL(task.snapshot.ref));
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

// ============================================================================
// PAID PRODUCT POSITION RANKING HELPERS
// ============================================================================

export interface ProductRankingPatch {
  productId: string;
  displayPriority: number;
  isSponsored: boolean;
  brandName?: string;
  sponsorBadgeText?: string;
}

export async function bulkSavePriorities(
  actor: AdminActor,
  patches: ProductRankingPatch[]
): Promise<number> {
  if (patches.length === 0) return 0;
  const CHUNK = 350;
  for (let i = 0; i < patches.length; i += CHUNK) {
    const slice = patches.slice(i, i + CHUNK);
    const batch = writeBatch(db);
    for (const p of slice) {
      const safePriority = Math.max(
        -999,
        Math.min(9999, Math.round(Number(p.displayPriority) || 0))
      );
      const payload: Record<string, unknown> = {
        displayPriority: safePriority,
        isSponsored: Boolean(p.isSponsored),
        updatedAt: serverTimestamp(),
      };
      if (p.brandName !== undefined) {
        payload.brandName = p.brandName.trim().slice(0, 80);
      }
      if (p.sponsorBadgeText !== undefined) {
        payload.sponsorBadgeText = p.sponsorBadgeText.trim().slice(0, 40);
      }
      batch.update(doc(db, 'products', p.productId), payload);
    }
    await batch.commit();
  }

  await logAdminAction(
    actor,
    'bulk_update_product_rankings',
    'products',
    patches.length === 1 ? patches[0].productId : `rank_batch_${patches.length}`,
    `Updated paid display ranking for ${patches.length} product(s)`,
    { count: patches.length }
  );

  return patches.length;
}

export async function pinProductToTop(
  actor: AdminActor,
  productId: string,
  priority = 100
): Promise<void> {
  await bulkSavePriorities(actor, [
    { productId, displayPriority: priority, isSponsored: true },
  ]);
}

export async function moveProductRank(
  actor: AdminActor,
  productId: string,
  nextPriority: number,
  isSponsored: boolean
): Promise<void> {
  await bulkSavePriorities(actor, [
    { productId, displayPriority: nextPriority, isSponsored },
  ]);
}

export async function moveProductToBottom(
  actor: AdminActor,
  productId: string
): Promise<void> {
  await bulkSavePriorities(actor, [
    { productId, displayPriority: 0, isSponsored: false },
  ]);
}
