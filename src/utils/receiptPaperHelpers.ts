import { APP_CONFIG } from '../config/appConfig';
import type { Language, OrderRecord, ResolvedCartLine } from '../types/grocery';
import { formatIqdNumber, normalizeDigits } from './supermarketLogic';

/**
 * Computes deterministic draft receipt reference for live cart review
 * before Firestore assigns the final order number.
 */
export function buildDraftReceiptRef(itemCount: number, totalIqd: number): string {
  const safeCount = Math.max(0, Math.floor(itemCount));
  const safeTotal = Math.max(0, Math.round(totalIqd));
  const checksum = ((safeCount * 37 + Math.floor(safeTotal / 250) * 17) % 9000) + 1000;
  return `ERB-${checksum}`;
}

/**
 * Formats a concise tabular timestamp for the thermal paper receipt header.
 */
export function formatReceiptTimestamp(date: Date | number | string | null | undefined): string {
  const parsed =
    date instanceof Date
      ? date
      : typeof date === 'number' || typeof date === 'string'
        ? new Date(date)
        : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = safeDate.getFullYear();
  const mm = pad(safeDate.getMonth() + 1);
  const dd = pad(safeDate.getDate());
  const hh = pad(safeDate.getHours());
  const min = pad(safeDate.getMinutes());
  return `${yyyy}-${mm}-${dd} · ${hh}:${min}`;
}

/**
 * Sums verified Bazaar comparison savings (marketPrice - ourPrice) across cart lines.
 */
export function computeReceiptBazaarSavings(
  lines: ReadonlyArray<Pick<ResolvedCartLine, 'product' | 'quantity'>>
): number {
  let total = 0;
  for (const line of lines) {
    const qty = Math.max(0, line.quantity || 0);
    const market = Number(line.product.marketPrice ?? 0);
    const ours = Number(line.product.ourPrice ?? 0);
    if (market > ours && qty > 0) {
      total += (market - ours) * qty;
    }
  }
  return Math.max(0, Math.round(total));
}

export interface ReceiptLineSummaryItem {
  id: string;
  name: string;
  quantity: number;
  lineTotal: number;
}

/**
 * Builds a clean WhatsApp share / support URL for either an unsubmitted cart receipt
 * or an approved order receipt, preserving store WhatsApp phone routing.
 */
export function buildDraftCartWhatsAppUrl(params: {
  receiptRef: string;
  items: ReadonlyArray<ReceiptLineSummaryItem>;
  subtotalIqd: number;
  deliveryFeeIqd: number;
  savingsIqd: number;
  totalDueIqd: number;
  language: Language;
  storeWhatsappPhone?: string;
  customerNeighborhood?: string;
}): string {
  const brand = APP_CONFIG.brandName;
  const cleanPhone = params.storeWhatsappPhone
    ? normalizeDigits(params.storeWhatsappPhone).replace(/[^\d]/g, '')
    : '';

  const itemLines = params.items
    .slice(0, 12)
    .map((item) => `• ${item.quantity}x ${item.name} — ${formatIqdNumber(item.lineTotal)} IQD`)
    .join('\n');

  const lines =
    params.language === 'ku'
      ? [
          `${brand} هەولێر • پسوڵە #${params.receiptRef}`,
          params.customerNeighborhood ? `ناونیشان: ${params.customerNeighborhood}` : '',
          '',
          itemLines,
          '',
          `کۆی گشتی کاڵاکان: ${formatIqdNumber(params.subtotalIqd)} د.ع`,
          params.deliveryFeeIqd === 0
            ? 'گەیاندن: خۆڕایی'
            : `کرێی گەیاندن: ${formatIqdNumber(params.deliveryFeeIqd)} د.ع`,
          params.savingsIqd > 0
            ? `پاشەکەوتی بازاڕ و ئەندامێتی: ${formatIqdNumber(params.savingsIqd)} د.ع`
            : '',
          `کۆی گشتی (کاش لە کاتی وەرگرتن): ${formatIqdNumber(params.totalDueIqd)} د.ع`,
        ]
      : params.language === 'ar'
        ? [
            `${brand} أربيل • إيصال #${params.receiptRef}`,
            params.customerNeighborhood ? `العنوان: ${params.customerNeighborhood}` : '',
            '',
            itemLines,
            '',
            `مجموع المنتجات: ${formatIqdNumber(params.subtotalIqd)} د.ع`,
            params.deliveryFeeIqd === 0
              ? 'التوصيل: مجاني'
              : `أجرة التوصيل: ${formatIqdNumber(params.deliveryFeeIqd)} د.ع`,
            params.savingsIqd > 0
              ? `توفيرك مقارنة بالسوق: ${formatIqdNumber(params.savingsIqd)} د.ع`
              : '',
            `الإجمالي (الدفع نقداً عند الاستلام): ${formatIqdNumber(params.totalDueIqd)} د.ع`,
          ]
        : [
            `${brand} Erbil • Receipt #${params.receiptRef}`,
            params.customerNeighborhood ? `Address: ${params.customerNeighborhood}` : '',
            '',
            itemLines,
            '',
            `Subtotal: ${formatIqdNumber(params.subtotalIqd)} IQD`,
            params.deliveryFeeIqd === 0
              ? 'Delivery: FREE'
              : `Delivery Fee: ${formatIqdNumber(params.deliveryFeeIqd)} IQD`,
            params.savingsIqd > 0
              ? `Bazaar & Member Savings: ${formatIqdNumber(params.savingsIqd)} IQD`
              : '',
            `TOTAL (Cash on Delivery): ${formatIqdNumber(params.totalDueIqd)} IQD`,
          ];

  const text = lines.filter(Boolean).join('\n');
  const base = cleanPhone ? `https://wa.me/${cleanPhone}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

/**
 * Maps OrderItem[] from a confirmed OrderRecord into uniform receipt display rows.
 */
export function mapConfirmedOrderItems(
  items: ReadonlyArray<OrderRecord['items'][number]>,
  language: Language
): Array<{
  id: string;
  name: string;
  quantity: number;
  size: string;
  lineTotal: number;
  optionSummary?: string;
}> {
  return items.map((item, idx) => ({
    id: `${item.productId}-${idx}`,
    name:
      language === 'ku'
        ? item.nameKu || item.nameEn
        : language === 'ar'
          ? item.nameAr || item.nameEn
          : item.nameEn || item.nameKu,
    quantity: item.quantity,
    size: item.size,
    lineTotal: item.lineTotal,
    optionSummary: item.selectedOptionLabel,
  }));
}
