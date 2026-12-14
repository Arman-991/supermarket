import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as XLSX from 'xlsx';
import type { OrderRecord } from '../types/grocery';
import { DEFAULT_DRIVER_RATE_CONFIG } from './driverMetrics';
import {
  DRIVER_EXCEL_TRIP_HEADERS,
  buildDriverReportWorkbook,
  getDriverReportFilename,
} from './exportDriverExcel';

const NOW = new Date('2026-12-14T15:30:00Z');
const NOW_MS = NOW.getTime();

const SAMPLE_ORDERS: OrderRecord[] = [
  {
    id: 'trip-1',
    orderNumber: 'SM-1042',
    userId: 'cust-1',
    customerName: 'Dara Karim',
    phoneDisplay: '0750 441 8821',
    phoneNormalized: '9647504418821',
    zoneId: 'Empire World',
    addressText: 'Building B',
    buildingNotes: 'Apt 12',
    gps: { lat: 36.2089, lng: 43.9896 },
    location: { lat: 36.2089, lng: 43.9896 },
    googleMapsUrl: '',
    items: [],
    subtotal: 14000,
    totalSavings: 2000,
    deliveryFee: 2000,
    grandTotal: 16000,
    codTotal: 16000,
    status: 'Delivered',
    driverName: 'Karwan',
    pickedUpAtMs: NOW_MS - 50 * 60_000,
    deliveredAtMs: NOW_MS - 27 * 60_000, // 23 mins (12 mins early)
    actualDurationMinutes: 23,
    targetDurationMinutes: 35,
    timeVarianceMinutes: -12,
    earlyMinutes: 12,
    delayMinutes: 0,
    timingStatus: 'Early / On-Time',
    distanceKm: 4.6,
    feePerOrderIqd: 3250,
    createdAtMs: NOW_MS - 60 * 60_000,
    updatedAtMs: NOW_MS - 27 * 60_000,
  },
  {
    id: 'trip-2',
    orderNumber: 'SM-1043',
    userId: 'cust-2',
    customerName: 'Sara Hawler',
    phoneDisplay: '0750 882 3100',
    phoneNormalized: '9647508823100',
    zoneId: 'Ankawa',
    addressText: 'Near Mar Yousif Church',
    buildingNotes: 'House 18',
    gps: { lat: 36.2281, lng: 43.9974 },
    location: { lat: 36.2281, lng: 43.9974 },
    googleMapsUrl: '',
    items: [],
    subtotal: 9500,
    totalSavings: 1000,
    deliveryFee: 2000,
    grandTotal: 11500,
    codTotal: 11500,
    status: 'Delivered',
    driverName: 'Karwan',
    pickedUpAtMs: NOW_MS - 120 * 60_000,
    deliveredAtMs: NOW_MS - 79 * 60_000, // 41 mins (+6 mins delayed)
    actualDurationMinutes: 41,
    targetDurationMinutes: 35,
    timeVarianceMinutes: 6,
    earlyMinutes: 0,
    delayMinutes: 6,
    timingStatus: 'Delayed',
    distanceKm: 5.4,
    feePerOrderIqd: 2750,
    createdAtMs: NOW_MS - 130 * 60_000,
    updatedAtMs: NOW_MS - 79 * 60_000,
  },
];

describe('exportDriverExcel workbook generation', () => {
  it('generates exact Suppermart_Driver_Report_YYYY-MM-DD.xlsx with Completed Trips (14 cols) & Driver Summary sheets', () => {
    assert.equal(
      getDriverReportFilename(NOW),
      'Suppermart_Driver_Report_2026-12-14.xlsx'
    );

    const { filename, bytes, rowCount } = buildDriverReportWorkbook(
      SAMPLE_ORDERS,
      DEFAULT_DRIVER_RATE_CONFIG,
      'all',
      NOW
    );

    assert.equal(filename, 'Suppermart_Driver_Report_2026-12-14.xlsx');
    assert.equal(rowCount, 2);
    assert.ok(bytes.byteLength > 200);

    const wb = XLSX.read(bytes, { type: 'array' });
    assert.deepEqual(wb.SheetNames, ['Completed Trips', 'Driver Summary']);

    const tripsRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets['Completed Trips']
    );
    assert.equal(tripsRows.length, 2);
    assert.deepEqual(Object.keys(tripsRows[0]), [...DRIVER_EXCEL_TRIP_HEADERS]);
    assert.equal(tripsRows[0]['Order Code'], '#SM-1042');
    assert.equal(tripsRows[0]['Trip Duration (mins)'], 23);
    assert.equal(tripsRows[0]['Less Time / Early Arrival (mins)'], 12);
    assert.equal(tripsRows[0]['Time Delay (mins)'], 0);
    assert.equal(tripsRows[0]['Timing Status'], 'Less Time / Fast');
    assert.equal(tripsRows[0]['Distance Start-to-End (km)'], 4.6);
    assert.equal(tripsRows[0]['Fee Per Order (IQD)'], 3250);

    assert.equal(tripsRows[1]['Order Code'], '#SM-1043');
    assert.equal(tripsRows[1]['Timing Status'], 'Delayed');
    assert.equal(tripsRows[1]['Time Delay (mins)'], 6);

    const summaryRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets['Driver Summary']
    );
    assert.equal(summaryRows.length, 6);
    assert.equal(summaryRows[0].Metric, 'Total Orders Done');
    assert.equal(summaryRows[0].Value, 2);
    assert.equal(summaryRows[1].Value, 10);
    assert.equal(summaryRows[2].Value, 6000);
    assert.equal(summaryRows[3].Value, 32);
    assert.equal(summaryRows[4].Value, 1);
    assert.equal(summaryRows[5].Value, 1);
  });
});
