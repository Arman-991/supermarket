import { APP_CONFIG } from '../config/appConfig';
import type { Language } from '../types/grocery';

export interface SeoMetadataInput {
  language: Language;
  origin?: string;
  refCode?: string | null;
  referrerFirstName?: string | null;
  activeView?: string | null;
}

export interface SeoMetadataResult {
  langAttr: 'ckb' | 'ar' | 'en';
  dirAttr: 'rtl' | 'ltr';
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  ogLocale: string;
  ogImage: string;
  ogUrl: string;
  jsonLd: Record<string, unknown>;
}

const DEFAULT_PUBLIC_ORIGIN = 'https://suppermart.iq';

function sanitizeOrigin(origin?: string): string {
  if (!origin || typeof origin !== 'string') return DEFAULT_PUBLIC_ORIGIN;
  const trimmed = origin.trim().replace(/\/+$/, '');
  return trimmed.startsWith('http://') || trimmed.startsWith('https://')
    ? trimmed
    : DEFAULT_PUBLIC_ORIGIN;
}

export function buildSeoMetadata(input: SeoMetadataInput): SeoMetadataResult {
  const { language, refCode, referrerFirstName, activeView } = input;
  const origin = sanitizeOrigin(input.origin);
  const cleanRef = refCode ? refCode.trim().toUpperCase() : '';
  const inviter = referrerFirstName?.trim() || '';

  const langAttr: 'ckb' | 'ar' | 'en' =
    language === 'ku' ? 'ckb' : language === 'ar' ? 'ar' : 'en';
  const dirAttr: 'rtl' | 'ltr' = language === 'en' ? 'ltr' : 'rtl';

  const baseCopy: Record<
    Language,
    { title: string; description: string; ogLocale: string; refTitle: string; refDesc: string }
  > = {
    ku: {
      title: `${APP_CONFIG.brandName} — سوپەرمارکێت و گەیاندنی خێرا لە هەولێر`,
      description:
        'سەوزە و میوەی تازە، خواردن، جلوبەرگ و پێداویستی ڕۆژانە بە نرخی هەرزانتر و گەیاندنی خێرا بۆ هەموو گەڕەکەکانی هەولێر لەگەڵ پارەدانی کاش لە کاتی گەیاندن.',
      ogLocale: 'ckb_IQ',
      refTitle: inviter
        ? `بانگهێشت لەلایەن ${inviter} · ٣٬٠٠٠ د.ع داشکاندن لە ${APP_CONFIG.brandName}`
        : `کۆدی ${cleanRef} · ٣٬٠٠٠ د.ع داشکاندن لە ${APP_CONFIG.brandName}`,
      refDesc:
        'لە یەکەم داواکاری خۆت لە هەولێر بڕی ٣٬٠٠٠ د.ع داشکاندن وەربگرە لە داواکاری ٢٠٬٠٠٠+ د.ع لەگەڵ گەیاندنی خێرا و پارەدان لە کاتی گەیاندن.',
    },
    ar: {
      title: `${APP_CONFIG.brandName} — توصيل بقالة واحتياجات سريعة في أربيل`,
      description:
        'خضار وفواكه طازجة، مطاعم، أزياء ومستلزمات منزلية بأفضل الأسعار مع توصيل سريع في أربيل وخدمة الدفع نقداً عند الاستلام ومكافآت كاش بنك.',
      ogLocale: 'ar_IQ',
      refTitle: inviter
        ? `دعوة من ${inviter} · خصم 3,000 د.ع في ${APP_CONFIG.brandName}`
        : `كود ${cleanRef} · خصم 3,000 د.ع في ${APP_CONFIG.brandName}`,
      refDesc:
        'احصل على خصم فوري 3,000 د.ع على أول طلب بقيمة 20,000+ د.ع في أربيل مع توصيل سريع والدفع عند الاستلام.',
    },
    en: {
      title: `${APP_CONFIG.brandName} — Fast Grocery & Daily Delivery in Erbil`,
      description:
        'Fresh groceries, food, fashion, and home essentials delivered fast across Erbil with SupperMart Club savings, Flex 70/30, and Cash on Delivery.',
      ogLocale: 'en_US',
      refTitle: inviter
        ? `Invited by ${inviter} · 3,000 IQD off at ${APP_CONFIG.brandName}`
        : `Code ${cleanRef} · 3,000 IQD off at ${APP_CONFIG.brandName}`,
      refDesc:
        'Unlock 3,000 IQD instant discount on your first 20,000+ IQD order in Erbil with fast doorstep delivery and Cash on Delivery.',
    },
  };

  const selected = baseCopy[language] ?? baseCopy.ku;

  const title = cleanRef ? selected.refTitle : selected.title;
  const description = cleanRef ? selected.refDesc : selected.description;
  const ogImage = `${origin}/screenshot-desktop.png`;
  const canonicalUrl = cleanRef
    ? `${origin}/?ref=${encodeURIComponent(cleanRef)}`
    : activeView && activeView !== 'market'
      ? `${origin}/?view=${encodeURIComponent(activeView)}`
      : `${origin}/`;

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'GroceryStore',
    name: APP_CONFIG.brandName,
    description: baseCopy.en.description,
    url: origin,
    image: `${origin}/logo-icon.png`,
    telephone: `+${APP_CONFIG.supportWhatsappPhone}`,
    priceRange: 'IQD',
    currenciesAccepted: 'IQD',
    paymentAccepted: 'Cash on Delivery, SupperMart Flex 70/30',
    openingHours: 'Mo-Su 08:00-23:00',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Erbil',
      addressRegion: 'Kurdistan Region',
      addressCountry: 'IQ',
    },
    areaServed: [
      { '@type': 'City', name: 'Erbil' },
      { '@type': 'AdministrativeArea', name: 'Kurdistan Region' },
    ],
  };

  return {
    langAttr,
    dirAttr,
    title,
    description,
    ogTitle: title,
    ogDescription: description,
    ogLocale: selected.ogLocale,
    ogImage,
    ogUrl: canonicalUrl,
    jsonLd,
  };
}

