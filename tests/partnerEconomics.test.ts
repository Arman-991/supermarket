import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDailyInvestorDigestPayload,
  computePartnerDashboardSummary,
  computeUnitEconomics,
  formatPartnerCurrency,
  generatePartnerSettlementCsv,
} from '../src/utils/partnerEconomics';
import type {
  PartnerPayoutRecord,
  PartnerRecord,
  PartnerSaleRecord,
  Product,
} from '../src/types/grocery';

const sampleFbaPartner: PartnerRecord = {
  id: 'karwan-fba',
  name: 'Karwan Trading',
  phone: '+9647501234567',
  hasWhatsApp: true,
  preferredLang: 'en',
  displayCurrency: 'USD',
  partnerType: 'fba_merchant',
  dailyAlertMode: 'always',
  usdToIqdRate: 1500,
  bankOrWalletNote: 'FIB 0750-123-4567',
  active: true,
};

const sampleInvestorPartner: PartnerRecord = {
  id: 'zanyar-inv',
  name: 'Zanyar Capital',
  phone: '+9647709876543',
  hasWhatsApp: true,
  preferredLang: 'ckb',
  displayCurrency: 'IQD',
  partnerType: 'investor_lot',
  dailyAlertMode: 'only_if_sold',
  usdToIqdRate: 1500,
  bankOrWalletNote: 'Cash pickup',
  active: true,
};

const sampleProducts: Product[] = [
  {
    id: 'sku-olive-oil',
    sku: 'OLV-01',
    categoryId: 'grocery-oil',
    subcategoryId: 'oil',
    nameEn: 'Extra Virgin Olive Oil 1L',
    nameKu: 'ڕۆنی زەیتوون ١ لیتر',
    nameAr: 'زيت زيتون بكر 1 لتر',
    size: '1L',
    ourPrice: 12000,
    marketPrice: 14000,
    imageUrl: '',
    section: 'popular',
    isActive: true,
    ownerType: 'fba_merchant',
    partnerId: 'karwan-fba',
    isPerishable: false,
    shelfSlot: 'A2-S3',
    qtyOnShelf: 4,
    qtyInitial: 24,
    wholesaleCost: 8000,
    sellingPrice: 12000,
    shelfRentMonthlyUsd: 45,
    commissionPct: 15,
    receivedDate: '2026-01-01',
  },
  {
    id: 'sku-coffee-lot',
    sku: 'COF-02',
    categoryId: 'grocery-drinks',
    subcategoryId: 'coffee',
    nameEn: 'Turkish Coffee 500g',
    nameKu: 'قاوەی تورکی ٥٠٠ گرام',
    nameAr: 'قهوة تركية 500 غرام',
    size: '500g',
    ourPrice: 10000,
    marketPrice: 11500,
    imageUrl: '',
    section: 'popular',
    isActive: true,
    ownerType: 'investor_lot',
    partnerId: 'zanyar-inv',
    isPerishable: false,
    shelfSlot: 'B1-S2',
    qtyOnShelf: 30,
    qtyInitial: 50,
    wholesaleCost: 6000,
    sellingPrice: 10000,
    profitSharePct: 50,
    receivedDate: '2026-03-01',
  },
];

test('computeUnitEconomics handles FBA commission and Investor 50% net profit share accurately', () => {
  const fba = computeUnitEconomics(sampleProducts[0]);
  assert.equal(fba.sellingPriceIqd, 12000);
  assert.equal(fba.platformUnitShareIqd, 1800); // 15% of 12,000
  assert.equal(fba.partnerUnitShareIqd, 10200);

  const inv = computeUnitEconomics(sampleProducts[1]);
  assert.equal(inv.sellingPriceIqd, 10000);
  assert.equal(inv.wholesaleCostIqd, 6000);
  // Net profit = 4000, 50% share => platform 2000, investor keeps 6000 cost + 2000 profit = 8000
  assert.equal(inv.platformUnitShareIqd, 2000);
  assert.equal(inv.partnerUnitShareIqd, 8000);
});

