import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  PackageCheck,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Truck,
} from 'lucide-react';
import type { Language } from '../../types/grocery';

interface AdminFourDeviceHubProps {
  language: Language;
  ownerUsername: string;
  onSeedTestAccounts?: () => Promise<void>;
  seedingAccounts?: boolean;
}

interface DeviceCardSpec {
  id: string;
  deviceNum: string;
  title: string;
  path: string;
  creds: string;
  note: string;
  accent: string;
  icon: typeof Smartphone;
}

export function AdminFourDeviceHub({
  language,
  ownerUsername,
  onSeedTestAccounts,
  seedingAccounts = false,
}: AdminFourDeviceHubProps) {
  const [expanded, setExpanded] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://suppermart.app';

  const cards: DeviceCardSpec[] = [
    {
      id: 'customer',
      deviceNum: 'Device 1',
      title:
        language === 'ku'
          ? 'کڕیار (فرۆشگا)'
          : language === 'ar'
            ? 'العميل (المتجر)'
            : 'Customer Store',
      path: '/',
      creds:
        language === 'ku'
          ? 'بێ چوونەژوورەوە · گەڕان و داواکاری'
          : language === 'ar'
            ? 'تصفح وطلب مباشر بدون تسجيل'
            : 'Open storefront · Place COD orders',
      note:
        language === 'ku'
          ? 'تاقیکردنەوەی سەبەتە و ٥ قۆناغی گەیاندن'
          : language === 'ar'
            ? 'تتبع مباشر من 5 مراحل'
            : 'Live 5-stage order tracking',
      accent: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
      icon: Smartphone,
    },
    {
      id: 'warehouse',
      deviceNum: 'Device 2',
      title:
        language === 'ku'
          ? 'کۆگا / ئامادەکار'
          : language === 'ar'
            ? 'المخزن / التجهيز'
            : 'Warehouse Picker',
      path: '/warehouse',
      creds: 'staff1 / 1234',
      note:
        language === 'ku'
          ? 'وێنەی گەورە + کۆدی کاڵا · بێ هیچ نرخێک'
          : language === 'ar'
            ? 'صور كبيرة + كود المنتج · بدون أسعار'
            : 'Big photos + SKU · ZERO prices',
      accent: 'border-amber-200 bg-amber-50/70 text-amber-950',
      icon: PackageCheck,
    },
    {
      id: 'driver',
      deviceNum: 'Device 3',
      title:
        language === 'ku'
          ? 'شۆفێر (گەیاندن)'
          : language === 'ar'
            ? 'السائق (التوصيل)'
            : 'Driver Delivery',
      path: '/driver',
      creds: 'driver1 / 1234',
      note:
        language === 'ku'
          ? 'داواکاری ئامادەکراو و نەخشەی GPS'
          : language === 'ar'
            ? 'الطلبات الجاهزة وخريطة GPS'
            : 'Ready for Pickup queue & live GPS',
      accent: 'border-sky-200 bg-sky-50/70 text-sky-950',
      icon: Truck,
    },
    {
      id: 'owner',
      deviceNum: 'Device 4',
      title:
        language === 'ku'
          ? 'خاوەن (ئەدمین)'
          : language === 'ar'
            ? 'المالك (الإدارة)'
            : 'Owner Admin',
      path: '/admin',
      creds: `${ownerUsername || 'owner'} / Suppermart@2026`,
      note:
        language === 'ku'
          ? 'تەنها بۆ خاوەن · نرخ، خێرایی ستاف، ڕێکخستن'
          : language === 'ar'
            ? 'حصري للمالك · الأسعار والأداء والإعدادات'
            : 'Owner-only · Prices, speed & settings',
      accent: 'border-slate-300 bg-slate-100/80 text-slate-900',
      icon: ShieldCheck,
    },
  ];

  async function handleCopyUrl(card: DeviceCardSpec) {
    const fullUrl = `${origin}${card.path}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(card.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === card.id ? null : prev)), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <section
      data-testid="admin-four-device-hub"
      className="mb-5 rounded-2xl border border-[#DCE5DE] bg-white p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-sm font-black text-slate-900 sm:text-base">
              {language === 'ku'
                ? 'ناوەندی تاقیکردنەوەی ڕاستەوخۆی ٤ ئامێر'
                : language === 'ar'
                  ? 'مركز الاختبار المباشر لـ 4 أجهزة'
                  : '4-Device Live Operations Hub'}
            </h2>
            <p className="text-xs font-medium text-slate-500">
              {language === 'ku'
                ? 'هەر ٤ بەشەکە لەسەر مۆبایل و کۆمپیوتەری جیاواز بە ڕاستەوخۆ پەیوەستن بە Firestore'
                : language === 'ar'
                  ? 'افتح كل بوابة على جهاز منفصل للتجربة المباشرة المتزامنة عبر Firestore'
                  : 'Open each portal on a separate device to run live end-to-end Firestore orders simultaneously.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onSeedTestAccounts && (
            <button
              type="button"
              disabled={seedingAccounts}
              onClick={() => void onSeedTestAccounts()}
              data-testid="seed-test-accounts-btn"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
            >
              {seedingAccounts
                ? language === 'ku'
                  ? 'ئامادەکردن…'
                  : language === 'ar'
                    ? 'جاري التجهيز…'
                    : 'Syncing…'
                : language === 'ku'
                  ? 'دڵنیاکردنەوەی هەژمارە تاقیکارییەکان'
                  : language === 'ar'
                    ? 'تجهيز حسابات الاختبار'
                    : 'Sync Test Accounts'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{language === 'ku' ? 'شاردنەوە' : language === 'ar' ? 'إخفاء' : 'Hide'}</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{language === 'ku' ? 'پیشاندان' : language === 'ar' ? 'عرض' : 'Show'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3.5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;
            const isCopied = copiedId === card.id;
            return (
              <div
                key={card.id}
                data-testid={`four-device-card-${card.id}`}
                className={`flex flex-col justify-between rounded-2xl border p-3.5 ${card.accent}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider opacity-75">
                      {card.deviceNum}
                    </span>
                    <Icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                  </div>
                  <p className="mt-1 font-display text-sm font-black">{card.title}</p>
                  <p
                    dir="ltr"
                    className="mt-1.5 inline-block rounded-lg bg-white/85 px-2 py-0.5 font-mono text-xs font-extrabold text-slate-900 shadow-2xs"
                  >
                    {card.path} · {card.creds}
                  </p>
                  <p className="mt-1.5 text-[11px] font-semibold opacity-80">{card.note}</p>
                </div>

                <div className="mt-3 flex items-center gap-1.5">
                  <a
                    href={card.path}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-xs font-extrabold text-slate-900 shadow-2xs hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{language === 'ku' ? 'کردنەوە' : language === 'ar' ? 'فتح' : 'Open'}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl(card)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-white/80 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-white"
                    title={`Copy ${origin}${card.path}`}
                  >
                    {isCopied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
