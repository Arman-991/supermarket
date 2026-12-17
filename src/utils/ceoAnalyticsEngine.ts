import type {
  AdminTabId,
  ClubSettingsConfig,
  FlexSettingsConfig,
  OrderRecord,
  PartnerActionRequest,
  PartnerPayoutRecord,
  PartnerRecord,
  PartnerSaleRecord,
  Product,
  StoryClaimRecord,
  UserProfile,
} from '../types/grocery';
import {
  DEFAULT_CLUB_CONFIG,
  evaluateUserClubStatus,
} from './clubEngine';
import {
  DAY_MS,
  DEFAULT_FLEX_CONFIG,
  computeFlexAdminKpis,
} from './flexBnpl';
import {
  computePartnerDashboardSummary,
  getLocalDateKey,
} from './partnerEconomics';

export type CeoAlertId =
  | 'unverified_first_orders'
  | 'pending_story_claims'
  | 'flex_day25_reminders'
  | 'investor_restock'
  | 'investor_daily_reports';

export interface CeoActionAlertItem {
  id: CeoAlertId;
  count: number;
  targetTab: AdminTabId;
  severity: 'danger' | 'warning' | 'info';
}

export interface CeoDailyGmvPoint {
  dateKey: string;
  label: string;
  grossGmvIqd: number;
  deliveredPaidGmvIqd: number;
  totalOrders: number;
  deliveredOrders: number;
  cancelledOrFakeOrders: number;
  failedCodRatePct: number;
}

export interface CeoTodayVs7DayMetrics {
  todayGrossGmvIqd: number;
  todayDeliveredGmvIqd: number;
  todayOrders: number;
  todayDeliveredOrders: number;
  todayFailedCodRatePct: number;
  yesterdayGrossGmvIqd: number;
  yesterdayOrders: number;
  vsYesterdayPct: number;
  sevenDayGrossGmvIqd: number;
  sevenDayDeliveredGmvIqd: number;
  sevenDayOrders: number;
  sevenDayDeliveredOrders: number;
  sevenDayCancelledOrFakeCount: number;
  sevenDayFailedCodRatePct: number;
  series: CeoDailyGmvPoint[];
}

export interface CeoMembershipMix {
  silverCount: number;
  goldCount: number;
  platinumCount: number;
  totalMembers: number;
  silverPct: number;
  goldPct: number;
  platinumPct: number;
  founding500Claimed: number;
  founding500Total: number;
  founding500Remaining: number;
}

export interface CeoInvestorVaultSummary {
  externalShelfValueIqd: number;
  suppermartSkuCount: number;
  partnerSkuCount: number;
  fbaSkuCount: number;
  investorLotSkuCount: number;
  totalActiveSkus: number;
  pendingPayoutsIqd: number;
}

export interface CeoErbilZoneDemandRow {
  id:
    | 'cluster_empire_ankawa'
    | 'cluster_gulan_dream'
    | 'cluster_majidi_kasnazan'
    | 'cluster_60m_darato'
    | 'cluster_other';
  nameEn: string;
  nameKu: string;
  nameAr: string;
  orderCount: number;
  deliveredRevenueIqd: number;
  sharePct: number;
}

function getCustomerKey(order: Pick<OrderRecord, 'userId' | 'phoneNormalized'>): string {
  return (order.phoneNormalized || order.userId || '').trim();
}

