import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SEASONAL_MASK_CONFIG,
  HOLIDAY_DEFAULT_PNG_PATHS,
  SEASONAL_FILTER_STAMPS,
  SEASONAL_MASK_PRESETS,
  SEASONAL_MASK_PRESET_ORDER,
  getSeasonalMaskTextByLang,
  isSeasonalMaskActiveForDepartment,
  isSeasonalMaskDarkSurface,
  matchesSeasonalStamp,
  mergeSeasonalMaskConfig,
  sanitizeSeasonalMaskPayload,
} from '../src/config/seasonalMaskPresets';
import type { Product } from '../src/types/grocery';

function makeProduct(overrides: Partial<Product>): Product {
  return {
    id: 'p-1',
    nameEn: 'Test Item',
    nameKu: 'کاڵای تاقیکردنەوە',
    nameAr: 'منتج تجريبي',
    categoryId: 'cat-pantry',
    subcategoryId: 'sub-pantry',
    size: '1 pc',
    ourPrice: 2500,
    marketPrice: 3000,
    imageUrl: '/products/test.png',
    isActive: true,
    inStock: true,
    section: 'recommended',
    ...overrides,
  };
}

test('default Holiday Feast preset ships all 4 real PNG paths and zero 20 MIN copy', () => {
  assert.equal(DEFAULT_SEASONAL_MASK_CONFIG.enabled, true);
  assert.equal(DEFAULT_SEASONAL_MASK_CONFIG.presetId, 'christmas_holiday_feast');
  assert.equal(
    DEFAULT_SEASONAL_MASK_CONFIG.awningPngUrl,
    HOLIDAY_DEFAULT_PNG_PATHS.awningPngUrl
  );
  assert.equal(
    DEFAULT_SEASONAL_MASK_CONFIG.leftGarlandPngUrl,
    HOLIDAY_DEFAULT_PNG_PATHS.leftGarlandPngUrl
  );
  assert.equal(
    DEFAULT_SEASONAL_MASK_CONFIG.rightGarlandPngUrl,
    HOLIDAY_DEFAULT_PNG_PATHS.rightGarlandPngUrl
  );
  assert.equal(
    DEFAULT_SEASONAL_MASK_CONFIG.cardCornerPngUrl,
    HOLIDAY_DEFAULT_PNG_PATHS.cardCornerPngUrl
  );

  for (const id of SEASONAL_MASK_PRESET_ORDER) {
    const preset = SEASONAL_MASK_PRESETS[id];
    assert.ok(preset, `preset ${id} exists`);
    const allCopy = [
      preset.config.bannerTitle.ku,
      preset.config.bannerTitle.ar,
      preset.config.bannerTitle.en,
      preset.config.bannerSubtitle.ku,
      preset.config.bannerSubtitle.ar,
      preset.config.bannerSubtitle.en,
    ].join(' ');
    assert.equal(/20\s*min/i.test(allCopy), false, `no 20 MIN text in ${id}`);
  }
});

test('isSeasonalMaskActiveForDepartment strictly scopes mask to Supermarket (grocery) only', () => {
  const activeMask = DEFAULT_SEASONAL_MASK_CONFIG;
  assert.equal(isSeasonalMaskActiveForDepartment(activeMask, 'grocery'), true);
  assert.equal(isSeasonalMaskActiveForDepartment(activeMask, null), false);
  assert.equal(isSeasonalMaskActiveForDepartment(activeMask, undefined), false);
  assert.equal(isSeasonalMaskActiveForDepartment(activeMask, 'food-restaurants'), false);
  assert.equal(isSeasonalMaskActiveForDepartment(activeMask, 'sweets-nuts'), false);
  assert.equal(isSeasonalMaskActiveForDepartment(activeMask, 'pharmacy'), false);

  const offMask = SEASONAL_MASK_PRESETS.everyday_off.config;
  assert.equal(isSeasonalMaskActiveForDepartment(offMask, 'grocery'), false);

  const disabledHoliday = { ...activeMask, enabled: false };
  assert.equal(isSeasonalMaskActiveForDepartment(disabledHoliday, 'grocery'), false);
});

