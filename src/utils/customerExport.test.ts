import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  CUSTOMER_EXCEL_HEADERS,
  buildCustomersExcelWorkbook,
  computeCustomerDisplayStats,
  formatIraqiPhoneForOtp,
  getCustomersExportFilename,
  resolveInstallVideoSource,
} from './customerExport';
import type { OrderRecord, UserProfile } from '../types/grocery';

test('resolveInstallVideoSource parses YouTube, Shorts, direct MP4, and rejects unsafe schemes', () => {
  assert.deepEqual(resolveInstallVideoSource(''), { kind: 'empty', src: '' });
  assert.deepEqual(resolveInstallVideoSource('javascript:alert(1)'), { kind: 'empty', src: '' });

  const yt = resolveInstallVideoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(yt.kind, 'youtube');
  assert.ok(yt.src.includes('https://www.youtube.com/embed/dQw4w9WgXcQ'));

  const shortYt = resolveInstallVideoSource('https://youtu.be/abcDEF12345');
  assert.equal(shortYt.kind, 'youtube');
  assert.ok(shortYt.src.includes('/embed/abcDEF12345'));

  const mp4 = resolveInstallVideoSource('https://cdn.example.com/install.mp4');
  assert.deepEqual(mp4, { kind: 'video', src: 'https://cdn.example.com/install.mp4' });

  const localMp4 = resolveInstallVideoSource('/assets/install.mp4');
  assert.deepEqual(localMp4, { kind: 'video', src: '/assets/install.mp4' });
});

test('formatIraqiPhoneForOtp converts Iraqi 07xx numbers to E.164 +9647...', () => {
  const valid = formatIraqiPhoneForOtp('0750 123 4567');
  assert.equal(valid.valid, true);
  assert.equal(valid.e164, '+9647501234567');
  assert.equal(valid.phoneNormalized, '9647501234567');

  const invalid = formatIraqiPhoneForOtp('12345');
  assert.equal(invalid.valid, false);
  assert.equal(invalid.e164, '');
});

test('buildCustomersExcelWorkbook generates valid .xlsx with exact columns and merged stats', () => {
  const users: UserProfile[] = [
    {
      uid: 'u1',
      fullName: 'Karzan Ali',
      phoneDisplay: '0750 111 2233',
      phoneNormalized: '9647501112233',
      whatsappNumber: '0750 999 8877',
      addressText: 'Empire World, Erbil',
      neighborhoodNote: 'Empire World Building C',
      buildingNotes: '',
      gps: { lat: 36.201234, lng: 44.012345 },
      location: { lat: 36.201234, lng: 44.012345 },
      language: 'ku',
      cart: [],
      walletBalance: 4500,
      totalOrders: 3,
      totalSpentIqd: 75000,
      totalSavingsIqd: 12000,
      createdAt: Date.UTC(2026, 11, 5),
    },
    {
      uid: 'u2',
      fullName: 'Sara Omar',
      phoneDisplay: '0770 444 5566',
      phoneNormalized: '9647704445566',
      addressText: 'Dream City',
      buildingNotes: '',
      gps: null,
      language: 'ar',
      cart: [],
      walletBalance: 1500,
      createdAt: Date.UTC(2026, 11, 8),
    },
  ];

  const orders: OrderRecord[] = [
    {
      id: 'ord-1',
      orderNumber: 'SM-1001',
      userId: 'u2',
      customerName: 'Sara Omar',
      phoneDisplay: '0770 444 5566',
      phoneNormalized: '9647704445566',
      addressText: 'Dream City',
      buildingNotes: '',
      gps: null,
      googleMapsUrl: '',
      items: [],
      subtotal: 25000,
      totalSavings: 3500,
      deliveryFee: 0,
      grandTotal: 25000,
      status: 'Delivered',
      createdAtMs: Date.UTC(2026, 11, 9),
      updatedAtMs: Date.UTC(2026, 11, 9),
    },
    {
      id: 'ord-2',
      orderNumber: 'SM-1002',
      userId: 'u2',
      customerName: 'Sara Omar',
      phoneDisplay: '0770 444 5566',
      phoneNormalized: '9647704445566',
      addressText: 'Dream City',
      buildingNotes: '',
      gps: null,
      googleMapsUrl: '',
      items: [],
      subtotal: 12000,
      totalSavings: 1000,
      deliveryFee: 2000,
      grandTotal: 14000,
      status: 'Cancelled',
      createdAtMs: Date.UTC(2026, 11, 9),
      updatedAtMs: Date.UTC(2026, 11, 9),
    },
  ];

  const s2 = computeCustomerDisplayStats(users[1], orders);
  assert.equal(s2.totalOrders, 1);
  assert.equal(s2.totalBoughtIqd, 25000);
  assert.equal(s2.totalSavingsIqd, 3500);
  assert.equal(s2.fakeCancelled, 1);

  const exportDate = new Date(2026, 11, 10);
  assert.equal(getCustomersExportFilename(exportDate), 'SnapMarket_Customers_2026-12-10.xlsx');

  const result = buildCustomersExcelWorkbook(users, orders, exportDate);
  assert.equal(result.filename, 'SnapMarket_Customers_2026-12-10.xlsx');
  assert.equal(result.rowCount, 2);

  const wb = XLSX.read(result.bytes, { type: 'array' });
  assert.deepEqual(wb.SheetNames, ['Customers']);
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Customers, { header: 1 });
  assert.deepEqual(matrix[0], [...CUSTOMER_EXCEL_HEADERS]);

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets.Customers);
  assert.equal(rows[0]['Customer Name'], 'Karzan Ali');
  assert.equal(rows[0]['WhatsApp Number'], '0750 999 8877');
  assert.equal(rows[0]['Total Orders'], 3);
  assert.equal(rows[0]['Total Bought (IQD)'], 75000);
  assert.equal(rows[0]['Total Savings (IQD)'], 12000);
  assert.equal(rows[0]['Cash Bank Balance (IQD)'], 4500);
  assert.equal(rows[0]['Neighborhood Description'], 'Empire World Building C');
  assert.equal(rows[0]['Latitude'], 36.201234);
  assert.equal(rows[0]['Longitude'], 44.012345);
  assert.equal(rows[0]['Joined Date'], '2026-12-05');

  assert.equal(rows[1]['Customer Name'], 'Sara Omar');
  assert.equal(rows[1]['WhatsApp Number'], '0770 444 5566');
  assert.equal(rows[1]['Total Orders'], 1);
  assert.equal(rows[1]['Total Bought (IQD)'], 25000);
  assert.equal(rows[1]['Total Savings (IQD)'], 3500);
});
