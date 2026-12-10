import { APP_CONFIG } from '../config/appConfig';
import type { Language, OrderRecord } from '../types/grocery';
import { formatIqdNumber, normalizeDigits } from './supermarketLogic';

export interface WhatsAppReceiptPayload {
  orderNumber: string;
  customerPhoneNormalized: string;
  language: Language;
  text: string;
  whatsappUrl: string;
}

/**
 * Builds a clean transactional WhatsApp receipt payload (ready for wa.me or Meta Cloud API)
 * including itemized summary, verified savings, Cash Bank earned/applied, delivery slot, and exact COD cash due.
 */
export function buildTransactionalWhatsAppReceipt(
  order: OrderRecord,
  lang: Language = order.customerLanguage ?? APP_CONFIG.defaultLang
): WhatsAppReceiptPayload {
  const brand = APP_CONFIG.brandName;
  const cleanCustomerPhone = normalizeDigits(order.phoneNormalized || order.phoneDisplay).replace(
    /[^\d]/g,
    ''
  );
  const codAmount =
    typeof order.codTotal === 'number'
      ? order.codTotal
      : Math.max(0, order.grandTotal - (order.walletUsed ?? 0));

  const itemSummary = order.items
    .slice(0, 12)
    .map((item) => {
      const name =
        lang === 'ku' ? item.nameKu : lang === 'ar' ? item.nameAr : item.nameEn;
      return `• ${item.quantity}× ${name} (${item.size}) — ${formatIqdNumber(item.lineTotal)} IQD`;
    })
    .join('\n');

  let text = '';
  if (lang === 'ku') {
    const lines = [
      `✅ پسوڵەی داواکاری ${brand} — #${order.orderNumber}`,
      `سڵاو ${order.customerName}، داواکارییەکەت تۆمارکرا.`,
      order.deliverySlot ? `🕒 کاتی گەیاندن: ${order.deliverySlot}` : '',
      order.landmarkNote ? `📍 نیشانەی نزیک: ${order.landmarkNote}` : '',
      '',
      itemSummary,
      '',
      `کۆی کاڵاکان: ${formatIqdNumber(order.subtotal)} د.ع`,
      order.deliveryFee === 0
        ? 'گەیاندن: بەخۆڕایی 🎉'
        : `کرێی گەیاندن: ${formatIqdNumber(order.deliveryFee)} د.ع`,
      order.walletUsed && order.walletUsed > 0
        ? `بەکارهێنانی کاش بانک: -${formatIqdNumber(order.walletUsed)} د.ع`
        : '',
      `💵 بڕی پارەی کاش بۆ شۆفێر: ${formatIqdNumber(codAmount)} د.ع`,
      order.totalSavings > 0
        ? `💚 پاشەکەوتی دڵنیاکراو: ${formatIqdNumber(order.totalSavings)} د.ع`
        : '',
      order.cashbackEarned && order.cashbackEarned > 0
        ? `🏦 کاش بانکی چاوەڕوانکراو دوای گەیاندن: +${formatIqdNumber(order.cashbackEarned)} د.ع`
        : '',
    ];
    text = lines.filter(Boolean).join('\n');
  } else if (lang === 'ar') {
    const lines = [
      `✅ إيصال طلب ${brand} — #${order.orderNumber}`,
      `مرحباً ${order.customerName}، تم استلام طلبك بنجاح.`,
      order.deliverySlot ? `🕒 وقت التوصيل: ${order.deliverySlot}` : '',
      order.landmarkNote ? `📍 أقرب نقطة دالة: ${order.landmarkNote}` : '',
      '',
      itemSummary,
      '',
      `المجموع الفرعي: ${formatIqdNumber(order.subtotal)} د.ع`,
      order.deliveryFee === 0
        ? 'التوصيل: مجاني 🎉'
        : `أجرة التوصيل: ${formatIqdNumber(order.deliveryFee)} د.ع`,
      order.walletUsed && order.walletUsed > 0
        ? `رصيد كاش بانك المستخدم: -${formatIqdNumber(order.walletUsed)} د.ع`
        : '',
      `💵 المبلغ النقدي للسائق (COD): ${formatIqdNumber(codAmount)} د.ع`,
      order.totalSavings > 0
        ? `💚 توفيرك الموثق: ${formatIqdNumber(order.totalSavings)} د.ع`
        : '',
      order.cashbackEarned && order.cashbackEarned > 0
        ? `🏦 كاش بانك يُضاف بعد التوصيل: +${formatIqdNumber(order.cashbackEarned)} د.ع`
        : '',
    ];
    text = lines.filter(Boolean).join('\n');
  } else {
    const lines = [
      `✅ ${brand} Order Receipt — #${order.orderNumber}`,
      `Hi ${order.customerName}, your order is confirmed.`,
      order.deliverySlot ? `🕒 Delivery Slot: ${order.deliverySlot}` : '',
      order.landmarkNote ? `📍 Landmark: ${order.landmarkNote}` : '',
      '',
      itemSummary,
      '',
      `Subtotal: ${formatIqdNumber(order.subtotal)} IQD`,
      order.deliveryFee === 0
        ? 'Delivery: FREE 🎉'
        : `Delivery Fee: ${formatIqdNumber(order.deliveryFee)} IQD`,
      order.walletUsed && order.walletUsed > 0
        ? `Cash Bank Applied: -${formatIqdNumber(order.walletUsed)} IQD`
        : '',
      `💵 Cash to Pay Driver (COD): ${formatIqdNumber(codAmount)} IQD`,
      order.totalSavings > 0
        ? `💚 Verified Savings: ${formatIqdNumber(order.totalSavings)} IQD`
        : '',
      order.cashbackEarned && order.cashbackEarned > 0
        ? `🏦 Pending Cash Bank (unlocks on delivery): +${formatIqdNumber(order.cashbackEarned)} IQD`
        : '',
    ];
    text = lines.filter(Boolean).join('\n');
  }

  return {
    orderNumber: order.orderNumber,
    customerPhoneNormalized: cleanCustomerPhone,
    language: lang,
    text,
    whatsappUrl: `https://wa.me/${cleanCustomerPhone}?text=${encodeURIComponent(text)}`,
  };
}

