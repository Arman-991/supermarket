import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import type { Category, OrderRecord, Product } from '../types/grocery';
import {
  buildExcelCommitPayload,
  buildProductsExcelTemplateWorkbook,
  buildWeeklyBackupWorkbook,
  computeQuickAddSavings,
  convertGoogleDriveImageUrl,
  evaluateWeeklyBackupStatus,
  parseExcelOrCsvProducts,
  parseExcelPrice,
  sanitizeSpreadsheetCell,
} from './excelProducts';
import {
  isProductMissingPhoto,
  resolveProductFallbackPhotoUrl,
  resolveProductParentCategory,
} from './productFallbackMedia';
import { createSecretTapTracker } from './secretAdminUnlock';

const SAMPLE_CATEGORIES: Category[] = [
  {
    id: 'produce',
    nameKu: 'میوە و سەوزە',
    nameAr: 'خضار وفواكه',
    nameEn: 'Fruits & Vegetables',
    icon: '🍅',
    subcategories: [{ id: 'vegetables', nameKu: 'سەوزە', nameAr: 'خضار', nameEn: 'Vegetables' }],
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'dairy',
    nameKu: 'شیرەمەنی و هێلکە',
    nameAr: 'ألبان وبيض',
    nameEn: 'Dairy & Eggs',
    icon: '🥛',
    subcategories: [{ id: 'milk', nameKu: 'شیر', nameAr: 'حليب', nameEn: 'Milk' }],
    sortOrder: 2,
    isActive: true,
  },
];

const EXISTING_PRODUCTS: Product[] = [
  {
    id: 'p-tomato-1kg',
    categoryId: 'produce',
    subcategoryId: 'vegetables',
    nameKu: 'تەماتە',
    nameAr: 'طماطم',
    nameEn: 'Tomatoes',
    size: '1 kg',
    ourPrice: 1250,
    marketPrice: 1750,
    imageUrl: 'data:image/webp;base64,EXISTING_PHOTO_DATA',
    section: 'deals',
    inStock: true,
    showInDeals: true,
    showInPopular: true,
    isNew: false,
    isActive: true,
  },
];

test('secret 5-tap unlock triggers on 5 rapid taps within 3s and resets', () => {
  const tracker = createSecretTapTracker(5, 3000);
  assert.equal(tracker.recordTap(1000), false);
  assert.equal(tracker.recordTap(1400), false);
  assert.equal(tracker.recordTap(1900), false);
  assert.equal(tracker.recordTap(2300), false);
  assert.equal(tracker.recordTap(2900), true);
  // Immediately resets after triggering
  assert.equal(tracker.recordTap(3000), false);
});

test('secret 5-tap unlock ignores taps outside the 3s sliding window', () => {
  const tracker = createSecretTapTracker(5, 3000);
  assert.equal(tracker.recordTap(0), false);
  assert.equal(tracker.recordTap(1000), false);
  assert.equal(tracker.recordTap(2000), false);
  assert.equal(tracker.recordTap(3500), false); // tap at 0 expired -> 3 taps in window
  assert.equal(tracker.recordTap(4500), false); // tap at 1000 expired -> 3 taps
  assert.equal(tracker.recordTap(4600), false); // 4 taps
  assert.equal(tracker.recordTap(4700), true); // 5 taps within 3000ms
});

test('parseExcelPrice handles commas, spaces, Kurdish/Arabic numerals, and currency suffixes', () => {
  assert.equal(parseExcelPrice(1500), 1500);
  assert.equal(parseExcelPrice('1,750'), 1750);
  assert.equal(parseExcelPrice('٢٬٥٠٠ د.ع'), 2500);
  assert.equal(parseExcelPrice('3 250 IQD'), 3250);
  assert.equal(Number.isNaN(parseExcelPrice('')), true);
  assert.equal(Number.isNaN(parseExcelPrice('abc')), true);
});

