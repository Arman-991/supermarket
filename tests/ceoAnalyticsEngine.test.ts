import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  FunnelEventRecord,
  OrderRecord,
  PartnerActionRequest,
  PartnerPayoutRecord,
  PartnerRecord,
  PartnerSaleRecord,
  Product,
  StoryClaimRecord,
  UserProfile,
} from '../src/types/grocery';
import {
  computeCeoActionAlerts,
  computeErbilZoneDemand,
  computeInvestorVaultSummary,
  computeMembershipMix,
  computeTodayVs7DayMetrics,
} from '../src/utils/ceoAnalyticsEngine';
import { DEFAULT_CLUB_CONFIG } from '../src/utils/clubEngine';
import { DAY_MS, DEFAULT_FLEX_CONFIG } from '../src/utils/flexBnpl';
import { computeConversionFunnelMetrics } from '../src/utils/funnelEngine';
import { getLocalDateKey } from '../src/utils/partnerEconomics';
import { buildSeoMetadata } from '../src/utils/seoManager';

function makeOrder(overrides: Partial<OrderRecord>): OrderRecord {
  const now = Date.UTC(2026, 11, 16, 10, 0, 0);
  return {
    id: 'o-1',
    orderNumber: 'SM-1001',
    userId: 'u-1',
    customerName: 'Arman',
    phoneDisplay: '0750 111 2222',
    phoneNormalized: '9647501112222',
    addressText: 'Empire World',
    buildingNotes: '',
    gps: null,
    googleMapsUrl: '',
    items: [],
    subtotal: 20000,
    totalSavings: 3000,
    deliveryFee: 0,
    grandTotal: 20000,
    status: 'Delivered',
    createdAtMs: now,
    updatedAtMs: now,
    ...overrides,
  };
}

test('computeCeoActionAlerts surfaces unverified first orders, pending stories, Flex day 25+, investor restock & unsent daily reports', () => {
  const nowMs = Date.UTC(2026, 11, 16, 12, 0, 0);
  const todayKey = getLocalDateKey(nowMs);

  const orders: OrderRecord[] = [
    makeOrder({ id: 'o-delivered', userId: 'u-old', phoneNormalized: '9647501110000', status: 'Delivered' }),
    makeOrder({ id: 'o-first-new', userId: 'u-new1', phoneNormalized: '9647502220001', status: 'New' }),
    makeOrder({ id: 'o-repeat-new', userId: 'u-old', phoneNormalized: '9647501110000', status: 'Called' }),
  ];

  const storyClaims: StoryClaimRecord[] = [
    {
      id: 'sc-1',
      uid: 'u-1',
      customerName: 'Sara',
      phoneDisplay: '0750 333 4444',
      phoneNormalized: '9647503334444',
      orderId: 'o-1',
      orderNumber: 'SM-1001',
      platform: 'instagram',
      socialHandle: '@sara',
      bonusIqd: 2000,
      status: 'pending_review',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    },
    {
      id: 'sc-2',
      uid: 'u-2',
      customerName: 'Dara',
      phoneDisplay: '0750 333 5555',
      phoneNormalized: '9647503335555',
      orderId: 'o-2',
      orderNumber: 'SM-1002',
      platform: 'tiktok',
      socialHandle: '@dara',
      bonusIqd: 2000,
      status: 'approved',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    },
  ];

  const users: UserProfile[] = [
    {
      uid: 'u-due-soon',
      fullName: 'Zana',
      phoneDisplay: '0750 555 1111',
      phoneNormalized: '9647505551111',
      addressText: 'Ankawa',
      buildingNotes: '',
      gps: null,
      language: 'ku',
      cart: [],
      flexBalanceOwed: 12000,
      flexDueDate: new Date(nowMs + 2 * DAY_MS).toISOString(),
    },
    {
      uid: 'u-overdue',
      fullName: 'Karwan',
      phoneDisplay: '0750 555 2222',
      phoneNormalized: '9647505552222',
      addressText: 'Gulan',
      buildingNotes: '',
      gps: null,
      language: 'ku',
      cart: [],
      flexBalanceOwed: 8000,
      flexDueDate: new Date(nowMs - 2 * DAY_MS).toISOString(),
    },
  ];

  const products: Product[] = [
    {
      id: 'p-partner-low',
      categoryId: 'snacks',
      subcategoryId: 'chips',
      nameKu: 'چپس',
      nameAr: 'شيبس',
      nameEn: 'Chips',
      size: '1 pack',
      ourPrice: 2000,
      marketPrice: 2500,
      imageUrl: '/img.png',
      section: 'recommended',
      isActive: true,
      ownerType: 'fba_merchant',
      qtyOnShelf: 3,
    },
  ];

  const partnerRequests: PartnerActionRequest[] = [
    {
      id: 'pr-1',
      partnerId: 'part-1',
      partnerName: 'Erbil Traders',
      productId: 'p-partner-low',
      productNameEn: 'Chips',
      productNameKu: 'چپس',
      productNameAr: 'شيبس',
      shelfSlot: 'A1',
      requestType: 'restock',
      requestedQty: 20,
      note: 'Restock soon',
      status: 'pending',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    },
  ];

  const partners: PartnerRecord[] = [
    {
      id: 'part-1',
      name: 'Erbil Traders',
      phone: '0750 100 2000',
      hasWhatsApp: true,
      preferredLang: 'ckb',
      displayCurrency: 'IQD',
      partnerType: 'fba_merchant',
      dailyAlertMode: 'always',
      usdToIqdRate: 1500,
      bankOrWalletNote: '',
      active: true,
      lastAlertSentDate: null,
    },
    {
      id: 'part-2',
      name: 'Sent Partner',
      phone: '0750 100 3000',
      hasWhatsApp: true,
      preferredLang: 'en',
      displayCurrency: 'USD',
      partnerType: 'investor_lot',
      dailyAlertMode: 'always',
      usdToIqdRate: 1500,
      bankOrWalletNote: '',
      active: true,
      lastAlertSentDate: todayKey,
    },
  ];

  const alerts = computeCeoActionAlerts({
    orders,
    storyClaims,
    users,
    products,
    partnerRequests,
    partners,
    flexConfig: DEFAULT_FLEX_CONFIG,
    nowMs,
  });

  const byId = Object.fromEntries(alerts.map((a) => [a.id, a]));
  assert.equal(byId.unverified_first_orders.count, 1);
  assert.equal(byId.unverified_first_orders.targetTab, 'orders');
  assert.equal(byId.pending_story_claims.count, 1);
  assert.equal(byId.pending_story_claims.targetTab, 'growth');
  assert.equal(byId.flex_day25_reminders.count, 2);
  assert.equal(byId.flex_day25_reminders.severity, 'danger');
  assert.equal(byId.investor_restock.count, 2);
  assert.equal(byId.investor_daily_reports.count, 1);
});

