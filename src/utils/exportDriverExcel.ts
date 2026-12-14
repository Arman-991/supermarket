import * as XLSX from 'xlsx';
import type { DriverRateConfig, OrderRecord } from '../types/grocery';
import {
  DEFAULT_DRIVER_RATE_CONFIG,
  computeDriverScorecard,
  filterCompletedTripsByRange,
  formatDisplayOrderCode,
  resolveCompletedOrderTelemetry,
  type DriverReportRange,
  type ExcelTimingStatus,
} from './driverMetrics';

export const DRIVER_EXCEL_TRIP_HEADERS = [
  'Order Code',
  'Date',
  'Driver Name',
  'Customer Zone / Address',
  'Start Time (Pickup)',
  'End Time (Delivered)',
  'Trip Duration (mins)',
  'Target Time (mins)',
  'Less Time / Early Arrival (mins)',
  'Time Delay (mins)',
  'Timing Status',
  'Distance Start-to-End (km)',
  'Fee Per Order (IQD)',
  'Order Total / COD (IQD)',
] as const;

export interface DriverExcelTripRow {
  'Order Code': string;
  Date: string;
  'Driver Name': string;
  'Customer Zone / Address': string;
  'Start Time (Pickup)': string;
  'End Time (Delivered)': string;
  'Trip Duration (mins)': number;
  'Target Time (mins)': number;
  'Less Time / Early Arrival (mins)': number;
  'Time Delay (mins)': number;
  'Timing Status': ExcelTimingStatus;
  'Distance Start-to-End (km)': number;
  'Fee Per Order (IQD)': number;
  'Order Total / COD (IQD)': number;
}

export interface DriverExcelSummaryRow {
  Metric: string;
  Value: number | string;
}

export function getDriverReportFilename(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `Suppermart_Driver_Report_${y}-${m}-${d}.xlsx`;
}

