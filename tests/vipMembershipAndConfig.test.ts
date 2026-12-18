import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APP_SPLASH_CONFIG,
  DEFAULT_MEMBERSHIP_PLAN_CONFIG,
  DEFAULT_STORE_MASTER_CONFIG,
  PHYSICAL_MEMBERSHIP_CARD_PRODUCT_ID,
  applyBulkPriceAdjustment,
  buildPhysicalMembershipCardProduct,
  calculateVipCheckoutBenefits,
  computeDiscountPercent,
  generateUniqueVipCodes,
  getEffectiveMembershipCodeStatus,
  isPhysicalMembershipCardProduct,
  isVipMembershipActive,
  mergeAppSplashConfig,
  mergeStoreMasterConfig,
  normalizeVipCode,
  resolveSplashPlaybackUrl,
  roundTo250Iqd,
} from '../src/utils/storeConfigEngine.ts';
import type {
  MembershipCodeRecord,
  Product,
  VipMembershipProfile,
} from '../src/types/grocery.ts';

describe('Store Config & Splash Video Engine', () => {
  it('rounds IQD amounts cleanly to 250 IQD banknote steps', () => {
    assert.equal(roundTo250Iqd(0), 0);
    assert.equal(roundTo250Iqd(-500), 0);
    assert.equal(roundTo250Iqd(1120), 1000);
    assert.equal(roundTo250Iqd(1130), 1250);
    assert.equal(roundTo250Iqd(15000), 15000);
    assert.equal(roundTo250Iqd(2375), 2500);
  });

  it('computes discount percentage accurately against other shop prices', () => {
    assert.equal(computeDiscountPercent(8000, 10000), 20);
    assert.equal(computeDiscountPercent(10000, 10000), 0);
    assert.equal(computeDiscountPercent(12000, 10000), 0);
    assert.equal(computeDiscountPercent(0, 10000), 0);
  });

  it('resolves splash playback URL with cache-busting ?v= version and fallback', () => {
    assert.equal(resolveSplashPlaybackUrl(null), '/splash.mp4?v=1');
    assert.equal(
      resolveSplashPlaybackUrl({
        splashVideoUrl: '/splash.mp4',
        splashVideoVersion: 42,
      }),
      '/splash.mp4?v=42'
    );
    assert.equal(
      resolveSplashPlaybackUrl({
        splashVideoUrl: 'https://cdn.example.com/intro.mp4?alt=media&v=1',
        splashVideoVersion: 99,
      }),
      'https://cdn.example.com/intro.mp4?alt=media&v=99'
    );
    assert.equal(
      resolveSplashPlaybackUrl({
        splashVideoUrl: 'blob:http://localhost:3000/abc',
        splashVideoVersion: 5,
      }),
      'blob:http://localhost:3000/abc'
    );
  });

  it('merges partial splash and master store configs safely with clamping', () => {
    const splash = mergeAppSplashConfig({
      splashEnabled: false,
      splashMaxDurationSec: 999,
      splashVideoVersion: 7,
    });
    assert.equal(splash.splashEnabled, false);
    assert.equal(splash.splashMaxDurationSec, 30);
    assert.equal(splash.splashVideoUrl, DEFAULT_APP_SPLASH_CONFIG.splashVideoUrl);

    const store = mergeStoreMasterConfig({
      deliveryFeeIqd: 2610,
      freeDeliveryThresholdIqd: 30000,
      minimumOrderIqd: 7500,
      cashBankPercent: 3.5,
      warehouseLateMinutes: 8,
      onboardingEnabled: false,
      membership: {
        ...DEFAULT_MEMBERSHIP_PLAN_CONFIG,
        priceIqd: 19900,
        discountPercent: 12,
      },
    });
    assert.equal(store.deliveryFeeIqd, 2500);
    assert.equal(store.freeDeliveryThresholdIqd, 30000);
    assert.equal(store.minimumOrderIqd, 7500);
    assert.equal(store.cashBankPercent, 3.5);
    assert.equal(store.warehouseLateMinutes, 8);
    assert.equal(store.onboardingEnabled, false);
    assert.equal(store.membership.priceIqd, 20000);
    assert.equal(store.membership.discountPercent, 12);
    assert.equal(store.whatsappNumber, DEFAULT_STORE_MASTER_CONFIG.whatsappNumber);
  });

  it('applies bulk category price adjustments rounded to 250 IQD', () => {
    const sampleProducts: Product[] = [
      {
        id: 'p1',
        categoryId: 'dairy',
        subcategoryId: 'milk',
        departmentId: 'grocery',
        nameKu: 'شیر',
        nameAr: 'حليب',
        nameEn: 'Milk',
        size: '1L',
        ourPrice: 2000,
        marketPrice: 2500,
        otherShopPrice: 2500,
        imageUrl: '',
        section: 'popular',
        inStock: true,
        isActive: true,
      },
      {
        id: 'p2',
        categoryId: 'snacks',
        subcategoryId: 'chips',
        departmentId: 'grocery',
        nameKu: 'چیپس',
        nameAr: 'شيبس',
        nameEn: 'Chips',
        size: '100g',
        ourPrice: 1000,
        marketPrice: 1500,
        otherShopPrice: 1500,
        imageUrl: '',
        section: 'deals',
        inStock: true,
        isActive: true,
      },
    ];

    const patches = applyBulkPriceAdjustment(sampleProducts, {
      mode: 'percent',
      value: 10,
      targetField: 'both',
      categoryId: 'dairy',
    });

    assert.equal(patches.length, 1);
    assert.equal(patches[0].id, 'p1');
    assert.equal(patches[0].ourPrice, 2250);
    assert.equal(patches[0].otherShopPrice, 2750);
  });
});