test('Excel parser auto-selects Products_Import sheet, preserves Sorani/Arabic UTF-8, silently ignores TOTAL/AVG & blank rows', () => {
  const wb = XLSX.utils.book_new();

  // First decoy sheet (Summary) — parser must prefer "Products_Import"
  const wsSummary = XLSX.utils.aoa_to_sheet([['Summary'], ['Total Products', 100]]);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // Products_Import sheet with Kurdish Sorani letters (ۆ، ێ، ڕ، ڵ), Arabic, formula columns, TOTAL/AVG row, blank row, empty ID
  const wsImport = XLSX.utils.aoa_to_sheet([
    [
      'id',
      'categoryId',
      'subcategory',
      'nameKu',
      'nameAr',
      'nameEn',
      'size',
      'ourPrice',
      'marketPrice',
      'inStock',
      'showInDeals',
      'showInPopular',
      'isNew',
      'isActive',
      'imageUrl',
      'marketPriceNote',
      'savingsIQD',
      'discountPct',
    ],
    // Existing product with blank imageUrl (should preserve existing photo when keepExistingPhotos=true)
    [
      'p-tomato-1kg',
      'produce',
      'vegetables',
      'تەماتەی هەولێرێ ڕۆژانە و ڵ',
      'طماطم أربيل طازجة',
      'Fresh Erbil Tomatoes',
      '1 kg',
      '1,000',
      '1,750',
      'TRUE',
      '1',
      'yes',
      'FALSE',
      'TRUE',
      '',
      'Majidi Mall',
      750,
      43,
    ],
    // New product with blank ID -> auto-generated safe Firestore ID
    [
      '',
      'dairy',
      'milk',
      'شیری تازەی ڕۆژانە',
      'حليب طازج يومي',
      'Daily Fresh Milk',
      '1 L',
      1750,
      2250,
      true,
      false,
      true,
      true,
      true,
      'https://example.com/milk.jpg',
      '',
      500,
      22,
    ],
    // Blank row -> silently ignored
    ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    // TOTAL / AVG summary row -> must be silently ignored (not counted in skippedCount)
    [
      'TOTAL / AVG',
      '',
      '',
      'کۆی گشتی',
      '',
      'TOTAL ITEMS',
      '',
      2750,
      4000,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      1250,
      '',
    ],
    // Invalid row (ourPrice = 0) -> counted as skipped with reason
    [
      'p-bad-price',
      'produce',
      'vegetables',
      'پیاز',
      'بصل',
      'Onion',
      '1 kg',
      0,
      1000,
      true,
      false,
      false,
      false,
      true,
      '',
      '',
      0,
      0,
    ],
  ]);
  XLSX.utils.book_append_sheet(wb, wsImport, 'Products_Import');

  const bytes = new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
  const preview = parseExcelOrCsvProducts(
    bytes,
    'erbil-100.xlsx',
    SAMPLE_CATEGORIES,
    EXISTING_PRODUCTS
  );

  assert.equal(preview.sheetName, 'Products_Import');
  assert.equal(preview.updateCount, 1);
  assert.equal(preview.newCount, 1);
  assert.equal(preview.skippedCount, 1); // ONLY bad price row; TOTAL / AVG and blank row silently ignored!

  const updateRow = preview.rows.find((r) => r.status === 'update');
  assert.ok(updateRow?.product);
  assert.equal(updateRow.product.nameKu, 'تەماتەی هەولێرێ ڕۆژانە و ڵ');
  assert.equal(updateRow.product.nameAr, 'طماطم أربيل طازجة');
  assert.equal(updateRow.product.ourPrice, 1000);
  assert.equal(updateRow.product.showInDeals, true);
  assert.equal(updateRow.product.showInPopular, true);
  assert.equal(updateRow.hadBlankImageUrl, true);

  const newRow = preview.rows.find((r) => r.status === 'new');
  assert.ok(newRow?.product);
  assert.match(newRow.product.id, /^[a-zA-Z0-9_-]{1,80}$/);
  assert.equal(newRow.product.isNew, true);

  // Verify keepExistingPhotos = true preserves existing photo, false clears it
  const keepPayload = buildExcelCommitPayload(preview, true);
  const keptTomato = keepPayload.find((p) => p.product.id === 'p-tomato-1kg');
  assert.equal(keptTomato?.product.imageUrl, 'data:image/webp;base64,EXISTING_PHOTO_DATA');

  const overwritePayload = buildExcelCommitPayload(preview, false);
  const overwrittenTomato = overwritePayload.find((p) => p.product.id === 'p-tomato-1kg');
  assert.equal(overwrittenTomato?.product.imageUrl, '');
});