function upsertMetaTag(
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): void {
  if (typeof document === 'undefined' || !document.head) return;
  const selector = `meta[${attrName}="${attrValue}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applySeoToDocument(input: SeoMetadataInput): SeoMetadataResult {
  const origin =
    input.origin ||
    (typeof window !== 'undefined' ? window.location.origin : DEFAULT_PUBLIC_ORIGIN);
  const meta = buildSeoMetadata({ ...input, origin });

  if (typeof document === 'undefined') return meta;

  document.documentElement.lang = meta.langAttr;
  document.documentElement.dir = meta.dirAttr;
  document.title = meta.title;

  upsertMetaTag('name', 'description', meta.description);
  upsertMetaTag('property', 'og:type', 'website');
  upsertMetaTag('property', 'og:site_name', APP_CONFIG.brandName);
  upsertMetaTag('property', 'og:title', meta.ogTitle);
  upsertMetaTag('property', 'og:description', meta.ogDescription);
  upsertMetaTag('property', 'og:image', meta.ogImage);
  upsertMetaTag('property', 'og:url', meta.ogUrl);
  upsertMetaTag('property', 'og:locale', meta.ogLocale);

  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', meta.ogTitle);
  upsertMetaTag('name', 'twitter:description', meta.ogDescription);
  upsertMetaTag('name', 'twitter:image', meta.ogImage);

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', meta.ogUrl);

  let jsonLdScript = document.getElementById('suppermart-jsonld') as HTMLScriptElement | null;
  if (!jsonLdScript) {
    jsonLdScript = document.createElement('script');
    jsonLdScript.id = 'suppermart-jsonld';
    jsonLdScript.type = 'application/ld+json';
    document.head.appendChild(jsonLdScript);
  }
  jsonLdScript.textContent = JSON.stringify(meta.jsonLd);

  return meta;
}
