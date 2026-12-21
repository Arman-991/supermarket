import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFamilyBasketComparison,
  DEFAULT_FAMILY_BASKET_ITEMS,
} from '../src/data/basketComparison';
import {
  OG_IMAGE_ABSOLUTE_URL,
  SITE_CANONICAL_URL,
  SUPPERMART_STRINGS,
} from '../src/data/strings';
import type { Product } from '../src/types/grocery';

test('computeFamilyBasketComparison calculates positive bazaar savings from structured seed data', () => {
  const result = computeFamilyBasketComparison([]);
  assert.equal(result.lines.length, DEFAULT_FAMILY_BASKET_ITEMS.length);
  assert.ok(result.bazaarTotalIqd > result.suppermartTotalIqd);
  assert.equal(
    result.totalSavingsIqd,
    result.bazaarTotalIqd - result.suppermartTotalIqd
  );
  assert.ok(result.savingsPercent >= 10 && result.savingsPercent <= 35);
  assert.ok(result.todoVerifyCount > 0, 'Unverified bazaar items must stay transparently marked');
});

test('computeFamilyBasketComparison merges live Firestore prices and upgrades verification status', () => {
  const liveProducts: Product[] = [
    {
      id: 'prod-21',
      categoryId: 'groceries',
      subcategoryId: 'rice',
      nameKu: 'برنجی بەسمەتی دەنک درێژ ٥ کگم',
      nameAr: 'أرز بسمتي 5 كغم',
      nameEn: 'Basmati Rice 5kg',
      size: '5 kg',
      ourPrice: 11000,
      marketPrice: 13250,
      otherShopPrice: 13500,
      imageUrl: '',
      section: 'deals',
      isActive: true,
    },
  ];

  const result = computeFamilyBasketComparison(liveProducts);
  const riceLine = result.lines.find((l) => l.productId === 'prod-21');
  assert.ok(riceLine);
  assert.equal(riceLine.suppermartPriceIqd, 11000);
  assert.equal(riceLine.bazaarPriceIqd, 13500);
  assert.equal(riceLine.savingsIqd, 2500);
  assert.equal(riceLine.verificationStatus, 'live_firestore');
  assert.equal(riceLine.todoNote, undefined);
  assert.equal(result.liveMatchedCount, 1);
});

test('centralized strings enforce lower-than-bazaar positioning with zero fast-delivery claims', () => {
  const bannedSpeedPattern =
    /fast delivery|20-minute|20 min|25 min|گەیاندنی خێرا|توصيل سريع|express delivery/i;

  for (const lang of ['ku', 'en', 'ar'] as const) {
    const serialized = JSON.stringify(SUPPERMART_STRINGS[lang]);
    assert.equal(
      bannedSpeedPattern.test(serialized),
      false,
      `Found banned speed-positioning text in ${lang} strings`
    );
  }

  assert.equal(SITE_CANONICAL_URL, 'https://suppermart1.netlify.app/');
  assert.ok(OG_IMAGE_ABSOLUTE_URL.startsWith('https://suppermart1.netlify.app/'));
});
