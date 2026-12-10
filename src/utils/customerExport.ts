import * as XLSX from 'xlsx';
import type { OrderRecord, UserProfile } from '../types/grocery';

export {
  ERBIL_DEFAULT_COORDS,
  formatIraqiPhoneForOtp,
  resolveInstallVideoSource,
  type InstallVideoSource,
} from './onboardingLogic';

export interface CustomerDisplayStats {
  totalOrders: number;
  totalBoughtIqd: number;
  totalSavingsIqd: number;
  walletBalanceIqd: number;
  fakeCancelled: number;
  orders: OrderRecord[];
}

/**
 * Combines persisted customer counters on `users/{uid}` with live delivered/active orders
 * so both freshly synced totals and historical pre-sync orders are reflected accurately.
 */
export function computeCustomerDisplayStats(
  user: UserProfile,
  allOrders: OrderRecord[]
): CustomerDisplayStats {
  const matchingOrders = allOrders.filter(
    (o) =>
      (user.uid && o.userId === user.uid) ||
      (user.phoneNormalized && o.phoneNormalized === user.phoneNormalized)
  );

  let deliveredCount = 0;
  let deliveredSpent = 0;
  let deliveredSavings = 0;
  let fakeCancelled = 0;

  for (const order of matchingOrders) {
    if (order.status === 'Fake' || order.status === 'Cancelled') {
      fakeCancelled += 1;
    } else if (order.status === 'Delivered') {
      deliveredCount += 1;
      deliveredSpent += Math.max(0, Math.round(order.grandTotal || order.subtotal || 0));
      deliveredSavings += Math.max(0, Math.round(order.totalSavings || 0));
    }
  }

  const storedOrders = Math.max(0, Math.round(Number(user.totalOrders || 0)));
  const storedSpent = Math.max(0, Math.round(Number(user.totalSpentIqd || 0)));
  const storedSavings = Math.max(0, Math.round(Number(user.totalSavingsIqd || 0)));

  return {
    totalOrders: Math.max(storedOrders, deliveredCount),
    totalBoughtIqd: Math.max(storedSpent, deliveredSpent),
    totalSavingsIqd: Math.max(storedSavings, deliveredSavings),
    walletBalanceIqd: Math.max(0, Math.round(Number(user.walletBalance || 0))),
    fakeCancelled,
    orders: matchingOrders,
  };
}

export function getCustomersExportFilename(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `SnapMarket_Customers_${y}-${m}-${d}.xlsx`;
}

export function formatJoinedDateIso(createdAt: UserProfile['createdAt']): string {
  if (!createdAt) return '';
  const date = typeof createdAt === 'number' ? new Date(createdAt) : new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export const CUSTOMER_EXCEL_HEADERS = [
  'Customer Name',
  'Phone Number',
  'WhatsApp Number',
  'Total Orders',
  'Total Bought (IQD)',
  'Total Savings (IQD)',
  'Cash Bank Balance (IQD)',
  'Neighborhood Description',
  'Latitude',
  'Longitude',
  'Joined Date',
] as const;

export interface CustomerExcelRow {
  'Customer Name': string;
  'Phone Number': string;
  'WhatsApp Number': string;
  'Total Orders': number;
  'Total Bought (IQD)': number;
  'Total Savings (IQD)': number;
  'Cash Bank Balance (IQD)': number;
  'Neighborhood Description': string;
  Latitude: number | '';
  Longitude: number | '';
  'Joined Date': string;
}

export function buildCustomerExcelRows(
  users: UserProfile[],
  orders: OrderRecord[]
): CustomerExcelRow[] {
  return users.map((u) => {
    const stats = computeCustomerDisplayStats(u, orders);
    const coords = u.location ?? u.gps ?? null;
    const displayName = (u.fullName || u.name || '').trim();
    const phone = (u.phoneDisplay || u.phone || u.phoneNormalized || '').trim();
    const whatsapp = (u.whatsappNumber || phone).trim();
    const neighborhood = (u.neighborhoodNote || u.addressText || '').trim();

    return {
      'Customer Name': displayName,
      'Phone Number': phone,
      'WhatsApp Number': whatsapp,
      'Total Orders': stats.totalOrders,
      'Total Bought (IQD)': stats.totalBoughtIqd,
      'Total Savings (IQD)': stats.totalSavingsIqd,
      'Cash Bank Balance (IQD)': stats.walletBalanceIqd,
      'Neighborhood Description': neighborhood,
      Latitude: coords ? Number(coords.lat.toFixed(6)) : '',
      Longitude: coords ? Number(coords.lng.toFixed(6)) : '',
      'Joined Date': formatJoinedDateIso(u.createdAt),
    };
  });
}

/**
 * Generates a formatted `.xlsx` workbook buffer for the Admin Customers export.
 */
export function buildCustomersExcelWorkbook(
  users: UserProfile[],
  orders: OrderRecord[],
  now: Date = new Date()
): { filename: string; bytes: Uint8Array; rowCount: number } {
  const rows = buildCustomerExcelRows(users, orders);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows, {
    header: [...CUSTOMER_EXCEL_HEADERS],
  });

  ws['!cols'] = [
    { wch: 24 }, // Customer Name
    { wch: 18 }, // Phone Number
    { wch: 18 }, // WhatsApp Number
    { wch: 14 }, // Total Orders
    { wch: 20 }, // Total Bought (IQD)
    { wch: 20 }, // Total Savings (IQD)
    { wch: 22 }, // Cash Bank Balance (IQD)
    { wch: 34 }, // Neighborhood Description
    { wch: 13 }, // Latitude
    { wch: 13 }, // Longitude
    { wch: 14 }, // Joined Date
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Customers');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return {
    filename: getCustomersExportFilename(now),
    bytes: new Uint8Array(out),
    rowCount: rows.length,
  };
}
