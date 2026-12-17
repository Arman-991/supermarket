import type {
  Language,
  OrderRecord,
  PartnerLang,
  PartnerPayoutRecord,
  PartnerRecord,
  PartnerSaleRecord,
  Product,
  ProductOwnerType,
} from '../types/grocery';

export const DEFAULT_USD_TO_IQD_RATE = 1500;
export const DEFAULT_FBA_COMMISSION_PCT = 15;
export const DEFAULT_FBA_SHELF_RENT_USD = 45;
export const DEFAULT_INVESTOR_PROFIT_SHARE_PCT = 50;

export type ShelfQuantityTier = 'healthy' | 'medium' | 'critical';
export type SkuVelocityStatus = 'hot_seller' | 'steady' | 'slow_mover';

export interface PartnerSkuMetrics {
  product: Product;
  ownerType: ProductOwnerType;
  qtyOnShelf: number;
  qtyInitial: number;
  sellThroughPct: number;
  shelfTier: ShelfQuantityTier;
  daysOnShelf: number;
  daysSinceLastSale: number | null;
  unitsSoldToday: number;
  revenueTodayIqd: number;
  unitsSold7d: number;
  avgDailySales7d: number;
  estDaysUntilSoldOut: number | null;
  velocityStatus: SkuVelocityStatus;
  rentWarning45Days: boolean;
  wholesaleCostIqd: number;
  sellingPriceIqd: number;
  commissionPct: number;
  profitSharePct: number;
  shelfRentMonthlyUsd: number;
  partnerUnitShareIqd: number;
  platformUnitShareIqd: number;
  totalUnitsSold: number;
  totalGrossRevenueIqd: number;
  totalPartnerNetEarnedIqd: number;
}

export interface PartnerDashboardSummary {
  partner: PartnerRecord;
  skuMetrics: PartnerSkuMetrics[];
  totalUnitsLeft: number;
  totalUnitsInitial: number;
  overallSellThroughPct: number;
  unitsSoldToday: number;
  revenueTodayIqd: number;
  hasSoldToday: boolean;
  restockSoonCount: number;
  lowStockCount: number;
  slowMoverCount: number;
  rentWarningCount: number;
  grossSalesAllTimeIqd: number;
  commissionOrShareAllTimeIqd: number;
  estimatedMonthlyRentIqd: number;
  totalPartnerEarnedIqd: number;
  paidOutIqd: number;
  pendingPayoutIqd: number;
  monthlyLedger: PartnerMonthlySettlementRow[];
}

export interface PartnerMonthlySettlementRow {
  periodMonth: string; // YYYY-MM
  unitsSold: number;
  grossSalesIqd: number;
  commissionOrShareIqd: number;
  shelfRentUsd: number;
  shelfRentIqd: number;
  netPayoutIqd: number;
  status: 'pending' | 'paid';
  payoutRecordId?: string;
  paidAtMs?: number | null;
  paidNote?: string;
}

export interface DailyInvestorDigestItemPayload {
  productId: string;
  sku: string;
  nameEn: string;
  nameKu: string;
  nameAr: string;
  shelfSlot: string;
  qtyOnShelf: number;
  unitsSoldToday: number;
  revenueTodayIqd: number;
  daysOnShelf: number;
}

export interface DailyInvestorDigestPayload {
  date: string;
  partnerId: string;
  partnerName: string;
  partnerType: 'fba_merchant' | 'investor_lot';
  phone: string;
  hasWhatsApp: boolean;
  lang: PartnerLang;
  displayCurrency: 'IQD' | 'USD';
  dailyAlertMode: 'always' | 'only_if_sold';
  shouldSendToday: boolean;
  soldToday: boolean;
  unitsSoldToday: number;
  revenueTodayIqd: number;
  items: DailyInvestorDigestItemPayload[];
  lowStock: Array<{
    productId: string;
    name: string;
    qtyOnShelf: number;
    shelfSlot: string;
  }>;
  slowMovers: Array<{
    productId: string;
    name: string;
    daysOnShelf: number;
    qtyOnShelf: number;
  }>;
  pendingPayoutIqd: number;
  pendingPayoutFormatted: string;
  messageText: string;
  whatsappUrl: string;
  lastAlertSentDate: string | null;
  sentToday: boolean;
}