test('isSeasonalMaskDarkSurface detects dark emerald/crimson vs light spring/everyday', () => {
  assert.equal(isSeasonalMaskDarkSurface(SEASONAL_MASK_PRESETS.christmas_holiday_feast.config), true);
  assert.equal(isSeasonalMaskDarkSurface(SEASONAL_MASK_PRESETS.holiday_crimson.config), true);
  assert.equal(isSeasonalMaskDarkSurface(SEASONAL_MASK_PRESETS.ramadan_eid.config), true);
  assert.equal(isSeasonalMaskDarkSurface(SEASONAL_MASK_PRESETS.spring_newroz.config), false);
  assert.equal(isSeasonalMaskDarkSurface(SEASONAL_MASK_PRESETS.everyday_off.config), false);
});

test('mergeSeasonalMaskConfig & sanitizeSeasonalMaskPayload reject XSS URLs and unsafe CSS', () => {
  const merged = mergeSeasonalMaskConfig({
    enabled: true,
    presetId: 'christmas_holiday_feast',
    backgroundColor: 'url(javascript:alert(1)); background: red',
    awningPngUrl: 'javascript:alert(1)',
    leftGarlandPngUrl: 'https://firebasestorage.googleapis.com/v0/b/demo/o/left.png',
    plaqueBgColor: 'not-a-hex;color:red',
    priceStickerBgColor: '#F3D179',
    bannerTitle: { ku: '  تاقیکردنەوە  ', ar: '', en: 'Custom Title' },
  });

  assert.equal(
    merged.backgroundColor,
    SEASONAL_MASK_PRESETS.christmas_holiday_feast.config.backgroundColor
  );
  assert.equal(merged.awningPngUrl, '');
  assert.equal(
    merged.leftGarlandPngUrl,
    'https://firebasestorage.googleapis.com/v0/b/demo/o/left.png'
  );
  assert.equal(merged.plaqueBgColor, '#7A181F');
  assert.equal(merged.priceStickerBgColor, '#F3D179');
  assert.equal(getSeasonalMaskTextByLang(merged.bannerTitle, 'ku'), 'تاقیکردنەوە');
  assert.equal(
    getSeasonalMaskTextByLang(merged.bannerTitle, 'ar'),
    DEFAULT_SEASONAL_MASK_CONFIG.bannerTitle.ar
  );

  const sanitized = sanitizeSeasonalMaskPayload(merged);
  assert.deepEqual(sanitized, merged);
});

test('3 scalloped vintage stamps filter real products accurately across categories and deals', () => {
  assert.equal(SEASONAL_FILTER_STAMPS.length, 3);

  const tomatoes = makeProduct({
    id: 'p-tomato',
    nameEn: 'Fresh Erbil Tomatoes',
    categoryId: 'cat-fruits-veg',
    marketPrice: 2500,
    ourPrice: 2500,
  });
  const chocolate = makeProduct({
    id: 'p-choc',
    nameEn: 'Belgian Chocolate Gift Box',
    categoryId: 'cat-sweets',
    marketPrice: 5000,
    ourPrice: 5000,
  });
  const dealRice = makeProduct({
    id: 'p-rice',
    nameEn: 'Basmati Rice 5kg',
    categoryId: 'cat-pantry',
    ourPrice: 9000,
    marketPrice: 11000,
    showInDeals: true,
  });

  assert.equal(matchesSeasonalStamp(tomatoes, 'fresh_picks'), true);
  assert.equal(matchesSeasonalStamp(tomatoes, 'gifts_sweets'), false);

  assert.equal(matchesSeasonalStamp(chocolate, 'gifts_sweets'), true);
  assert.equal(matchesSeasonalStamp(chocolate, 'fresh_picks'), false);

  assert.equal(matchesSeasonalStamp(dealRice, 'festive_feast'), true);
});