test('computeTodayVs7DayMetrics computes 7-day GMV, delivered paid GMV, and failed COD rate', () => {
  const nowMs = Date.UTC(2026, 11, 16, 15, 0, 0);
  const orders: OrderRecord[] = [
    makeOrder({ id: 't-1', grandTotal: 30000, status: 'Delivered', createdAtMs: nowMs }),
    makeOrder({ id: 't-2', grandTotal: 20000, status: 'Cancelled', createdAtMs: nowMs }),
    makeOrder({ id: 'y-1', grandTotal: 25000, status: 'Delivered', createdAtMs: nowMs - DAY_MS }),
    makeOrder({ id: 'old-out', grandTotal: 99000, status: 'Delivered', createdAtMs: nowMs - 10 * DAY_MS }),
  ];

  const metrics = computeTodayVs7DayMetrics(orders, nowMs);
  assert.equal(metrics.series.length, 7);
  assert.equal(metrics.todayGrossGmvIqd, 30000);
  assert.equal(metrics.todayDeliveredGmvIqd, 30000);
  assert.equal(metrics.todayFailedCodRatePct, 50);
  assert.equal(metrics.sevenDayGrossGmvIqd, 55000);
  assert.equal(metrics.sevenDayDeliveredGmvIqd, 55000);
  assert.equal(metrics.sevenDayOrders, 3);
  assert.equal(metrics.sevenDayFailedCodRatePct, 33.3);
});