export function computeCeoActionAlerts(params: {
  orders: OrderRecord[];
  storyClaims: StoryClaimRecord[];
  users: UserProfile[];
  products: Product[];
  partnerRequests: PartnerActionRequest[];
  partners: PartnerRecord[];
  partnerSales?: PartnerSaleRecord[];
  flexConfig?: FlexSettingsConfig;
  nowMs?: number;
}): CeoActionAlertItem[] {
  const nowMs = params.nowMs ?? Date.now();
  const flexConfig = params.flexConfig ?? DEFAULT_FLEX_CONFIG;
  const todayKey = getLocalDateKey(nowMs);

  // 1. Unverified First Orders: active pre-confirmation orders from customers without a prior Delivered order
  const deliveredCustomers = new Set<string>();
  for (const order of params.orders) {
    if (order.status === 'Delivered') {
      const k = getCustomerKey(order);
      if (k) deliveredCustomers.add(k);
    }
  }
  const unverifiedFirstOrdersCount = params.orders.filter((o) => {
    if (o.status !== 'New' && o.status !== 'Pending' && o.status !== 'Called') {
      return false;
    }
    const k = getCustomerKey(o);
    return !k || !deliveredCustomers.has(k);
  }).length;

  // 2. Pending Story Claims
  const pendingStoryClaimsCount = params.storyClaims.filter(
    (c) => c.status === 'pending_review'
  ).length;

  // 3. Flex Day 25+ Reminders (due within 5 days OR overdue)
  const flexKpis = computeFlexAdminKpis(params.users, flexConfig, nowMs);
  const flexRemindersDueCount = flexKpis.overdueCount + flexKpis.dueWithin5DaysCount;

  // 4. Investor Low-Stock (qtyOnShelf <= 5) + pending Partner Restock/Flash requests
  const partnerLowStockCount = params.products.filter(
    (p) =>
      p.isActive &&
      (p.ownerType === 'fba_merchant' || p.ownerType === 'investor_lot') &&
      (p.qtyOnShelf ?? 0) <= 5
  ).length;
  const pendingPartnerRequestsCount = params.partnerRequests.filter(
    (r) => r.status === 'pending'
  ).length;
  const investorRestockCount = partnerLowStockCount + pendingPartnerRequestsCount;

  // 5. Daily Investor Reports Not Yet Sent today
  const partnersWithSalesToday = new Set<string>();
  for (const sale of params.partnerSales ?? []) {
    if (sale.status === 'active' && sale.soldDate === todayKey) {
      partnersWithSalesToday.add(sale.partnerId);
    }
  }
  const unsentDailyReportsCount = params.partners.filter((partner) => {
    if (!partner.active || !partner.hasWhatsApp) return false;
    if (partner.lastAlertSentDate === todayKey) return false;
    if (partner.dailyAlertMode === 'only_if_sold') {
      return partnersWithSalesToday.has(partner.id);
    }
    return true;
  }).length;

  return [
    {
      id: 'unverified_first_orders',
      count: unverifiedFirstOrdersCount,
      targetTab: 'orders',
      severity: unverifiedFirstOrdersCount > 0 ? 'warning' : 'info',
    },
    {
      id: 'pending_story_claims',
      count: pendingStoryClaimsCount,
      targetTab: 'growth',
      severity: pendingStoryClaimsCount > 0 ? 'warning' : 'info',
    },
    {
      id: 'flex_day25_reminders',
      count: flexRemindersDueCount,
      targetTab: 'flex',
      severity: flexKpis.overdueCount > 0 ? 'danger' : flexRemindersDueCount > 0 ? 'warning' : 'info',
    },
    {
      id: 'investor_restock',
      count: investorRestockCount,
      targetTab: 'investors',
      severity: investorRestockCount > 0 ? 'warning' : 'info',
    },
    {
      id: 'investor_daily_reports',
      count: unsentDailyReportsCount,
      targetTab: 'investors',
      severity: unsentDailyReportsCount > 0 ? 'warning' : 'info',
    },
  ];
}

export function computeTodayVs7DayMetrics(
  orders: OrderRecord[],
  nowMs: number = Date.now()
): CeoTodayVs7DayMetrics {
  const days: CeoDailyGmvPoint[] = [];
  const dayMap = new Map<string, CeoDailyGmvPoint>();

  for (let offset = 6; offset >= 0; offset -= 1) {
    const ms = nowMs - offset * DAY_MS;
    const key = getLocalDateKey(ms);
    const label = key.slice(5); // MM-DD
    const point: CeoDailyGmvPoint = {
      dateKey: key,
      label,
      grossGmvIqd: 0,
      deliveredPaidGmvIqd: 0,
      totalOrders: 0,
      deliveredOrders: 0,
      cancelledOrFakeOrders: 0,
      failedCodRatePct: 0,
    };
    days.push(point);
    dayMap.set(key, point);
  }

  for (const order of orders) {
    const key = getLocalDateKey(order.createdAtMs || nowMs);
    const bucket = dayMap.get(key);
    if (!bucket) continue;

    bucket.totalOrders += 1;
    const total = Math.max(0, Math.round(order.grandTotal || 0));

    if (order.status === 'Cancelled' || order.status === 'Fake') {
      bucket.cancelledOrFakeOrders += 1;
    } else {
      bucket.grossGmvIqd += total;
    }

    if (order.status === 'Delivered') {
      bucket.deliveredOrders += 1;
      bucket.deliveredPaidGmvIqd += total;
    }
  }

  for (const point of days) {
    point.failedCodRatePct =
      point.totalOrders > 0
        ? Math.round((point.cancelledOrFakeOrders / point.totalOrders) * 1000) / 10
        : 0;
  }

  const today = days[days.length - 1];
  const yesterday = days[days.length - 2];

  const sevenDayGrossGmvIqd = days.reduce((s, d) => s + d.grossGmvIqd, 0);
  const sevenDayDeliveredGmvIqd = days.reduce((s, d) => s + d.deliveredPaidGmvIqd, 0);
  const sevenDayOrders = days.reduce((s, d) => s + d.totalOrders, 0);
  const sevenDayDeliveredOrders = days.reduce((s, d) => s + d.deliveredOrders, 0);
  const sevenDayCancelledOrFakeCount = days.reduce((s, d) => s + d.cancelledOrFakeOrders, 0);
  const sevenDayFailedCodRatePct =
    sevenDayOrders > 0
      ? Math.round((sevenDayCancelledOrFakeCount / sevenDayOrders) * 1000) / 10
      : 0;

  const vsYesterdayPct =
    yesterday && yesterday.grossGmvIqd > 0
      ? Math.round(((today.grossGmvIqd - yesterday.grossGmvIqd) / yesterday.grossGmvIqd) * 100)
      : today.grossGmvIqd > 0
        ? 100
        : 0;

  return {
    todayGrossGmvIqd: today.grossGmvIqd,
    todayDeliveredGmvIqd: today.deliveredPaidGmvIqd,
    todayOrders: today.totalOrders,
    todayDeliveredOrders: today.deliveredOrders,
    todayFailedCodRatePct: today.failedCodRatePct,
    yesterdayGrossGmvIqd: yesterday?.grossGmvIqd ?? 0,
    yesterdayOrders: yesterday?.totalOrders ?? 0,
    vsYesterdayPct,
    sevenDayGrossGmvIqd,
    sevenDayDeliveredGmvIqd,
    sevenDayOrders,
    sevenDayDeliveredOrders,
    sevenDayCancelledOrFakeCount,
    sevenDayFailedCodRatePct,
    series: days,
  };
}