test('Smart category matching never fails with Unknown categoryId and auto-creates missing categories from Categories_Reference, defaults, or custom slugs', () => {
  const wb = XLSX.utils.book_new();

  const wsImport = XLSX.utils.aoa_to_sheet([
    ['id', 'categoryId', 'nameKu', 'nameAr', 'nameEn', 'size', 'ourPrice', 'marketPrice', 'imageUrl'],
    // 1) Exact case-insensitive ID match -> 'produce'
    ['p1', 'PRODUCE', 'سێو', 'تفاح', 'Apple', '1 kg', 1500, 2000, ''],
    // 2) Slug/alias match -> 'fruits-vegetables' matches existing 'produce'
    ['p2', 'fruits-vegetables', 'مۆز', 'موز', 'Banana', '1 kg', 2000, 2500, ''],
    // 3) Trilingual name match -> Kurdish name matches existing 'dairy'
    ['p3', 'شیرەمەنی و هێلکە', 'ماست', 'لبن', 'Yogurt', '1 kg', 1750, 2250, ''],
    // 4) Missing standard category via slug alias -> auto-creates 'personal_care' from DEFAULT_15_CATEGORIES
    ['p4', 'personal-care', 'شامپۆ', 'شامبو', 'Shampoo', '400 ml', 3500, 4500, ''],
    // 5) Missing category present in Categories_Reference sheet -> auto-creates with trilingual labels
    ['p5', 'pet-supplies', 'خواردنی پشیلە', 'طعام قطط', 'Cat Food', '1 kg', 4000, 5000, ''],
    // 6) Completely custom unknown category string -> auto-creates clean custom category instead of rejecting!
    ['p6', 'Organic Honey Bar', 'هەنگوینی کێوی', 'عسل جبلي', 'Wild Honey', '500 g', 12000, 15000, ''],
  ]);
  XLSX.utils.book_append_sheet(wb, wsImport, 'Products_Import');

  const wsRef = XLSX.utils.aoa_to_sheet([
    ['categoryId', 'nameKu', 'nameAr', 'nameEn', 'sortOrder', 'isActive'],
    ['pet-supplies', 'پێداویستی ئاژەڵ', 'مستلزمات الحيوانات', 'Pet Supplies', 16, true],
  ]);
  XLSX.utils.book_append_sheet(wb, wsRef, 'Categories_Reference');

  const bytes = new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
  const preview = parseExcelOrCsvProducts(bytes, 'smart-cats.xlsx', SAMPLE_CATEGORIES, []);

  assert.equal(preview.skippedCount, 0);
  assert.equal(preview.newCount, 6);

  const byId = new Map(preview.rows.map((r) => [r.rawId, r.product!]));
  assert.equal(byId.get('p1')?.categoryId, 'produce');
  assert.equal(byId.get('p2')?.categoryId, 'produce');
  assert.equal(byId.get('p3')?.categoryId, 'dairy');
  assert.equal(byId.get('p4')?.categoryId, 'personal_care');
  assert.equal(byId.get('p5')?.categoryId, 'pet-supplies');
  assert.equal(byId.get('p6')?.categoryId, 'organic-honey-bar');

  // Verify missing categories queued for auto-creation (strictly deduped & Firestore-valid)
  assert.equal(preview.categoriesToAutoCreate.length, 3);
  const autoIds = preview.categoriesToAutoCreate.map((c) => c.id);
  assert.deepEqual(autoIds, ['personal_care', 'pet-supplies', 'organic-honey-bar']);

  const petCat = preview.categoriesToAutoCreate.find((c) => c.id === 'pet-supplies');
  assert.equal(petCat?.nameKu, 'پێداویستی ئاژەڵ');
  assert.equal(petCat?.nameEn, 'Pet Supplies');
});

test('Google Drive photo share links are auto-converted to direct lh3.googleusercontent.com URLs', () => {
  const viewLink = convertGoogleDriveImageUrl(
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing'
  );
  assert.equal(viewLink.wasConverted, true);
  assert.equal(
    viewLink.url,
    'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz=w500'
  );

  const openLink = convertGoogleDriveImageUrl(
    'https://drive.google.com/open?id=2ZyXwVuTsRqPoNmLkJiHgFeDcBa'
  );
  assert.equal(openLink.wasConverted, true);
  assert.equal(
    openLink.url,
    'https://lh3.googleusercontent.com/d/2ZyXwVuTsRqPoNmLkJiHgFeDcBa=w500'
  );

  const ucLink = convertGoogleDriveImageUrl(
    'https://drive.google.com/uc?export=view&id=3QwErTyUiOpAsDfGhJkLzXcVbNm'
  );
  assert.equal(ucLink.wasConverted, true);
  assert.equal(
    ucLink.url,
    'https://lh3.googleusercontent.com/d/3QwErTyUiOpAsDfGhJkLzXcVbNm=w500'
  );

  const normalHttps = convertGoogleDriveImageUrl('https://cdn.example.com/milk.webp');
  assert.equal(normalHttps.wasConverted, false);
  assert.equal(normalHttps.url, 'https://cdn.example.com/milk.webp');

  // End-to-end inside Excel sheet parsing
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['id', 'categoryId', 'nameKu', 'nameEn', 'ourPrice', 'imageUrl'],
    [
      'p-drive-1',
      'dairy',
      'شیر',
      'Milk',
      1500,
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=drive_link',
    ],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Products_Import');
  const bytes = new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
  const preview = parseExcelOrCsvProducts(bytes, 'drive.xlsx', SAMPLE_CATEGORIES, []);
  assert.equal(preview.convertedDriveLinksCount, 1);
  assert.equal(
    preview.rows[0]?.product?.imageUrl,
    'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz=w500'
  );
});