export function normalizePartnerLangToAppLang(lang?: PartnerLang | Language): Language {
  if (lang === 'en') return 'en';
  if (lang === 'ar') return 'ar';
  return 'ku';
}

export function normalizeAppLangToPartnerLang(lang: Language): PartnerLang {
  if (lang === 'en') return 'en';
  if (lang === 'ar') return 'ar';
  return 'ckb';
}

export function getLocalDateKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getPeriodMonthKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function sanitizePartnerPhoneForWa(phone: string): string {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (digits.startsWith('964')) return digits;
  if (digits.startsWith('00964')) return digits.slice(2);
  if (digits.startsWith('07') && digits.length === 11) return `964${digits.slice(1)}`;
  if (digits.startsWith('7') && digits.length === 10) return `964${digits}`;
  return digits;
}

export function formatE164IraqiPhone(phone: string): string {
  const wa = sanitizePartnerPhoneForWa(phone);
  return wa ? `+${wa}` : '';
}

export function formatPartnerCurrency(
  amountIqd: number,
  currency: 'IQD' | 'USD',
  usdToIqdRate: number = DEFAULT_USD_TO_IQD_RATE,
  lang: PartnerLang | Language = 'en'
): string {
  const safeAmount = Number.isFinite(amountIqd) ? amountIqd : 0;
  const safeRate = usdToIqdRate > 0 ? usdToIqdRate : DEFAULT_USD_TO_IQD_RATE;

  if (currency === 'USD') {
    const usd = safeAmount / safeRate;
    const formatted = usd.toLocaleString('en-US', {
      minimumFractionDigits: Math.abs(usd) < 100 && usd % 1 !== 0 ? 2 : 2,
      maximumFractionDigits: 2,
    });
    return `$${formatted}`;
  }

  const rounded = Math.round(safeAmount);
  const numStr = rounded.toLocaleString('en-US');
  const appLang = normalizePartnerLangToAppLang(lang);
  if (appLang === 'ku' || appLang === 'ar') {
    return `${numStr} د.ع`;
  }
  return `${numStr} IQD`;
}

export function getProductTitleForLang(
  product: Pick<Product, 'nameEn' | 'nameKu' | 'nameAr'>,
  lang: PartnerLang | Language
): string {
  const appLang = normalizePartnerLangToAppLang(lang);
  if (appLang === 'ku') return product.nameKu || product.nameEn || product.nameAr;
  if (appLang === 'ar') return product.nameAr || product.nameEn || product.nameKu;
  return product.nameEn || product.nameKu || product.nameAr;
}

/**
 * Computes per-unit economics for an owned SKU.
 * - FBA Merchant: Platform takes commissionPct (default 15%) of sellingPrice; partner receives (100 - commissionPct)%.
 *   Shelf rent is deducted at the monthly settlement level.
 * - Investor Lot: Net profit = max(0, sellingPrice - wholesaleCost). Partner keeps wholesaleCost recovery +
 *   profitSharePct (default 50%) of net profit; platform keeps (100 - profitSharePct)% of net profit.
 */
export function computeUnitEconomics(product: Product): {
  wholesaleCostIqd: number;
  sellingPriceIqd: number;
  commissionPct: number;
  profitSharePct: number;
  partnerUnitShareIqd: number;
  platformUnitShareIqd: number;
} {
  const sellingPriceIqd = Math.max(
    0,
    Math.round(product.sellingPrice ?? product.ourPrice ?? 0)
  );
  const wholesaleCostIqd = Math.max(
    0,
    Math.round(product.wholesaleCost ?? product.costPrice ?? 0)
  );
  const ownerType: ProductOwnerType = product.ownerType ?? 'suppermart';

  if (ownerType === 'investor_lot') {
    const profitSharePct =
      typeof product.profitSharePct === 'number' && Number.isFinite(product.profitSharePct)
        ? Math.max(0, Math.min(100, product.profitSharePct))
        : DEFAULT_INVESTOR_PROFIT_SHARE_PCT;
    const grossProfit = Math.max(0, sellingPriceIqd - wholesaleCostIqd);
    const partnerProfit = Math.round(grossProfit * (profitSharePct / 100));
    const platformUnitShareIqd = Math.max(0, grossProfit - partnerProfit);
    const partnerUnitShareIqd = Math.max(0, sellingPriceIqd - platformUnitShareIqd);
    return {
      wholesaleCostIqd,
      sellingPriceIqd,
      commissionPct: 0,
      profitSharePct,
      partnerUnitShareIqd,
      platformUnitShareIqd,
    };
  }

  // fba_merchant (or fallback)
  const commissionPct =
    typeof product.commissionPct === 'number' && Number.isFinite(product.commissionPct)
      ? Math.max(0, Math.min(100, product.commissionPct))
      : DEFAULT_FBA_COMMISSION_PCT;
  const platformUnitShareIqd = Math.round(sellingPriceIqd * (commissionPct / 100));
  const partnerUnitShareIqd = Math.max(0, sellingPriceIqd - platformUnitShareIqd);
  return {
    wholesaleCostIqd,
    sellingPriceIqd,
    commissionPct,
    profitSharePct: 0,
    partnerUnitShareIqd,
    platformUnitShareIqd,
  };
}