function formatDateYmd(epochMs: number): string {
  const d = new Date(epochMs);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatTimeHms(epochMs: number): string {
  const d = new Date(epochMs);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Builds structured rows for Sheet 1 (`Completed Trips`) and the on-screen preview table.
 */
export function buildDriverExcelTripRows(
  orders: OrderRecord[],
  rates: DriverRateConfig = DEFAULT_DRIVER_RATE_CONFIG,
  range: DriverReportRange = 'all',
  nowMs: number = Date.now()
): DriverExcelTripRow[] {
  const completed = filterCompletedTripsByRange(orders, range, nowMs);

  return completed.map((order) => {
    const telemetry = resolveCompletedOrderTelemetry(order, rates);
    const pickupMs =
      typeof order.pickedUpAtMs === 'number' && order.pickedUpAtMs > 0
        ? order.pickedUpAtMs
        : order.createdAtMs;
    const deliveredMs =
      typeof order.deliveredAtMs === 'number' && order.deliveredAtMs > 0
        ? order.deliveredAtMs
        : Math.max(pickupMs + telemetry.actualDurationMinutes * 60_000, order.updatedAtMs);
    const codAmount =
      typeof order.codTotal === 'number'
        ? order.codTotal
        : Math.max(0, Math.round(order.grandTotal - (order.walletUsed ?? 0)));
    const addressSummary = [order.zoneId, order.addressText, order.buildingNotes]
      .filter((part) => typeof part === 'string' && part.trim().length > 0)
      .join(' — ');

    return {
      'Order Code': formatDisplayOrderCode(order),
      Date: formatDateYmd(deliveredMs),
      'Driver Name': (order.driverName || 'Suppermart Driver').trim(),
      'Customer Zone / Address': addressSummary || 'Erbil',
      'Start Time (Pickup)': formatTimeHms(pickupMs),
      'End Time (Delivered)': formatTimeHms(deliveredMs),
      'Trip Duration (mins)': telemetry.actualDurationMinutes,
      'Target Time (mins)': telemetry.targetDurationMinutes,
      'Less Time / Early Arrival (mins)': telemetry.earlyMinutes,
      'Time Delay (mins)': telemetry.delayMinutes,
      'Timing Status': telemetry.excelTimingStatus,
      'Distance Start-to-End (km)': telemetry.distanceKm,
      'Fee Per Order (IQD)': telemetry.feePerOrderIqd,
      'Order Total / COD (IQD)': codAmount,
    };
  });
}

/**
 * Builds aggregated metrics for Sheet 2 (`Driver Summary`).
 */
export function buildDriverExcelSummaryRows(
  orders: OrderRecord[],
  rates: DriverRateConfig = DEFAULT_DRIVER_RATE_CONFIG,
  range: DriverReportRange = 'all',
  nowMs: number = Date.now()
): DriverExcelSummaryRow[] {
  const stats = computeDriverScorecard(orders, rates, range, nowMs);
  return [
    { Metric: 'Total Orders Done', Value: stats.ordersDone },
    { Metric: 'Total Distance (km)', Value: stats.totalDistanceKm },
    { Metric: 'Total Driver Fees (IQD)', Value: stats.earnedFeesIqd },
    { Metric: 'Average Trip Duration (mins)', Value: stats.averageDurationMinutes },
    { Metric: 'Orders Delivered in Less Time (Early Count)', Value: stats.earlyCount },
    { Metric: 'Delayed Orders Count', Value: stats.delayedCount },
  ];
}

/**
 * Generates a 2-worksheet `.xlsx` workbook (`Completed Trips` + `Driver Summary`).
 */
export function buildDriverReportWorkbook(
  orders: OrderRecord[],
  rates: DriverRateConfig = DEFAULT_DRIVER_RATE_CONFIG,
  range: DriverReportRange = 'all',
  now: Date = new Date()
): { filename: string; bytes: Uint8Array; rowCount: number } {
  const nowMs = now.getTime();
  const tripRows = buildDriverExcelTripRows(orders, rates, range, nowMs);
  const summaryRows = buildDriverExcelSummaryRows(orders, rates, range, nowMs);

  const wb = XLSX.utils.book_new();

  const tripsWs = XLSX.utils.json_to_sheet(tripRows, {
    header: [...DRIVER_EXCEL_TRIP_HEADERS],
  });
  tripsWs['!cols'] = [
    { wch: 14 }, // Order Code
    { wch: 13 }, // Date
    { wch: 20 }, // Driver Name
    { wch: 34 }, // Customer Zone / Address
    { wch: 18 }, // Start Time (Pickup)
    { wch: 19 }, // End Time (Delivered)
    { wch: 18 }, // Trip Duration (mins)
    { wch: 17 }, // Target Time (mins)
    { wch: 26 }, // Less Time / Early Arrival (mins)
    { wch: 16 }, // Time Delay (mins)
    { wch: 18 }, // Timing Status
    { wch: 22 }, // Distance Start-to-End (km)
    { wch: 18 }, // Fee Per Order (IQD)
    { wch: 22 }, // Order Total / COD (IQD)
  ];
  XLSX.utils.book_append_sheet(wb, tripsWs, 'Completed Trips');

  const summaryWs = XLSX.utils.json_to_sheet(summaryRows, {
    header: ['Metric', 'Value'],
  });
  summaryWs['!cols'] = [{ wch: 42 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, summaryWs, 'Driver Summary');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return {
    filename: getDriverReportFilename(now),
    bytes: new Uint8Array(out),
    rowCount: tripRows.length,
  };
}

/**
 * Triggers a browser download for `Suppermart_Driver_Report_YYYY-MM-DD.xlsx`.
 */
export function downloadDriverExcelReport(
  orders: OrderRecord[],
  rates: DriverRateConfig = DEFAULT_DRIVER_RATE_CONFIG,
  range: DriverReportRange = 'all',
  now: Date = new Date()
): { filename: string; rowCount: number } {
  const { filename, bytes, rowCount } = buildDriverReportWorkbook(
    orders,
    rates,
    range,
    now
  );
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { filename, rowCount };
}