test('Product media fallback resolves parent category photo (never hardcoded tomato) and detects missing photos', () => {
  const dairyItem: Pick<Product, 'categoryId' | 'imageUrl'> = {
    categoryId: 'dairy',
    imageUrl: '',
  };
  const cleaningItem: Pick<Product, 'categoryId' | 'imageUrl'> = {
    categoryId: 'cleaning',
    imageUrl: '   ',
  };
  const withPhoto: Pick<Product, 'categoryId' | 'imageUrl'> = {
    categoryId: 'dairy',
    imageUrl: 'https://lh3.googleusercontent.com/d/1234567890abc=w500',
  };

  assert.equal(isProductMissingPhoto(dairyItem), true);
  assert.equal(isProductMissingPhoto(cleaningItem), true);
  assert.equal(isProductMissingPhoto(withPhoto), false);

  const dairyFallback = resolveProductFallbackPhotoUrl(dairyItem, SAMPLE_CATEGORIES);
  const cleaningFallback = resolveProductFallbackPhotoUrl(cleaningItem, SAMPLE_CATEGORIES);
  assert.notEqual(dairyFallback, cleaningFallback);
  assert.equal(dairyFallback.includes('tomato'), false);
  assert.equal(cleaningFallback.includes('tomato'), false);

  const resolvedCleaningParent = resolveProductParentCategory('cleaning-detergents');
  assert.equal(resolvedCleaningParent.id, 'cleaning');
});

test('template workbook builds valid re-importable Products_Import & Categories_Reference sheets', () => {
  const bytes = buildProductsExcelTemplateWorkbook(SAMPLE_CATEGORIES);
  const preview = parseExcelOrCsvProducts(
    bytes,
    'template.xlsx',
    SAMPLE_CATEGORIES,
    []
  );
  assert.equal(preview.sheetName, 'Products_Import');
  assert.equal(preview.newCount, 2);
  assert.equal(preview.skippedCount, 0);
});

test('weekly backup workbook creates 3 sheets, filters orders to 7 days, and sanitizes formulas', () => {
  const now = Date.UTC(2026, 11, 1, 12, 0, 0);
  const recentOrder: OrderRecord = {
    id: 'ord-1',
    orderNumber: 'SM-1001',
    userId: 'u1',
    customerName: '=CMD|calc',
    phoneDisplay: '0750 123 4567',
    phoneNormalized: '9647501234567',
    addressText: 'Empire World, Erbil',
    buildingNotes: '',
    gps: null,
    googleMapsUrl: '',
    items: [],
    subtotal: 20000,
    totalSavings: 3500,
    deliveryFee: 2000,
    grandTotal: 22000,
    status: 'Delivered',
    createdAtMs: now - 2 * 24 * 60 * 60 * 1000,
    updatedAtMs: now - 2 * 24 * 60 * 60 * 1000,
  };
  const oldOrder: OrderRecord = {
    ...recentOrder,
    id: 'ord-old',
    orderNumber: 'SM-0900',
    createdAtMs: now - 12 * 24 * 60 * 60 * 1000,
    updatedAtMs: now - 12 * 24 * 60 * 60 * 1000,
  };

  const backup = buildWeeklyBackupWorkbook(
    EXISTING_PRODUCTS,
    [recentOrder, oldOrder],
    SAMPLE_CATEGORIES,
    now
  );

  assert.equal(backup.filename, 'SnapMarket_Backup_2026-12-01.xlsx');
  assert.equal(backup.weeklyOrdersCount, 1);

  const wb = XLSX.read(backup.bytes, { type: 'array' });
  assert.deepEqual(wb.SheetNames, [
    'Products_Import',
    'Weekly_Orders_Summary',
    'Categories_Reference',
  ]);

  const orderRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    wb.Sheets['Weekly_Orders_Summary']
  );
  assert.equal(orderRows.length, 1);
  assert.equal(orderRows[0]['Customer Name'], "'=CMD|calc");
  assert.equal(orderRows[0]['Grand Total'], 22000);

  // Confirm backup's Products_Import sheet is 100% re-importable
  const reimport = parseExcelOrCsvProducts(
    backup.bytes,
    backup.filename,
    SAMPLE_CATEGORIES,
    EXISTING_PRODUCTS
  );
  assert.equal(reimport.updateCount, 1);
  assert.equal(reimport.skippedCount, 0);
});