test('computePartnerDashboardSummary flags Hot Seller, 45-day rent warning, and accurate settlement ledger', () => {
  const nowMs = Date.parse('2026-03-10T18:00:00Z');
  const sales: PartnerSaleRecord[] = [
    {
      id: 's1',
      partnerId: 'karwan-fba',
      orderId: 'ord-1',
      orderRef: 'SM-1001',
      productId: 'sku-olive-oil',
      productNameEn: 'Extra Virgin Olive Oil 1L',
      productNameKu: 'ڕۆنی زەیتوون ١ لیتر',
      productNameAr: 'زيت زيتون بكر 1 لتر',
      shelfSlot: 'A2-S3',
      ownerType: 'fba_merchant',
      quantity: 14,
      unitSellingPrice: 12000,
      unitWholesaleCost: 8000,
      grossRevenueIqd: 168000,
      commissionPct: 15,
      profitSharePct: 0,
      platformFeeIqd: 25200,
      partnerNetEarnedIqd: 142800,
      status: 'active',
      soldDate: '2026-03-10',
      soldAtMs: nowMs - 3600_000,
    },
  ];
  const payouts: PartnerPayoutRecord[] = [];

  const summary = computePartnerDashboardSummary({
    partner: sampleFbaPartner,
    products: sampleProducts,
    sales,
    payouts,
    nowMs,
    targetDate: '2026-03-10',
  });

  assert.equal(summary.unitsSoldToday, 14);
  assert.equal(summary.hasSoldToday, true);
  assert.equal(summary.skuMetrics.length, 1);
  const sku = summary.skuMetrics[0];
  assert.equal(sku.avgDailySales7d, 2); // 14 / 7
  assert.equal(sku.estDaysUntilSoldOut, 2); // 4 / 2
  assert.equal(sku.velocityStatus, 'hot_seller');
  assert.equal(sku.rentWarning45Days, true); // Jan 1 -> Mar 10 = 68 days
  assert.equal(sku.shelfTier, 'critical'); // qtyOnShelf = 4 < 5
});

test('buildDailyInvestorDigestPayload respects dailyAlertMode, language, and WhatsApp URL encoding', () => {
  const digests = buildDailyInvestorDigestPayload(
    '2026-03-10',
    [sampleFbaPartner, sampleInvestorPartner],
    sampleProducts,
    [],
    [],
    'https://suppermart.iq'
  );

  assert.equal(digests.length, 2);
  const fbaDigest = digests.find((d) => d.partnerId === 'karwan-fba')!;
  const invDigest = digests.find((d) => d.partnerId === 'zanyar-inv')!;

  assert.equal(fbaDigest.shouldSendToday, true); // dailyAlertMode === 'always' even with 0 sales
  assert.match(fbaDigest.messageText, /NO SALES YET/);
  assert.match(fbaDigest.whatsappUrl, /^https:\/\/wa\.me\/9647501234567\?text=/);

  assert.equal(invDigest.shouldSendToday, false); // dailyAlertMode === 'only_if_sold' with 0 sales
  assert.match(invDigest.messageText, /نوێکردنەوەی ڕۆژانەی سوپەرمارت/);
});

test('formatPartnerCurrency and generatePartnerSettlementCsv escape formula injection safely', () => {
  assert.equal(formatPartnerCurrency(15000, 'USD', 1500, 'en'), '$10.00');
  assert.equal(formatPartnerCurrency(15000, 'IQD', 1500, 'ckb'), '15,000 د.ع');

  const maliciousPartner: PartnerRecord = {
    ...sampleFbaPartner,
    name: '=CMD|calc',
  };
  const csv = generatePartnerSettlementCsv(maliciousPartner, [
    {
      periodMonth: '2026-03',
      unitsSold: 10,
      grossSalesIqd: 120000,
      commissionOrShareIqd: 18000,
      shelfRentUsd: 45,
      shelfRentIqd: 67500,
      netPayoutIqd: 34500,
      status: 'pending',
    },
  ]);
  assert.ok(csv.includes("'=CMD|calc"));
});