export function buildReferralWhatsAppShareUrl(params: {
  referralCode: string;
  rewardIqd: number;
  lang: Language;
  appOrigin?: string;
}): string {
  const origin =
    params.appOrigin ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://supermarket-bxpf.netlify.app');
  const shareLink = `${origin}/?ref=${encodeURIComponent(params.referralCode)}`;
  const amt = formatIqdNumber(params.rewardIqd);
  const brand = APP_CONFIG.brandName;

  const message =
    params.lang === 'ku'
      ? `💚 ${amt} د.ع کاش بانک دیاری وەربگرە لە ${brand}!\nکۆدەکەم بەکاربهێنە (${params.referralCode}) لە یەکەم داواکاریتدا و هەردووکمان ${amt} د.ع وەردەگرین:\n${shareLink}`
      : params.lang === 'ar'
        ? `💚 احصل على ${amt} د.ع رصيد كاش بانك هدية في ${brand}!\nاستخدم كودي (${params.referralCode}) في أول طلب لك وسيحصل كلانا على ${amt} د.ع:\n${shareLink}`
        : `💚 Give ${amt} IQD, Get ${amt} IQD Cash Bank on ${brand}!\nUse my code (${params.referralCode}) on your first delivered order:\n${shareLink}`;

  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppReceiptPayload(params: {
  order: OrderRecord;
  language: Language;
  storeWhatsappPhone?: string;
}): WhatsAppReceiptPayload {
  const base = buildTransactionalWhatsAppReceipt(params.order, params.language);
  const storePhone = params.storeWhatsappPhone
    ? normalizeDigits(params.storeWhatsappPhone).replace(/[^\d]/g, '')
    : '';
  if (storePhone) {
    return {
      ...base,
      whatsappUrl: `https://wa.me/${storePhone}?text=${encodeURIComponent(base.text)}`,
    };
  }
  return base;
}

export function buildReferralShareUrl(params: {
  language: Language;
  referralCode: string;
  appOrigin?: string;
  bonusIqd?: number;
}): string {
  return buildReferralWhatsAppShareUrl({
    referralCode: params.referralCode,
    rewardIqd: params.bonusIqd ?? 1500,
    lang: params.language,
    appOrigin: params.appOrigin,
  });
}