test('weekly backup reminder status and quick add savings helpers behave accurately', () => {
  const now = Date.UTC(2026, 11, 10, 12, 0, 0);
  assert.equal(evaluateWeeklyBackupStatus(null, now).isDue, true);
  assert.equal(evaluateWeeklyBackupStatus(null, now).neverBackedUp, true);

  const threeDaysAgo = now - 3 * 24 * 60 * 60 * 1000;
  const fresh = evaluateWeeklyBackupStatus(threeDaysAgo, now);
  assert.equal(fresh.isDue, false);
  assert.equal(fresh.daysSince, 3);

  const eightDaysAgo = now - 8 * 24 * 60 * 60 * 1000;
  const overdue = evaluateWeeklyBackupStatus(eightDaysAgo, now);
  assert.equal(overdue.isDue, true);
  assert.equal(overdue.daysSince, 8);

  const goodSavings = computeQuickAddSavings(1500, 2000);
  assert.equal(goodSavings.savingsIqd, 500);
  assert.equal(goodSavings.discountPct, 25);
  assert.equal(goodSavings.isOverOrEqualMarket, false);

  const badPrice = computeQuickAddSavings(2000, 2000);
  assert.equal(badPrice.savingsIqd, 0);
  assert.equal(badPrice.isOverOrEqualMarket, true);

  assert.equal(sanitizeSpreadsheetCell('+1234'), "'+1234");
  assert.equal(sanitizeSpreadsheetCell('Normal Name'), 'Normal Name');
});

test('Excel import & backup preserve departmentId for Food & Restaurants and Clothes items and categories', () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['id', 'departmentId', 'categoryId', 'nameKu', 'nameAr', 'nameEn', 'size', 'ourPrice', 'marketPrice'],
    ['meal-1', 'food-restaurants', 'grills', 'کەباب', 'كباب', 'Erbil Kebab', '1 meal', 8000, 10000],
    ['shirt-1', 'clothes', 'mens-wear', 'تیشێرت', 'تيشيرت', 'Cotton T-Shirt', 'Size L', 15000, 20000],
    ['dish-2', 'Restaurants', '', 'شاورما', 'شاورما', 'Chicken Shawarma', '1 wrap', 4500, 6000],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Products_Import');

  const bytes = new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
  const preview = parseExcelOrCsvProducts(bytes, 'multi-dept.xlsx', SAMPLE_CATEGORIES, []);

  assert.equal(preview.skippedCount, 0);
  assert.equal(preview.newCount, 3);

  const byId = new Map(preview.rows.map((r) => [r.rawId, r.product!]));
  assert.equal(byId.get('meal-1')?.departmentId, 'food-restaurants');
  assert.equal(byId.get('meal-1')?.categoryId, 'grills');
  assert.equal(byId.get('shirt-1')?.departmentId, 'clothes');
  assert.equal(byId.get('shirt-1')?.categoryId, 'mens-wear');
  assert.equal(byId.get('dish-2')?.departmentId, 'food-restaurants');
  assert.equal(byId.get('dish-2')?.categoryId, 'food-restaurants-general');

  const grillsCat = preview.categoriesToAutoCreate.find((c) => c.id === 'grills');
  const mensCat = preview.categoriesToAutoCreate.find((c) => c.id === 'mens-wear');
  assert.equal(grillsCat?.departmentId, 'food-restaurants');
  assert.equal(mensCat?.departmentId, 'clothes');

  // Round-trip through weekly backup export
  const backup = buildWeeklyBackupWorkbook(
    [byId.get('meal-1')!, byId.get('shirt-1')!],
    [],
    [...SAMPLE_CATEGORIES, ...preview.categoriesToAutoCreate]
  );
  const reimported = parseExcelOrCsvProducts(
    backup.bytes,
    backup.filename,
    [...SAMPLE_CATEGORIES, ...preview.categoriesToAutoCreate],
    []
  );
  const reById = new Map(reimported.rows.map((r) => [r.rawId, r.product!]));
  assert.equal(reById.get('meal-1')?.departmentId, 'food-restaurants');
  assert.equal(reById.get('shirt-1')?.departmentId, 'clothes');
});