test('computeMembershipMix, computeInvestorVaultSummary, and computeErbilZoneDemand aggregate correctly', () => {
  const nowMs = Date.UTC(2026, 11, 16, 12, 0, 0);
  const baseUser: UserProfile = {
    uid: 'u-1',
    fullName: 'User',
    phoneDisplay: '0750 000 0001',
    phoneNormalized: '9647500000001',
    addressText: 'Ankawa',
    buildingNotes: '',
    gps: null,
    language: 'ku',
    cart: [],
  };
  const users: UserProfile[] = [
    { ...baseUser, uid: 'u-s', membershipTier: 'silver', isFoundingMember: true },
    {
      ...baseUser,
      uid: 'u-g',
      membershipTier: 'gold',
      membershipExpiry: new Date(nowMs + 10 * DAY_MS).toISOString(),
    },
    {
      ...baseUser,
      uid: 'u-p',
      membershipTier: 'platinum',
      membershipExpiry: new Date(nowMs + 60 * DAY_MS).toISOString(),
    },
  ];
  const mix = computeMembershipMix(users, { ...DEFAULT_CLUB_CONFIG, founding500ClaimedCount: 120 }, nowMs);
  assert.equal(mix.silverCount, 1);
  assert.equal(mix.goldCount, 1);
  assert.equal(mix.platinumCount, 1);
  assert.equal(mix.founding500Claimed, 120);
  assert.equal(mix.founding500Remaining, 380);

  const products: Product[] = [
    {
      id: 'sm-1',
      categoryId: 'produce',
      subcategoryId: 'veg',
      nameKu: 'تەماتە',
      nameAr: 'طماطم',
      nameEn: 'Tomatoes',
      size: '1 kg',
      ourPrice: 1000,
      marketPrice: 1500,
      imageUrl: '/a.jpg',
      section: 'recommended',
      isActive: true,
      ownerType: 'suppermart',
    },
    {
      id: 'fba-1',
      categoryId: 'snacks',
      subcategoryId: 'nuts',
      nameKu: 'بادام',
      nameAr: 'لوز',
      nameEn: 'Almonds',
      size: '500g',
      ourPrice: 8000,
      marketPrice: 9500,
      sellingPrice: 8000,
      qtyOnShelf: 10,
      imageUrl: '/b.jpg',
      section: 'recommended',
      isActive: true,
      ownerType: 'fba_merchant',
      partnerId: 'part-1',
    },
  ];
  const partners: PartnerRecord[] = [
    {
      id: 'part-1',
      name: 'Partner 1',
      phone: '0750 111 2222',
      hasWhatsApp: true,
      preferredLang: 'en',
      displayCurrency: 'IQD',
      partnerType: 'fba_merchant',
      dailyAlertMode: 'always',
      usdToIqdRate: 1500,
      bankOrWalletNote: '',
      active: true,
    },
  ];
  const partnerSales: PartnerSaleRecord[] = [
    {
      id: 'ps-1',
      partnerId: 'part-1',
      orderId: 'o-1',
      orderRef: 'SM-1001',
      productId: 'fba-1',
      productNameEn: 'Almonds',
      productNameKu: 'بادام',
      productNameAr: 'لوز',
      shelfSlot: 'B2',
      ownerType: 'fba_merchant',
      quantity: 2,
      unitSellingPrice: 8000,
      unitWholesaleCost: 5000,
      grossRevenueIqd: 16000,
      commissionPct: 15,
      profitSharePct: 0,
      platformFeeIqd: 2400,
      partnerNetEarnedIqd: 13600,
      status: 'active',
      soldDate: '2026-12-16',
      soldAtMs: nowMs,
    },
  ];
  const partnerPayouts: PartnerPayoutRecord[] = [];
  const vault = computeInvestorVaultSummary(products, partners, partnerSales, partnerPayouts);
  assert.equal(vault.suppermartSkuCount, 1);
  assert.equal(vault.partnerSkuCount, 1);
  assert.equal(vault.externalShelfValueIqd, 80000);
  assert.ok(vault.pendingPayoutsIqd >= 0);

  const zoneOrders: OrderRecord[] = [
    makeOrder({ id: 'z1', addressText: 'Empire World Tower 2', grandTotal: 25000 }),
    makeOrder({ id: 'z2', addressText: 'Gulan St near Dream City', grandTotal: 15000 }),
    makeOrder({ id: 'z3', addressText: 'کەسنەزان', grandTotal: 18000 }),
    makeOrder({ id: 'z4', addressText: '60m Street Darato', grandTotal: 12000 }),
  ];
  const zones = computeErbilZoneDemand(zoneOrders);
  assert.equal(zones.reduce((s, z) => s + z.orderCount, 0), 4);
  assert.equal(zones[0].sharePct, 25);
});

test('computeConversionFunnelMetrics and buildSeoMetadata produce expected funnel stages and dynamic ref SEO', () => {
  const nowMs = Date.UTC(2026, 11, 16, 12, 0, 0);
  const events: FunnelEventRecord[] = [
    { id: '1', eventName: 'app_open', sessionId: 's1', createdAtMs: nowMs },
    { id: '2', eventName: 'app_open', sessionId: 's2', createdAtMs: nowMs },
    { id: '3', eventName: 'onboarding_completed', sessionId: 's1', createdAtMs: nowMs },
    { id: '4', eventName: 'add_to_cart', sessionId: 's1', createdAtMs: nowMs },
    { id: '5', eventName: 'order_placed', sessionId: 's1', createdAtMs: nowMs },
    { id: '6', eventName: 'order_delivered_paid', sessionId: 's1', createdAtMs: nowMs },
    { id: '7', eventName: 'deal_250_unlocked', sessionId: 's1', createdAtMs: nowMs },
  ];

  const funnel = computeConversionFunnelMetrics(events, [], 30, nowMs);
  assert.equal(funnel.stages[0].count, 2);
  assert.equal(funnel.stages[4].count, 1);
  assert.equal(funnel.overallConversionPct, 50);
  assert.equal(funnel.secondaryCounts.deal250Unlocked, 1);

  const seoKu = buildSeoMetadata({
    language: 'ku',
    origin: 'https://suppermart.iq',
    refCode: 'ARMAN34',
    referrerFirstName: 'Arman',
  });
  assert.equal(seoKu.langAttr, 'ckb');
  assert.equal(seoKu.dirAttr, 'rtl');
  assert.ok(seoKu.ogTitle.includes('Arman'));
  assert.equal(seoKu.ogUrl, 'https://suppermart.iq/?ref=ARMAN34');
});