describe('Physical VIP Membership Card & Code Engine', () => {
  it('normalizes VIP codes and generates unique collision-free batches', () => {
    assert.equal(normalizeVipCode('  sm-vip-8k4p ! '), 'SM-VIP-8K4P');
    const existing = ['SM-VIP-AAAA', 'SM-VIP-BBBB'];
    const batch = generateUniqueVipCodes(50, existing);
    assert.equal(batch.length, 50);
    const unique = new Set(batch);
    assert.equal(unique.size, 50);
    for (const code of batch) {
      assert.match(code, /^SM-VIP-[A-Z0-9]{4}$/);
      assert.ok(!existing.includes(code));
    }
  });

  it('evaluates VIP active state and code expiry accurately', () => {
    const now = 1_750_000_000_000;
    const activeVip: VipMembershipProfile = {
      active: true,
      code: 'SM-VIP-9X2K',
      planName: 'Suppermart VIP Card',
      discountPercent: 10,
      freeDelivery: true,
      cashbackMultiplier: 2,
      activatedAt: now - 10_000,
      expiresAt: now + 86_400_000,
    };
    assert.equal(isVipMembershipActive(activeVip, now), true);
    assert.equal(
      isVipMembershipActive({ ...activeVip, expiresAt: now - 1 }, now),
      false
    );
    assert.equal(
      isVipMembershipActive({ ...activeVip, active: false }, now),
      false
    );

    const record: MembershipCodeRecord = {
      code: 'SM-VIP-9X2K',
      status: 'active',
      planId: 'suppermart-vip',
      planName: 'Suppermart VIP Card',
      priceIqd: 15000,
      validityDays: 30,
      discountPercent: 10,
      freeDelivery: true,
      cashbackMultiplier: 2,
      expiresAtMs: now - 5000,
      createdAtMs: now - 100000,
    };
    assert.equal(getEffectiveMembershipCodeStatus(record, now), 'expired');
    assert.equal(
      getEffectiveMembershipCodeStatus({ ...record, status: 'revoked' }, now),
      'revoked'
    );
  });

  it('computes VIP checkout benefits for active members and upsell savings for non-VIPs', () => {
    const now = 1_750_000_000_000;
    const activeVip: VipMembershipProfile = {
      active: true,
      code: 'SM-VIP-7H3M',
      planName: 'Suppermart VIP Card',
      discountPercent: 10,
      freeDelivery: true,
      cashbackMultiplier: 2,
      activatedAt: now - 1000,
      expiresAt: now + 30 * 86_400_000,
    };

    const activeRes = calculateVipCheckoutBenefits({
      merchandiseSubtotalIqd: 25000,
      baseDeliveryFeeIqd: 2000,
      baseCashbackIqd: 500,
      vip: activeVip,
      planConfig: DEFAULT_MEMBERSHIP_PLAN_CONFIG,
      nowMs: now,
    });
    assert.equal(activeRes.isVipActive, true);
    assert.equal(activeRes.effectiveDeliveryFeeIqd, 0);
    assert.equal(activeRes.vipDiscountAmountIqd, 2500);
    assert.equal(activeRes.vipDeliverySavedIqd, 2000);
    assert.equal(activeRes.vipTotalSavingsIqd, 4500);
    assert.equal(activeRes.boostedCashbackIqd, 1000);
    assert.equal(activeRes.potentialSavingsIfVipIqd, 0);

    const nonVipRes = calculateVipCheckoutBenefits({
      merchandiseSubtotalIqd: 25000,
      baseDeliveryFeeIqd: 2000,
      baseCashbackIqd: 500,
      vip: null,
      planConfig: DEFAULT_MEMBERSHIP_PLAN_CONFIG,
      nowMs: now,
    });
    assert.equal(nonVipRes.isVipActive, false);
    assert.equal(nonVipRes.effectiveDeliveryFeeIqd, 2000);
    assert.equal(nonVipRes.vipDiscountAmountIqd, 0);
    assert.equal(nonVipRes.boostedCashbackIqd, 500);
    assert.equal(nonVipRes.potentialSavingsIfVipIqd, 4500);
  });

  it('builds the canonical Physical Membership Card product accurately', () => {
    const card = buildPhysicalMembershipCardProduct({
      ...DEFAULT_MEMBERSHIP_PLAN_CONFIG,
      priceIqd: 15000,
      validityDays: 30,
    });
    assert.equal(card.id, PHYSICAL_MEMBERSHIP_CARD_PRODUCT_ID);
    assert.equal(isPhysicalMembershipCardProduct(card.id), true);
    assert.equal(isPhysicalMembershipCardProduct('other-id'), false);
    assert.equal(card.ourPrice, 15000);
    assert.equal(card.inStock, true);
    assert.equal(card.bnplEligible, false);
  });
});
