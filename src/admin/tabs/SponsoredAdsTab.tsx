import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  CheckCircle2,
  Eye,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  MousePointerClick,
  Pin,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SponsoredTagSvg } from '../../components/icons/BrandIcons';
import { PinRankRow } from '../../components/ui/TactileControls';
import { useStoreConfig } from '../../context/StoreConfigContext';
import { formatIqd, getNameByLang } from '../../i18n/format';
import {
  bulkSavePriorities,
  deleteSponsoredAdAdmin,
  fetchAllSponsoredAdsAdmin,
  moveProductRank,
  moveProductToBottom,
  pinProductToTop,
  saveSponsoredAdAdmin,
  sortProductsByDisplayPriority,
  uploadAdMediaToStorage,
  type ProductRankingPatch,
} from '../../services/adRankingService';
import { saveStoreMasterConfigAdmin } from '../../services/storeConfigService';
import type {
  Category,
  DepartmentId,
  Language,
  Product,
  SponsoredAdPlacement,
  SponsoredBrandAd,
} from '../../types/grocery';
import type { AdminActor } from '../services/adminFirestoreService';

interface SponsoredAdsTabProps {
  language: Language;
  actor: AdminActor;
  products: Product[];
  categories: Category[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onToast?: (msg: string) => void;
}

type SubTab = 'ranking' | 'ads';

interface RankDraftRow {
  displayPriority: number;
  isSponsored: boolean;
  brandName: string;
  sponsorBadgeText: string;
}

interface AdFormState {
  id?: string;
  brandName: string;
  headlineKu: string;
  headlineAr: string;
  headlineEn: string;
  taglineKu: string;
  taglineAr: string;
  taglineEn: string;
  logoUrl: string;
  bannerImageUrl: string;
  linkedProductIds: string[];
  departmentId: DepartmentId | 'all';
  adPlacement: SponsoredAdPlacement;
  badgeTextKu: string;
  badgeTextAr: string;
  badgeTextEn: string;
  active: boolean;
  sortOrder: number;
  clicksCount?: number;
  impressionsCount?: number;
  createdAtMs?: number;
}

const EMPTY_AD_FORM: AdFormState = {
  brandName: '',
  headlineKu: '',
  headlineAr: '',
  headlineEn: '',
  taglineKu: '',
  taglineAr: '',
  taglineEn: '',
  logoUrl: '',
  bannerImageUrl: '',
  linkedProductIds: [],
  departmentId: 'grocery',
  adPlacement: 'in_feed',
  badgeTextKu: '',
  badgeTextAr: '',
  badgeTextEn: '',
  active: true,
  sortOrder: 10,
};

const DEPARTMENTS: Array<{ id: DepartmentId | 'all'; label: string }> = [
  { id: 'all', label: 'All Departments' },
  { id: 'grocery', label: 'Grocery' },
  { id: 'pharmacy', label: 'Pharmacy' },
  { id: 'flowers-gifts', label: 'Flowers & Gifts' },
  { id: 'cosmetics', label: 'Cosmetics' },
  { id: 'home', label: 'Home' },
  { id: 'food-restaurants', label: 'Restaurants' },
  { id: 'sweets-nuts', label: 'Sweets & Nuts' },
  { id: 'clothes', label: 'Clothes' },
  { id: 'baby-toys', label: 'Baby & Toys' },
  { id: 'pet-shop', label: 'Pet Shop' },
  { id: 'electronics', label: 'Electronics' },
  { id: 'mobile-cards', label: 'Mobile Cards' },
];

export function SponsoredAdsTab({
  language,
  actor,
  products,
  categories,
  loading,
  onRefresh,
  onToast,
}: SponsoredAdsTabProps) {
  const { storeConfig } = useStoreConfig();
  const [subTab, setSubTab] = useState<SubTab>('ranking');

  // --- TAB A: PRODUCT RANKING STATE ---
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [onlySponsored, setOnlySponsored] = useState(false);
  const [rankDrafts, setRankDrafts] = useState<Record<string, RankDraftRow>>({});
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [savingBatch, setSavingBatch] = useState(false);

  // --- TAB B: SPONSORED ADS STUDIO STATE ---
  const [ads, setAds] = useState<SponsoredBrandAd[]>([]);
  const [loadingAds, setLoadingAds] = useState(true);
  const [adIntervalDraft, setAdIntervalDraft] = useState<number>(
    storeConfig.adInterval || 6
  );
  const [savingInterval, setSavingInterval] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [adForm, setAdForm] = useState<AdFormState>(EMPTY_AD_FORM);
  const [productPickerSearch, setProductPickerSearch] = useState('');
  const [savingAd, setSavingAd] = useState(false);
  const [uploadingField, setUploadingField] = useState<
    'logo' | 'banner' | null
  >(null);
  const [uploadPct, setUploadPct] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setAdIntervalDraft(storeConfig.adInterval || 6);
  }, [storeConfig.adInterval]);

  const loadAds = useCallback(async () => {
    setLoadingAds(true);
    try {
      const list = await fetchAllSponsoredAdsAdmin();
      setAds(list);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to load sponsored ads'
      );
    } finally {
      setLoadingAds(false);
    }
  }, []);

  useEffect(() => {
    void loadAds();
  }, [loadAds]);

  const catOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    categories.forEach((c, i) =>
      map.set(c.id, typeof c.sortOrder === 'number' ? c.sortOrder : i)
    );
    return map;
  }, [categories]);

  const sortedProducts = useMemo(() => {
    const merged = products.map((p) => {
      const draft = rankDrafts[p.id];
      if (!draft) return p;
      return {
        ...p,
        displayPriority: draft.displayPriority,
        isSponsored: draft.isSponsored,
        brandName: draft.brandName,
        sponsorBadgeText: draft.sponsorBadgeText,
      };
    });
    return sortProductsByDisplayPriority(merged, catOrderMap);
  }, [products, rankDrafts, catOrderMap]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedProducts.filter((p) => {
      if (onlySponsored && !p.isSponsored && (p.displayPriority || 0) <= 0) {
        return false;
      }
      if (deptFilter !== 'all' && (p.departmentId || 'grocery') !== deptFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${p.nameEn} ${p.nameKu} ${p.nameAr} ${p.brandName || ''} ${p.brand || ''} ${p.sku || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedProducts, onlySponsored, deptFilter, categoryFilter, search]);

  const dirtyPatches = useMemo<ProductRankingPatch[]>(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    const patches: ProductRankingPatch[] = [];
    for (const [productId, draft] of Object.entries(rankDrafts)) {
      const orig = byId.get(productId);
      if (!orig) continue;
      if (
        (orig.displayPriority || 0) !== draft.displayPriority ||
        Boolean(orig.isSponsored) !== draft.isSponsored ||
        (orig.brandName || '') !== draft.brandName ||
        (orig.sponsorBadgeText || '') !== draft.sponsorBadgeText
      ) {
        patches.push({
          productId,
          displayPriority: draft.displayPriority,
          isSponsored: draft.isSponsored,
          brandName: draft.brandName,
          sponsorBadgeText: draft.sponsorBadgeText,
        });
      }
    }
    return patches;
  }, [products, rankDrafts]);

  const updateRowDraft = (product: Product, patch: Partial<RankDraftRow>) => {
    setRankDrafts((prev) => {
      const base: RankDraftRow = prev[product.id] ?? {
        displayPriority: Number(product.displayPriority) || 0,
        isSponsored: Boolean(product.isSponsored),
        brandName: product.brandName || product.brand || '',
        sponsorBadgeText: product.sponsorBadgeText || '',
      };
      return {
        ...prev,
        [product.id]: { ...base, ...patch },
      };
    });
  };

  const handleSaveBatchRanks = async () => {
    if (dirtyPatches.length === 0) return;
    setSavingBatch(true);
    setErrorMsg(null);
    try {
      const count = await bulkSavePriorities(actor, dirtyPatches);
      setRankDrafts({});
      await onRefresh();
      const msg = `Saved display priority for ${count} product(s) live!`;
      setNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save product rankings'
      );
    } finally {
      setSavingBatch(false);
    }
  };

  const handleQuickPinTop = async (product: Product) => {
    setBusyProductId(product.id);
    setErrorMsg(null);
    try {
      const maxPrio = products.reduce(
        (m, p) => Math.max(m, Number(p.displayPriority) || 0),
        90
      );
      const nextPrio = Math.max(100, maxPrio + 10);
      await pinProductToTop(actor, product.id, nextPrio);
      setRankDrafts((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
      await onRefresh();
      const msg = `Pinned "${product.nameEn}" to top (priority ${nextPrio})!`;
      setNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Pin failed');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleQuickBump = async (product: Product, delta: number) => {
    setBusyProductId(product.id);
    setErrorMsg(null);
    try {
      const cur = Number(product.displayPriority) || 0;
      const next = Math.max(0, Math.min(9999, cur + delta));
      await moveProductRank(
        actor,
        product.id,
        next,
        next > 0 ? Boolean(product.isSponsored || delta > 0) : false
      );
      setRankDrafts((prev) => {
        const nextMap = { ...prev };
        delete nextMap[product.id];
        return nextMap;
      });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Rank update failed');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleQuickBottom = async (product: Product) => {
    setBusyProductId(product.id);
    setErrorMsg(null);
    try {
      await moveProductToBottom(actor, product.id);
      setRankDrafts((prev) => {
        const nextMap = { ...prev };
        delete nextMap[product.id];
        return nextMap;
      });
      await onRefresh();
      setNotice(`Reset "${product.nameEn}" to standard rank (0).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reset rank failed');
    } finally {
      setBusyProductId(null);
    }
  };

  // --- TAB B HANDLERS ---
  const handleSaveAdInterval = async (nextInterval: number) => {
    setSavingInterval(true);
    setErrorMsg(null);
    try {
      await saveStoreMasterConfigAdmin(actor, {
        ...storeConfig,
        adInterval: nextInterval,
      });
      setAdIntervalDraft(nextInterval);
      await onRefresh();
      const msg = `In-feed Sponsored Ad interval set to every ${nextInterval} products!`;
      setNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to update ad interval'
      );
    } finally {
      setSavingInterval(false);
    }
  };

  const openCreateAd = () => {
    setAdForm(EMPTY_AD_FORM);
    setProductPickerSearch('');
    setModalOpen(true);
  };

  const openEditAd = (ad: SponsoredBrandAd) => {
    setAdForm({
      id: ad.id,
      brandName: ad.brandName,
      headlineKu: ad.headlineKu,
      headlineAr: ad.headlineAr,
      headlineEn: ad.headlineEn,
      taglineKu: ad.taglineKu,
      taglineAr: ad.taglineAr,
      taglineEn: ad.taglineEn,
      logoUrl: ad.logoUrl,
      bannerImageUrl: ad.bannerImageUrl,
      linkedProductIds: [...ad.linkedProductIds],
      departmentId: ad.departmentId || 'all',
      adPlacement: ad.adPlacement === 'top_slider' ? 'top_slider' : 'in_feed',
      badgeTextKu: ad.badgeTextKu || '',
      badgeTextAr: ad.badgeTextAr || '',
      badgeTextEn: ad.badgeTextEn || '',
      active: ad.active,
      sortOrder: ad.sortOrder,
      clicksCount: ad.clicksCount,
      impressionsCount: ad.impressionsCount,
      createdAtMs: ad.createdAtMs,
    });
    setProductPickerSearch('');
    setModalOpen(true);
  };

  const handleUploadMedia = async (
    e: ChangeEvent<HTMLInputElement>,
    target: 'logo' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingField(target);
    setUploadPct(5);
    setErrorMsg(null);
    try {
      const url = await uploadAdMediaToStorage(
        file,
        target === 'logo' ? 'logos' : 'banners',
        (pct) => setUploadPct(pct)
      );
      setAdForm((prev) =>
        target === 'logo'
          ? { ...prev, logoUrl: url }
          : { ...prev, bannerImageUrl: url }
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Image upload failed. Paste an image URL instead.'
      );
    } finally {
      setUploadingField(null);
      setUploadPct(0);
    }
  };

  const toggleLinkedProduct = (productId: string) => {
    setAdForm((prev) => {
      const exists = prev.linkedProductIds.includes(productId);
      return {
        ...prev,
        linkedProductIds: exists
          ? prev.linkedProductIds.filter((id) => id !== productId)
          : [...prev.linkedProductIds, productId].slice(0, 24),
      };
    });
  };

  const handleSaveAd = async () => {
    if (!adForm.brandName.trim() || !adForm.headlineEn.trim()) {
      setErrorMsg('Brand Name and English Headline are required.');
      return;
    }
    setSavingAd(true);
    setErrorMsg(null);
    try {
      await saveSponsoredAdAdmin(actor, adForm);
      await loadAds();
      setModalOpen(false);
      const msg = `Saved sponsored brand ad for ${adForm.brandName.trim()}!`;
      setNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save sponsored ad'
      );
    } finally {
      setSavingAd(false);
    }
  };

  const handleToggleAdActive = async (ad: SponsoredBrandAd) => {
    try {
      await saveSponsoredAdAdmin(actor, { ...ad, active: !ad.active });
      await loadAds();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Toggle failed');
    }
  };

  const handleDeleteAd = async (adId: string) => {
    try {
      await deleteSponsoredAdAdmin(actor, adId);
      setConfirmDeleteId(null);
      await loadAds();
      setNotice('Sponsored brand ad deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const pickerProducts = useMemo(() => {
    const q = productPickerSearch.trim().toLowerCase();
    return products
      .filter((p) => p.isActive)
      .filter((p) => {
        if (!q) return true;
        return `${p.nameEn} ${p.nameKu} ${p.brandName || ''} ${p.brand || ''}`
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 40);
  }, [products, productPickerSearch]);

  const totalImpressions = useMemo(
    () => ads.reduce((s, a) => s + (a.impressionsCount || 0), 0),
    [ads]
  );
  const totalClicks = useMemo(
    () => ads.reduce((s, a) => s + (a.clicksCount || 0), 0),
    [ads]
  );
  const sponsoredProductsCount = useMemo(
    () =>
      products.filter((p) => p.isSponsored || (p.displayPriority || 0) > 0)
        .length,
    [products]
  );

  return (
    <div data-testid="admin-sponsored-ads-tab" className="space-y-6 pb-10">
      {/* Executive Header */}
      <div className="rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-950 p-5 text-white shadow-lg ring-1 ring-emerald-400/30">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300 ring-1 ring-amber-300/40">
              <Megaphone className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-white">
                {language === 'ku'
                  ? 'ڕیکلامی براندەکان و ڕیزبەندی سپۆنسەر'
                  : language === 'ar'
                    ? 'إعلانات العلامات التجارية وترتيب المنتجات المدفوعة'
                    : 'Sponsored Brand Ads & Paid Product Ranking'}
              </h2>
              <p className="text-xs text-emerald-100/85">
                {language === 'ku'
                  ? 'کاڵای سپۆنسەر بخەرە سەرەوە بە یەک کرتە و کارتی براندەکان لە نێوان هەر ٦–٧ کاڵا پیشان بدە.'
                  : language === 'ar'
                    ? 'ثبّت منتجات العلامات المدفوعة في الأعلى بضغطة واحدة وأدر بطاقات الإعلانات داخل القائمة.'
                    : 'Pin paid sponsor products to top of feed in 1 tap & run swipeable in-feed brand showcases every 6–7 items.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/10 px-3 py-2">
              <p className="text-[10px] font-bold text-emerald-200">
                Ranked Items
              </p>
              <p className="text-base font-black tabular-nums">
                {sponsoredProductsCount}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2">
              <p className="text-[10px] font-bold text-emerald-200">
                Ad Views
              </p>
              <p className="text-base font-black tabular-nums">
                {totalImpressions.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-amber-400/20 px-3 py-2 ring-1 ring-amber-300/40">
              <p className="text-[10px] font-bold text-amber-200">Ad Clicks</p>
              <p className="text-base font-black tabular-nums text-amber-200">
                {totalClicks.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs">
        <button
          type="button"
          data-testid="sponsored-subtab-ranking"
          onClick={() => setSubTab('ranking')}
          className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold transition ${
            subTab === 'ranking'
              ? 'bg-[#15803D] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Pin className="h-4 w-4" aria-hidden="true" />
          <span>Tab A: Paid Product Position Manager</span>
        </button>
        <button
          type="button"
          data-testid="sponsored-subtab-ads"
          onClick={() => setSubTab('ads')}
          className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold transition ${
            subTab === 'ads'
              ? 'bg-[#15803D] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <SponsoredTagSvg className="h-4 w-4" />
          <span>Tab B: In-Feed Brand Ad Studio ({ads.length})</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700"
        >
          {errorMsg}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB A: PAID PRODUCT POSITION MANAGER                              */}
      {/* ================================================================= */}
      {subTab === 'ranking' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search product or brand…"
                  className="min-h-[38px] rounded-xl border border-slate-300 pe-3 ps-8 text-xs"
                />
              </div>

              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameEn}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setOnlySponsored((v) => !v)}
                className={`min-h-[38px] rounded-xl border px-3 text-xs font-extrabold transition ${
                  onlySponsored
                    ? 'border-amber-400 bg-amber-100 text-amber-950'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Sponsored / Ranked Only
              </button>
            </div>

            <div className="flex items-center gap-2">
              {dirtyPatches.length > 0 && (
                <button
                  type="button"
                  data-testid="save-all-ranks-btn"
                  disabled={savingBatch}
                  onClick={() => void handleSaveBatchRanks()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#15803D] px-4 text-xs font-extrabold text-white shadow-xs hover:bg-[#166534] disabled:opacity-60"
                >
                  {savingBatch ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>Save {dirtyPatches.length} Changes</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void onRefresh()}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
                title="Refresh products"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
          </div>

          <div className="space-y-2.5 p-3">
            {filteredProducts.slice(0, 100).map((product, idx) => {
              const draft = rankDrafts[product.id];
              const priorityVal =
                draft?.displayPriority ??
                (Number(product.displayPriority) || 0);
              const sponsoredVal =
                draft?.isSponsored ?? Boolean(product.isSponsored);
              const brandVal =
                draft?.brandName ??
                (product.brandName || product.brand || '');
              const badgeVal =
                draft?.sponsorBadgeText ?? (product.sponsorBadgeText || '');
              const isBusy = busyProductId === product.id;
              const isPinned = priorityVal > 0 || sponsoredVal;

              return (
                <PinRankRow
                  key={product.id}
                  data-testid={`pin-rank-row-${product.id}`}
                  pinTestId={`pin-rank-toggle-${product.id}`}
                  pinned={isPinned}
                  pinAriaLabel={
                    isPinned
                      ? `Unpin ${product.nameEn} from top`
                      : `Pin ${product.nameEn} to top`
                  }
                  onTogglePin={() => {
                    if (isBusy) return;
                    if (isPinned) {
                      void handleQuickBottom(product);
                    } else {
                      void handleQuickPinTop(product);
                    }
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-6 shrink-0 font-mono text-xs font-black text-slate-400 tabular-nums">
                        #{idx + 1}
                      </span>
                      <img
                        src={product.imageUrl || '/logo-icon.png'}
                        alt={product.nameEn}
                        className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-0.5"
                      />
                      <div className="min-w-0">
                        <p className="max-w-[200px] truncate font-bold text-slate-900">
                          {getNameByLang(product, language)}
                        </p>
                        <p className="text-[11px] font-semibold text-red-600 tabular-nums">
                          {formatIqd(product.ourPrice, language)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        dir="ltr"
                        min={-999}
                        max={9999}
                        aria-label={`Priority score for ${product.nameEn}`}
                        value={priorityVal}
                        onChange={(e) =>
                          updateRowDraft(product, {
                            displayPriority: Number(e.target.value) || 0,
                          })
                        }
                        className="min-h-[34px] w-20 rounded-lg border border-slate-300 bg-white px-2 font-mono text-xs font-black tabular-nums"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          updateRowDraft(product, {
                            isSponsored: !sponsoredVal,
                          })
                        }
                        className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-black transition ${
                          sponsoredVal
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                        }`}
                      >
                        {sponsoredVal ? 'Featured ✓' : 'Normal'}
                      </button>

                      {sponsoredVal && (
                        <input
                          type="text"
                          value={badgeVal}
                          onChange={(e) =>
                            updateRowDraft(product, {
                              sponsorBadgeText: e.target.value,
                            })
                          }
                          placeholder="Featured"
                          className="min-h-[32px] w-24 rounded-lg border border-amber-300 bg-white px-2 text-[11px] font-bold"
                        />
                      )}

                      <input
                        type="text"
                        value={brandVal}
                        onChange={(e) =>
                          updateRowDraft(product, {
                            brandName: e.target.value,
                          })
                        }
                        placeholder="e.g. Almarai"
                        className="min-h-[34px] w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
                      />

                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickBump(product, 10)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                          title="Move Up (+10)"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickBump(product, -10)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                          title="Move Down (-10)"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickBottom(product)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          title="Reset to bottom (0)"
                        >
                          <ArrowDownToLine className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </PinRankRow>
              );
            })}
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* TAB B: IN-FEED BRAND AD STUDIO                                    */}
      {/* ================================================================= */}
      {subTab === 'ads' && (
        <div className="space-y-4">
          {/* Global Ad Interval Control + New Ad CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <p className="text-xs font-extrabold text-slate-900">
                  In-Feed Ad Frequency (Storefront Masonry)
                </p>
                <p className="text-[11px] text-slate-500">
                  Insert a full-width Sponsored Brand Showcase cleanly after every N products:
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
                {[6, 7].map((interval) => (
                  <button
                    key={interval}
                    type="button"
                    disabled={savingInterval}
                    onClick={() => void handleSaveAdInterval(interval)}
                    className={`min-h-[34px] rounded-lg px-3 text-xs font-black transition ${
                      adIntervalDraft === interval
                        ? 'bg-[#15803D] text-white shadow-xs'
                        : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    Every {interval} Items
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              data-testid="create-sponsored-ad-btn"
              onClick={openCreateAd}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-black text-slate-950 shadow-xs hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Brand Showcase Ad</span>
            </button>
          </div>

          {/* Ads List Grid */}
          {loadingAds ? (
            <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />
          ) : ads.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <ImageIcon className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-700">
                No custom Sponsored Brand Ads yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                The storefront automatically shows curated Erbil brand showcases until you publish your first paid brand ad here.
              </p>
              <button
                type="button"
                onClick={openCreateAd}
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#15803D] px-4 text-xs font-extrabold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>Create First Sponsored Ad</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {ads.map((ad) => (
                <div
                  key={ad.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={ad.logoUrl || '/logo-icon.png'}
                          alt={ad.brandName}
                          className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-slate-50 object-contain p-1"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate font-display text-sm font-black text-slate-900">
                              {ad.brandName}
                            </h3>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                                ad.active
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {ad.active ? 'Active' : 'Paused'}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                                ad.adPlacement === 'top_slider'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {ad.adPlacement === 'top_slider'
                                ? 'Top Auto-Slide Banner'
                                : 'In-Feed Every 6 Items'}
                            </span>
                          </div>
                          <p className="truncate text-xs font-bold text-slate-700">
                            {ad.headlineEn}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            Dept: {ad.departmentId} · Order #{ad.sortOrder} ·{' '}
                            {ad.linkedProductIds.length} linked products
                          </p>
                        </div>
                      </div>
                    </div>

                    {ad.bannerImageUrl && (
                      <div className="mt-3 h-24 w-full overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
                        <img
                          src={ad.bannerImageUrl}
                          alt={ad.headlineEn}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Eye className="h-3.5 w-3.5 text-emerald-600" />
                        {(ad.impressionsCount || 0).toLocaleString()} views
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <MousePointerClick className="h-3.5 w-3.5 text-amber-600" />
                        {(ad.clicksCount || 0).toLocaleString()} clicks
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditAd(ad)}
                        className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleAdActive(ad)}
                        className="min-h-[34px] rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        {ad.active ? 'Pause' : 'Activate'}
                      </button>
                    </div>

                    {confirmDeleteId === ad.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeleteAd(ad.id)}
                          className="min-h-[34px] rounded-lg bg-red-600 px-3 text-xs font-black text-white"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] rounded-lg border border-slate-200 px-2 text-xs font-bold text-slate-600"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(ad.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Delete ad"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CREATE / EDIT SPONSORED BRAND AD MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-black text-slate-900">
                {adForm.id ? 'Edit Sponsored Brand Ad' : 'New Sponsored Brand Ad'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Brand Name *
                  </label>
                  <input
                    type="text"
                    value={adForm.brandName}
                    onChange={(e) =>
                      setAdForm((p) => ({ ...p, brandName: e.target.value }))
                    }
                    placeholder="e.g. Almarai"
                    className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Department
                  </label>
                  <select
                    value={adForm.departmentId}
                    onChange={(e) =>
                      setAdForm((p) => ({
                        ...p,
                        departmentId: e.target.value as DepartmentId | 'all',
                      }))
                    }
                    className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Sort Order (higher = first)
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    value={adForm.sortOrder}
                    onChange={(e) =>
                      setAdForm((p) => ({
                        ...p,
                        sortOrder: Number(e.target.value) || 0,
                      }))
                    }
                    className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs font-black tabular-nums"
                  />
                </div>
              </div>

              {/* Ad Placement & Optional Badge Text */}
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Ad Placement
                  </label>
                  <select
                    data-testid="admin-ad-placement-select"
                    value={adForm.adPlacement}
                    onChange={(e) =>
                      setAdForm((p) => ({
                        ...p,
                        adPlacement: e.target.value as SponsoredAdPlacement,
                      }))
                    }
                    className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
                  >
                    <option value="in_feed">In-Feed Every 6 Items</option>
                    <option value="top_slider">Top Auto-Slide Banner (Restaurants)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Badge Text (EN / KU / AR — optional)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      dir="ltr"
                      value={adForm.badgeTextEn}
                      onChange={(e) =>
                        setAdForm((p) => ({ ...p, badgeTextEn: e.target.value }))
                      }
                      placeholder="EN: Free Delivery"
                      className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-white px-2 text-[11px] font-semibold"
                    />
                    <input
                      type="text"
                      dir="rtl"
                      value={adForm.badgeTextKu}
                      onChange={(e) =>
                        setAdForm((p) => ({ ...p, badgeTextKu: e.target.value }))
                      }
                      placeholder="KU: گەیاندنی بەخۆڕایی"
                      className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-white px-2 text-[11px] font-semibold"
                    />
                    <input
                      type="text"
                      dir="rtl"
                      value={adForm.badgeTextAr}
                      onChange={(e) =>
                        setAdForm((p) => ({ ...p, badgeTextAr: e.target.value }))
                      }
                      placeholder="AR: توصيل مجاني"
                      className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-white px-2 text-[11px] font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* Trilingual Headlines */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Headline (English) *
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={adForm.headlineEn}
                    onChange={(e) =>
                      setAdForm((p) => ({ ...p, headlineEn: e.target.value }))
                    }
                    placeholder="Fresh Dairy Every Morning"
                    className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Headline (Kurdish)
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={adForm.headlineKu}
                    onChange={(e) =>
                      setAdForm((p) => ({ ...p, headlineKu: e.target.value }))
                    }
                    placeholder="بەرهەمی تازەی شیرەمەنی"
                    className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Headline (Arabic)
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={adForm.headlineAr}
                    onChange={(e) =>
                      setAdForm((p) => ({ ...p, headlineAr: e.target.value }))
                    }
                    placeholder="ألبان طازجة يومياً"
                    className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs font-bold"
                  />
                </div>
              </div>

              {/* Logo & Banner Upload / URL */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Brand Logo URL or Upload
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={adForm.logoUrl}
                      onChange={(e) =>
                        setAdForm((p) => ({ ...p, logoUrl: e.target.value }))
                      }
                      placeholder="https://..."
                      className="min-h-[38px] flex-1 rounded-xl border border-slate-300 px-3 text-xs"
                    />
                    <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100">
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {uploadingField === 'logo' ? `${uploadPct}%` : 'Upload'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleUploadMedia(e, 'logo')}
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Optional Banner Image URL or Upload
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={adForm.bannerImageUrl}
                      onChange={(e) =>
                        setAdForm((p) => ({
                          ...p,
                          bannerImageUrl: e.target.value,
                        }))
                      }
                      placeholder="https://..."
                      className="min-h-[38px] flex-1 rounded-xl border border-slate-300 px-3 text-xs"
                    />
                    <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100">
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {uploadingField === 'banner'
                          ? `${uploadPct}%`
                          : 'Upload'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleUploadMedia(e, 'banner')}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Linked Products Picker */}
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-slate-800">
                    Linked Direct-Buy Products ({adForm.linkedProductIds.length}{' '}
                    selected)
                  </label>
                  <input
                    type="text"
                    value={productPickerSearch}
                    onChange={(e) => setProductPickerSearch(e.target.value)}
                    placeholder="Filter products…"
                    className="min-h-[32px] w-48 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  />
                </div>
                <div className="grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                  {pickerProducts.map((p) => {
                    const checked = adForm.linkedProductIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleLinkedProduct(p.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-start text-xs transition ${
                          checked
                            ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-950'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{p.nameEn}</span>
                        <span className="shrink-0 font-mono text-[10px] font-bold text-red-600 tabular-nums">
                          {formatIqd(p.ourPrice, 'en')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={adForm.active}
                    onChange={(e) =>
                      setAdForm((p) => ({ ...p, active: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                  />
                  <span>Active on Storefront</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-bold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingAd}
                    onClick={() => void handleSaveAd()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#15803D] px-5 text-xs font-black text-white hover:bg-[#166534] disabled:opacity-60"
                  >
                    {savingAd ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>Save Sponsored Ad</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