/**
 * Derives partner sales from explicit `partnerSales` docs, or falls back to
 * deriving anonymized sales from Admin `orders` (used ONLY inside Owner Admin Hub
 * so historical confirmed/delivered orders show up immediately even before new sales arrive).
 */
export function derivePartnerSalesFromOrdersAdmin(
  orders: OrderRecord[],
  products: Product[],
  existingPartnerSales: PartnerSaleRecord[]
): PartnerSaleRecord[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const existingKeys = new Set(
    existingPartnerSales.map((s) => `${s.orderId}__${s.productId}`)
  );
  const combined: PartnerSaleRecord[] = [...existingPartnerSales];

  const validStatuses = new Set([
    'Confirmed',
    'Packing',
    'Ready for Pickup',
    'Bought',
    'Accepted',
    'On the Way',
    'Delivered',
  ]);

  for (const order of orders) {
    if (!validStatuses.has(order.status)) continue;
    for (const item of order.items) {
      const prod = productById.get(item.productId);
      if (!prod) continue;
      if (prod.isPerishable) continue;
      if (!prod.partnerId || (prod.ownerType !== 'fba_merchant' && prod.ownerType !== 'investor_lot')) {
        continue;
      }
      const key = `${order.id}__${item.productId}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);

      const econ = computeUnitEconomics(prod);
      const qty = Math.max(1, Math.round(item.quantity || 1));
      const unitSelling = econ.sellingPriceIqd || Math.max(0, Math.round(item.ourPrice || 0));
      const grossRevenueIqd = Math.max(0, Math.round(item.lineTotal || unitSelling * qty));
      const platformFeeIqd = econ.platformUnitShareIqd * qty;
      const partnerNetEarnedIqd = Math.max(0, grossRevenueIqd - platformFeeIqd);
      const soldAtMs = order.createdAtMs || Date.now();

      combined.push({
        id: `derived_${order.id}_${prod.id}`,
        partnerId: prod.partnerId,
        orderId: order.id,
        orderRef: order.orderNumber,
        productId: prod.id,
        productNameEn: prod.nameEn,
        productNameKu: prod.nameKu,
        productNameAr: prod.nameAr,
        shelfSlot: prod.shelfSlot || '',
        ownerType: prod.ownerType,
        quantity: qty,
        unitSellingPrice: unitSelling,
        unitWholesaleCost: econ.wholesaleCostIqd,
        grossRevenueIqd,
        commissionPct: econ.commissionPct,
        profitSharePct: econ.profitSharePct,
        platformFeeIqd,
        partnerNetEarnedIqd,
        status: 'active',
        soldDate: getLocalDateKey(soldAtMs),
        soldAtMs,
      });
    }
  }

  return combined;
}

export function computePartnerDashboardSummary(params: {
  partner: PartnerRecord;
  products: Product[];
  sales: PartnerSaleRecord[];
  payouts: PartnerPayoutRecord[];
  nowMs?: number;
  targetDate?: string;
}): PartnerDashboardSummary {
  const { partner, products, sales, payouts } = params;
  const nowMs = params.nowMs ?? Date.now();
  const todayKey = params.targetDate ?? getLocalDateKey(nowMs);
  const sevenDaysAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;

  const ownedProducts = products.filter(
    (p) =>
      p.partnerId === partner.id &&
      (p.ownerType === 'fba_merchant' || p.ownerType === 'investor_lot') &&
      p.isPerishable !== true
  );

  const activeSales = sales.filter(
    (s) => s.partnerId === partner.id && s.status !== 'cancelled'
  );

  const salesByProduct = new Map<string, PartnerSaleRecord[]>();
  for (const s of activeSales) {
    const arr = salesByProduct.get(s.productId) ?? [];
    arr.push(s);
    salesByProduct.set(s.productId, arr);
  }

  const skuMetrics: PartnerSkuMetrics[] = ownedProducts.map((product) => {
    const prodSales = salesByProduct.get(product.id) ?? [];
    const econ = computeUnitEconomics(product);
    const qtyOnShelf = Math.max(
      0,
      Math.floor(product.qtyOnShelf ?? product.stock ?? 0)
    );
    const totalUnitsSold = prodSales.reduce((sum, s) => sum + s.quantity, 0);
    const qtyInitial = Math.max(
      qtyOnShelf + totalUnitsSold,
      Math.floor(product.qtyInitial ?? qtyOnShelf)
    );
    const sellThroughPct =
      qtyInitial > 0
        ? Math.min(100, Math.round((totalUnitsSold / qtyInitial) * 100))
        : 0;

    const shelfTier: ShelfQuantityTier =
      qtyOnShelf > 15 ? 'healthy' : qtyOnShelf >= 5 ? 'medium' : 'critical';

    const receivedMs = product.receivedDate
      ? Date.parse(product.receivedDate)
      : typeof product.createdAt === 'number'
        ? product.createdAt
        : nowMs;
    const daysOnShelf = Math.max(
      0,
      Math.floor((nowMs - (Number.isFinite(receivedMs) ? receivedMs : nowMs)) / 86_400_000)
    );

    let lastSaleMs: number | null = null;
    let unitsSoldToday = 0;
    let revenueTodayIqd = 0;
    let unitsSold7d = 0;
    let totalGrossRevenueIqd = 0;
    let totalPartnerNetEarnedIqd = 0;

    for (const s of prodSales) {
      totalGrossRevenueIqd += s.grossRevenueIqd;
      totalPartnerNetEarnedIqd += s.partnerNetEarnedIqd;
      if (lastSaleMs === null || s.soldAtMs > lastSaleMs) {
        lastSaleMs = s.soldAtMs;
      }
      if (s.soldDate === todayKey) {
        unitsSoldToday += s.quantity;
        revenueTodayIqd += s.grossRevenueIqd;
      }
      if (s.soldAtMs >= sevenDaysAgoMs && s.soldAtMs <= nowMs) {
        unitsSold7d += s.quantity;
      }
    }

    const daysSinceLastSale =
      lastSaleMs !== null ? Math.max(0, Math.floor((nowMs - lastSaleMs) / 86_400_000)) : null;

    const avgDailySales7d = Number((unitsSold7d / 7).toFixed(2));
    const estDaysUntilSoldOut =
      avgDailySales7d > 0 ? Math.max(0, Math.round(qtyOnShelf / avgDailySales7d)) : null;

    const isSlowMover =
      qtyOnShelf > 0 &&
      ((daysSinceLastSale !== null && daysSinceLastSale >= 14) ||
        (daysSinceLastSale === null && daysOnShelf >= 14) ||
        daysOnShelf >= 30);

    const isHotSeller =
      estDaysUntilSoldOut !== null && estDaysUntilSoldOut < 5 && avgDailySales7d > 0;

    const velocityStatus: SkuVelocityStatus = isHotSeller
      ? 'hot_seller'
      : isSlowMover
        ? 'slow_mover'
        : 'steady';

    const rentWarning45Days = daysOnShelf >= 45 && qtyOnShelf > 0;

    const shelfRentMonthlyUsd =
      typeof product.shelfRentMonthlyUsd === 'number' &&
      Number.isFinite(product.shelfRentMonthlyUsd)
        ? Math.max(0, product.shelfRentMonthlyUsd)
        : product.ownerType === 'fba_merchant'
          ? DEFAULT_FBA_SHELF_RENT_USD
          : 0;

    return {
      product,
      ownerType: product.ownerType ?? 'fba_merchant',
      qtyOnShelf,
      qtyInitial,
      sellThroughPct,
      shelfTier,
      daysOnShelf,
      daysSinceLastSale,
      unitsSoldToday,
      revenueTodayIqd,
      unitsSold7d,
      avgDailySales7d,
      estDaysUntilSoldOut,
      velocityStatus,
      rentWarning45Days,
      wholesaleCostIqd: econ.wholesaleCostIqd,
      sellingPriceIqd: econ.sellingPriceIqd,
      commissionPct: econ.commissionPct,
      profitSharePct: econ.profitSharePct,
      shelfRentMonthlyUsd,
      partnerUnitShareIqd: econ.partnerUnitShareIqd,
      platformUnitShareIqd: econ.platformUnitShareIqd,
      totalUnitsSold,
      totalGrossRevenueIqd,
      totalPartnerNetEarnedIqd,
    };
  });

  // Sort urgent items (critical / hot sellers / rent warnings) toward top
  skuMetrics.sort((a, b) => {
    const score = (m: PartnerSkuMetrics) =>
      (m.qtyOnShelf < 5 ? 4 : 0) +
      (m.velocityStatus === 'hot_seller' ? 3 : 0) +
      (m.rentWarning45Days ? 2 : 0) +
      (m.unitsSoldToday > 0 ? 1 : 0);
    return score(b) - score(a);
  });

  const totalUnitsLeft = skuMetrics.reduce((s, m) => s + m.qtyOnShelf, 0);
  const totalUnitsInitial = skuMetrics.reduce((s, m) => s + m.qtyInitial, 0);
  const totalSoldAll = skuMetrics.reduce((s, m) => s + m.totalUnitsSold, 0);
  const overallSellThroughPct =
    totalUnitsInitial > 0
      ? Math.min(100, Math.round((totalSoldAll / totalUnitsInitial) * 100))
      : 0;

  const unitsSoldToday = skuMetrics.reduce((s, m) => s + m.unitsSoldToday, 0);
  const revenueTodayIqd = skuMetrics.reduce((s, m) => s + m.revenueTodayIqd, 0);
  const lowStockCount = skuMetrics.filter((m) => m.qtyOnShelf < 5).length;
  const restockSoonCount = skuMetrics.filter(
    (m) => m.qtyOnShelf < 5 || m.velocityStatus === 'hot_seller'
  ).length;
  const slowMoverCount = skuMetrics.filter(
    (m) => m.velocityStatus === 'slow_mover'
  ).length;
  const rentWarningCount = skuMetrics.filter((m) => m.rentWarning45Days).length;

  const usdRate =
    partner.usdToIqdRate > 0 ? partner.usdToIqdRate : DEFAULT_USD_TO_IQD_RATE;

  // Monthly rent across active FBA SKUs (doubled if 45+ days warning is active)
  const monthlyShelfRentUsd = skuMetrics.reduce((sum, m) => {
    if (m.ownerType !== 'fba_merchant') return sum;
    return sum + (m.rentWarning45Days ? m.shelfRentMonthlyUsd * 2 : m.shelfRentMonthlyUsd);
  }, 0);
  const estimatedMonthlyRentIqd = Math.round(monthlyShelfRentUsd * usdRate);

  // Build monthly settlement ledger combining live sales per month + stored partnerPayouts records
  const payoutByMonth = new Map<string, PartnerPayoutRecord>();
  for (const p of payouts) {
    if (p.partnerId === partner.id) {
      payoutByMonth.set(p.periodMonth, p);
    }
  }

  const monthBuckets = new Map<
    string,
    { unitsSold: number; grossSalesIqd: number; platformFeeIqd: number }
  >();
  const currentMonth = getPeriodMonthKey(nowMs);
  if (ownedProducts.length > 0 || activeSales.length > 0) {
    monthBuckets.set(currentMonth, { unitsSold: 0, grossSalesIqd: 0, platformFeeIqd: 0 });
  }

  for (const s of activeSales) {
    const monthKey = s.soldDate.slice(0, 7) || getPeriodMonthKey(s.soldAtMs);
    const bucket = monthBuckets.get(monthKey) ?? {
      unitsSold: 0,
      grossSalesIqd: 0,
      platformFeeIqd: 0,
    };
    bucket.unitsSold += s.quantity;
    bucket.grossSalesIqd += s.grossRevenueIqd;
    bucket.platformFeeIqd += s.platformFeeIqd;
    monthBuckets.set(monthKey, bucket);
  }

  for (const [monthKey] of payoutByMonth) {
    if (!monthBuckets.has(monthKey)) {
      monthBuckets.set(monthKey, { unitsSold: 0, grossSalesIqd: 0, platformFeeIqd: 0 });
    }
  }

  const monthlyLedger: PartnerMonthlySettlementRow[] = Array.from(monthBuckets.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([periodMonth, bucket]) => {
      const existing = payoutByMonth.get(periodMonth);
      if (existing) {
        return {
          periodMonth,
          unitsSold: existing.unitsSold || bucket.unitsSold,
          grossSalesIqd: existing.grossSalesIqd || bucket.grossSalesIqd,
          commissionOrShareIqd: existing.commissionOrShareIqd,
          shelfRentUsd: existing.shelfRentUsd,
          shelfRentIqd: existing.shelfRentIqd,
          netPayoutIqd: existing.netPayoutIqd,
          status: existing.status,
          payoutRecordId: existing.id,
          paidAtMs: existing.paidAtMs ?? null,
          paidNote: existing.paidNote,
        };
      }
      const rentUsd = partner.partnerType === 'fba_merchant' ? monthlyShelfRentUsd : 0;
      const rentIqd = Math.round(rentUsd * usdRate);
      const netPayoutIqd = Math.max(
        0,
        bucket.grossSalesIqd - bucket.platformFeeIqd - rentIqd
      );
      return {
        periodMonth,
        unitsSold: bucket.unitsSold,
        grossSalesIqd: bucket.grossSalesIqd,
        commissionOrShareIqd: bucket.platformFeeIqd,
        shelfRentUsd: rentUsd,
        shelfRentIqd: rentIqd,
        netPayoutIqd,
        status: 'pending',
      };
    });

  const grossSalesAllTimeIqd = activeSales.reduce((s, x) => s + x.grossRevenueIqd, 0);
  const commissionOrShareAllTimeIqd = activeSales.reduce(
    (s, x) => s + x.platformFeeIqd,
    0
  );
  const totalPartnerEarnedIqd = monthlyLedger.reduce((s, r) => s + r.netPayoutIqd, 0);
  const paidOutIqd = monthlyLedger
    .filter((r) => r.status === 'paid')
    .reduce((s, r) => s + r.netPayoutIqd, 0);
  const pendingPayoutIqd = monthlyLedger
    .filter((r) => r.status !== 'paid')
    .reduce((s, r) => s + r.netPayoutIqd, 0);

  return {
    partner,
    skuMetrics,
    totalUnitsLeft,
    totalUnitsInitial,
    overallSellThroughPct,
    unitsSoldToday,
    revenueTodayIqd,
    hasSoldToday: unitsSoldToday > 0,
    restockSoonCount,
    lowStockCount,
    slowMoverCount,
    rentWarningCount,
    grossSalesAllTimeIqd,
    commissionOrShareAllTimeIqd,
    estimatedMonthlyRentIqd,
    totalPartnerEarnedIqd,
    paidOutIqd,
    pendingPayoutIqd,
    monthlyLedger,
  };
}

/**
 * Generates concise, trilingual (EN / Kurdish Sorani / Arabic) WhatsApp daily update copy
 * formatted in the partner's preferred currency.
 */
export function buildPartnerWhatsAppDailyMessage(params: {
  date: string;
  summary: PartnerDashboardSummary;
  appUrl: string;
}): string {
  const { date, summary, appUrl } = params;
  const { partner, skuMetrics } = summary;
  const lang = partner.preferredLang || 'en';
  const cur = partner.displayCurrency || 'IQD';
  const rate = partner.usdToIqdRate || DEFAULT_USD_TO_IQD_RATE;
  const cleanUrl = appUrl.replace(/\/+$/, '');
  const portalUrl = `${cleanUrl}/investor`;

  const revFormatted = formatPartnerCurrency(summary.revenueTodayIqd, cur, rate, lang);
  const payoutFormatted = formatPartnerCurrency(summary.pendingPayoutIqd, cur, rate, lang);

  const lowStockList = skuMetrics
    .filter((m) => m.qtyOnShelf < 5)
    .slice(0, 4)
    .map((m) => `${getProductTitleForLang(m.product, lang)} (${m.qtyOnShelf})`)
    .join(', ');

  const slowMoverList = skuMetrics
    .filter((m) => m.daysOnShelf >= 30 && m.qtyOnShelf > 0)
    .slice(0, 4)
    .map((m) => `${getProductTitleForLang(m.product, lang)} (${m.daysOnShelf}d)`)
    .join(', ');

  if (lang === 'ckb') {
    const statusLine = summary.hasSoldToday
      ? `فرۆشراوی ئەمڕۆ: ${summary.unitsSoldToday} دانە`
      : 'تا ئێستا فرۆشتن نییە';
    return [
      `نوێکردنەوەی ڕۆژانەی سوپەرمارت (${date}) - ${partner.name}`,
      `دۆخ: ${statusLine}`,
      `داهاتی ئەمڕۆ: ${revFormatted}`,
      `ئاگاداری کەمی کاڵا: ${lowStockList || 'نییە'}`,
      `کاڵای خاو (٣٠+ ڕۆژ): ${slowMoverList || 'نییە'}`,
      `پارەی چاوەڕوانکراو: ${payoutFormatted}`,
      `بینینی ڕەفە بە شێوەی ڕاستەوخۆ: ${portalUrl}`,
    ].join('\n');
  }

  if (lang === 'ar') {
    const statusLine = summary.hasSoldToday
      ? `مبيعات اليوم: ${summary.unitsSoldToday} وحدة`
      : 'لا توجد مبيعات حتى الآن';
    return [
      `التحديث اليومي من سوبرمارت (${date}) - ${partner.name}`,
      `الحالة: ${statusLine}`,
      `إيرادات اليوم: ${revFormatted}`,
      `تنبيه نقص المخزون: ${lowStockList || 'لا يوجد'}`,
      `منتجات بطيئة الحركة (+30 يوم): ${slowMoverList || 'لا يوجد'}`,
      `الرصيد المستحق للدفع: ${payoutFormatted}`,
      `عرض الرف المباشر: ${portalUrl}`,
    ].join('\n');
  }

  const statusLine = summary.hasSoldToday
    ? `SOLD TODAY: ${summary.unitsSoldToday} units`
    : 'NO SALES YET';
  return [
    `SupperMart Daily Update (${date}) - ${partner.name}`,
    `Status: ${statusLine}`,
    `Revenue Today: ${revFormatted}`,
    `Low Stock Alert: ${lowStockList || 'None'}`,
    `Slow Movers (30+ days): ${slowMoverList || 'None'}`,
    `Pending Payout: ${payoutFormatted}`,
    `Open live shelf view: ${portalUrl}`,
  ].join('\n');
}

/**
 * Webhook-Ready Daily Investor & Merchant Digest Builder
 * -----------------------------------------------------------------------------
 * Returns a clean, deterministic JSON array (one object per active partner) ready
 * for automated daily dispatch.
 *
 * HOW TO AUTOMATE (Firebase Scheduled Cloud Function + WhatsApp Cloud API / n8n):
 * 1. Create a Firebase Cloud Function v2 scheduler:
 *    `export const dispatchDailyInvestorDigests = onSchedule({ schedule: "0 20 * * *", timeZone: "Asia/Baghdad" }, async () => { ... })`
 * 2. Read active `partners`, tagged `products`, `partnerSales`, and `partnerPayouts`
 *    using Firebase Admin SDK and pass them to `buildDailyInvestorDigestPayload(today, ...)`.
 * 3. Filter entries where `entry.shouldSendToday && entry.hasWhatsApp && !entry.sentToday`.
 * 4. Option A — Official Meta WhatsApp Cloud API:
 *    POST `https://graph.facebook.com/v20.0/${PHONE_NUMBER_ID}/messages`
 *    with Bearer `${WHATSAPP_CLOUD_TOKEN}` and approved template or `text.body = entry.messageText`.
 * 5. Option B — n8n Webhook:
 *    POST `process.env.N8N_INVESTOR_DIGEST_WEBHOOK_URL` with `{ date, digests: payload }`
 *    and iterate items in n8n to dispatch via WhatsApp Business / UltraMsg and update
 *    `partners/{partnerId}.lastAlertSentDate = date`.
 */
export function buildDailyInvestorDigestPayload(
  date: string,
  partners: PartnerRecord[],
  products: Product[],
  sales: PartnerSaleRecord[],
  payouts: PartnerPayoutRecord[],
  appUrl: string = typeof window !== 'undefined' ? window.location.origin : 'https://suppermart.iq'
): DailyInvestorDigestPayload[] {
  const nowMs = Date.parse(`${date}T23:59:59`) || Date.now();
  const activePartners = partners.filter((p) => p.active);

  return activePartners.map((partner) => {
    const summary = computePartnerDashboardSummary({
      partner,
      products,
      sales,
      payouts,
      nowMs,
      targetDate: date,
    });
    const lang = partner.preferredLang || 'en';
    const cur = partner.displayCurrency || 'IQD';
    const rate = partner.usdToIqdRate || DEFAULT_USD_TO_IQD_RATE;

    const shouldSendToday =
      partner.dailyAlertMode === 'always' || summary.hasSoldToday;

    const messageText = buildPartnerWhatsAppDailyMessage({
      date,
      summary,
      appUrl,
    });
    const waPhone = sanitizePartnerPhoneForWa(partner.phone);
    const whatsappUrl = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(messageText)}`
      : '';

    return {
      date,
      partnerId: partner.id,
      partnerName: partner.name,
      partnerType: partner.partnerType,
      phone: partner.phone,
      hasWhatsApp: partner.hasWhatsApp,
      lang,
      displayCurrency: cur,
      dailyAlertMode: partner.dailyAlertMode,
      shouldSendToday,
      soldToday: summary.hasSoldToday,
      unitsSoldToday: summary.unitsSoldToday,
      revenueTodayIqd: summary.revenueTodayIqd,
      items: summary.skuMetrics.map((m) => ({
        productId: m.product.id,
        sku: m.product.sku || m.product.itemCode || m.product.id,
        nameEn: m.product.nameEn,
        nameKu: m.product.nameKu,
        nameAr: m.product.nameAr,
        shelfSlot: m.product.shelfSlot || '',
        qtyOnShelf: m.qtyOnShelf,
        unitsSoldToday: m.unitsSoldToday,
        revenueTodayIqd: m.revenueTodayIqd,
        daysOnShelf: m.daysOnShelf,
      })),
      lowStock: summary.skuMetrics
        .filter((m) => m.qtyOnShelf < 5)
        .map((m) => ({
          productId: m.product.id,
          name: getProductTitleForLang(m.product, lang),
          qtyOnShelf: m.qtyOnShelf,
          shelfSlot: m.product.shelfSlot || '',
        })),
      slowMovers: summary.skuMetrics
        .filter((m) => m.daysOnShelf >= 30 && m.qtyOnShelf > 0)
        .map((m) => ({
          productId: m.product.id,
          name: getProductTitleForLang(m.product, lang),
          daysOnShelf: m.daysOnShelf,
          qtyOnShelf: m.qtyOnShelf,
        })),
      pendingPayoutIqd: summary.pendingPayoutIqd,
      pendingPayoutFormatted: formatPartnerCurrency(
        summary.pendingPayoutIqd,
        cur,
        rate,
        lang
      ),
      messageText,
      whatsappUrl,
      lastAlertSentDate: partner.lastAlertSentDate ?? null,
      sentToday: partner.lastAlertSentDate === date,
    };
  });
}

function escapeCsvSafeCell(raw: string | number | boolean | null | undefined): string {
  let str = raw === null || raw === undefined ? '' : String(raw);
  // Neutralize CSV formula injection (=, +, -, @)
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generatePartnerSettlementCsv(
  partner: PartnerRecord,
  rows: PartnerMonthlySettlementRow[]
): string {
  const headers = [
    'Partner',
    'Type',
    'Month',
    'Units Sold',
    'Gross Sales (IQD)',
    'Commission / Profit Share (IQD)',
    'Shelf Rent (USD)',
    'Shelf Rent (IQD)',
    'Net Payout (IQD)',
    'Net Payout (USD)',
    'USD/IQD Rate',
    'Status',
  ];
  const rate = partner.usdToIqdRate > 0 ? partner.usdToIqdRate : DEFAULT_USD_TO_IQD_RATE;
  const lines = [headers.join(',')];
  for (const r of rows) {
    const netUsd = (r.netPayoutIqd / rate).toFixed(2);
    lines.push(
      [
        partner.name,
        partner.partnerType,
        r.periodMonth,
        r.unitsSold,
        r.grossSalesIqd,
        r.commissionOrShareIqd,
        r.shelfRentUsd,
        r.shelfRentIqd,
        r.netPayoutIqd,
        netUsd,
        rate,
        r.status.toUpperCase(),
      ]
        .map(escapeCsvSafeCell)
        .join(',')
    );
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