export function computeMembershipMix(
  users: UserProfile[],
  clubConfig: ClubSettingsConfig = DEFAULT_CLUB_CONFIG,
  nowMs: number = Date.now()
): CeoMembershipMix {
  let silverCount = 0;
  let goldCount = 0;
  let platinumCount = 0;
  let foundingUsersCount = 0;

  for (const user of users) {
    if (user.isFoundingMember) foundingUsersCount += 1;
    const status = evaluateUserClubStatus(user, clubConfig, nowMs);
    if (status.tier === 'platinum') platinumCount += 1;
    else if (status.tier === 'gold') goldCount += 1;
    else silverCount += 1;
  }

  const totalMembers = users.length;
  const pct = (count: number) =>
    totalMembers > 0 ? Math.round((count / totalMembers) * 1000) / 10 : 0;

  const founding500Total = Math.max(10, clubConfig.founding500TotalSpots || 500);
  const founding500Claimed = Math.min(
    founding500Total,
    Math.max(clubConfig.founding500ClaimedCount || 0, foundingUsersCount)
  );
  const founding500Remaining = Math.max(0, founding500Total - founding500Claimed);

  return {
    silverCount,
    goldCount,
    platinumCount,
    totalMembers,
    silverPct: pct(silverCount),
    goldPct: pct(goldCount),
    platinumPct: pct(platinumCount),
    founding500Claimed,
    founding500Total,
    founding500Remaining,
  };
}

export function computeInvestorVaultSummary(
  products: Product[],
  partners: PartnerRecord[],
  partnerSales: PartnerSaleRecord[],
  partnerPayouts: PartnerPayoutRecord[]
): CeoInvestorVaultSummary {
  const activeProducts = products.filter((p) => p.isActive !== false);
  let suppermartSkuCount = 0;
  let fbaSkuCount = 0;
  let investorLotSkuCount = 0;
  let externalShelfValueIqd = 0;

  for (const p of activeProducts) {
    const ownerType = p.ownerType ?? 'suppermart';
    if (ownerType === 'fba_merchant' || ownerType === 'investor_lot') {
      if (ownerType === 'fba_merchant') fbaSkuCount += 1;
      else investorLotSkuCount += 1;

      const qty = Math.max(0, Math.round(p.qtyOnShelf ?? 0));
      const unitSelling = Math.max(0, Math.round(p.sellingPrice ?? p.ourPrice ?? 0));
      externalShelfValueIqd += qty * unitSelling;
    } else {
      suppermartSkuCount += 1;
    }
  }

  let pendingPayoutsIqd = 0;
  if (partners.length > 0) {
    for (const partner of partners) {
      const summary = computePartnerDashboardSummary({
        partner,
        products,
        sales: partnerSales,
        payouts: partnerPayouts,
      });
      pendingPayoutsIqd += summary.pendingPayoutIqd;
    }
  } else {
    pendingPayoutsIqd = partnerPayouts
      .filter((row) => row.status === 'pending')
      .reduce((sum, row) => sum + Math.max(0, Math.round(row.netPayoutIqd || 0)), 0);
  }

  const partnerSkuCount = fbaSkuCount + investorLotSkuCount;
  return {
    externalShelfValueIqd,
    suppermartSkuCount,
    partnerSkuCount,
    fbaSkuCount,
    investorLotSkuCount,
    totalActiveSkus: activeProducts.length,
    pendingPayoutsIqd,
  };
}

const ERBIL_CLUSTERS: Array<{
  id: CeoErbilZoneDemandRow['id'];
  nameEn: string;
  nameKu: string;
  nameAr: string;
  keywords: string[];
}> = [
  {
    id: 'cluster_empire_ankawa',
    nameEn: 'Empire, Ankawa & Villages',
    nameKu: 'ئیمپایەر، عەنکاوە و گوندەکان',
    nameAr: 'إمباير وعنكاوا والقرى',
    keywords: [
      'empire',
      'ankawa',
      'english-village',
      'english village',
      'italian-village',
      'italian village',
      'american',
      'عەنکاوە',
      'عنكاوا',
      'ئیمپایەر',
      'إمباير',
      'گوندی ئینگلیزی',
      'القرية الانكليزية',
      'القرية الايطالية',
    ],
  },
  {
    id: 'cluster_gulan_dream',
    nameEn: 'Gulan, Dream City & Bakhtiari',
    nameKu: 'گوڵان، دریم سیتی و بەختیاری',
    nameAr: 'كولان ودريم سيتي وبختياري',
    keywords: [
      'gulan',
      'dream',
      'bakhtiari',
      'vital',
      'naz',
      'گوڵان',
      'جولان',
      'كولان',
      'دریم',
      'دريم',
      'بەختیاری',
      'بختياري',
    ],
  },
  {
    id: 'cluster_majidi_kasnazan',
    nameEn: 'Majidi, Kasnazan & Bahrka',
    nameKu: 'مەجیدی، کەسنەزان و بەحرکە',
    nameAr: 'ماجدي وكسنزان وبحركة',
    keywords: [
      'majidi',
      'kasnazan',
      'bahrka',
      'roshnbiri',
      'مەجیدی',
      'ماجدي',
      'کەسنەزان',
      'كسنزان',
      'بەحرکە',
      'بحركة',
    ],
  },
  {
    id: 'cluster_60m_darato',
    nameEn: '60m / Darato & South Erbil',
    nameKu: '٦٠ مەتری، دارەتوو و باشوور',
    nameAr: 'شارع 60، دارتو والجنوب',
    keywords: [
      '60m',
      '60 m',
      '40m',
      '100m',
      '120m',
      'darato',
      'shorsh',
      'badawa',
      'دارەتوو',
      'دارتو',
      'شۆڕش',
      'باداوە',
      '٦٠ مەتری',
      '60 مەتری',
    ],
  },
];

export function computeErbilZoneDemand(
  orders: OrderRecord[]
): CeoErbilZoneDemandRow[] {
  const buckets = new Map<CeoErbilZoneDemandRow['id'], CeoErbilZoneDemandRow>();
  for (const cluster of ERBIL_CLUSTERS) {
    buckets.set(cluster.id, {
      id: cluster.id,
      nameEn: cluster.nameEn,
      nameKu: cluster.nameKu,
      nameAr: cluster.nameAr,
      orderCount: 0,
      deliveredRevenueIqd: 0,
      sharePct: 0,
    });
  }
  const otherBucket: CeoErbilZoneDemandRow = {
    id: 'cluster_other',
    nameEn: 'Other Erbil Neighborhoods',
    nameKu: 'گەڕەکەکانی تری هەولێر',
    nameAr: 'أحياء أربيل الأخرى',
    orderCount: 0,
    deliveredRevenueIqd: 0,
    sharePct: 0,
  };

  let totalMatched = 0;

  for (const order of orders) {
    if (order.status === 'Fake') continue;
    const haystack = `${order.zoneId ?? ''} ${order.addressText ?? ''} ${order.landmarkNote ?? ''}`
      .toLowerCase()
      .trim();

    let target: CeoErbilZoneDemandRow | undefined;
    for (const cluster of ERBIL_CLUSTERS) {
      if (cluster.keywords.some((kw) => haystack.includes(kw))) {
        target = buckets.get(cluster.id);
        break;
      }
    }
    if (!target) {
      target = otherBucket;
    }

    target.orderCount += 1;
    totalMatched += 1;
    if (order.status === 'Delivered') {
      target.deliveredRevenueIqd += Math.max(0, Math.round(order.grandTotal || 0));
    }
  }

  const rows = [...Array.from(buckets.values()), otherBucket].map((row) => ({
    ...row,
    sharePct:
      totalMatched > 0 ? Math.round((row.orderCount / totalMatched) * 1000) / 10 : 0,
  }));

  return rows.sort(
    (a, b) =>
      b.orderCount - a.orderCount || b.deliveredRevenueIqd - a.deliveredRevenueIqd
  );
}
