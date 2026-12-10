import { Check, Flame } from 'lucide-react';
import { formatIqd } from '../i18n/format';
import type { Language } from '../types/grocery';

interface StreakCardProps {
  language: Language;
  completedOrders: number;
  targetOrders?: number;
  windowDays?: number;
  bonusIqd?: number;
}

const COPY = {
  ku: {
    title: 'خەڵاتی بەردەوامی (٣ داواکاری)',
    subtitle: (rem: number, days: number, bonus: string) =>
      rem <= 0
        ? `پیرۆزە! ${bonus} چووە ناو بانکی کاشەکەت`
        : `${rem} داواکاری ماوە لە ماوەی ${days} ڕۆژدا بۆ ${bonus} بانکی کاش`,
    stepLabel: (n: number) => `داواکاری ${n}`,
  },
  ar: {
    title: 'مكافأة الاستمرار (3 طلبات)',
    subtitle: (rem: number, days: number, bonus: string) =>
      rem <= 0
        ? `مبروك! تم إضافة ${bonus} إلى كاش بنك`
        : `متبقي ${rem} طلبات خلال ${days} يوماً للحصول على ${bonus} كاش بنك`,
    stepLabel: (n: number) => `طلب ${n}`,
  },
  en: {
    title: '3-Order Loyalty Streak',
    subtitle: (rem: number, days: number, bonus: string) =>
      rem <= 0
        ? `Unlocked! ${bonus} credited to your Cash Bank`
        : `${rem} more delivered orders in ${days} days for ${bonus} Cash Bank`,
    stepLabel: (n: number) => `Order ${n}`,
  },
} as const;

export function StreakCard({
  language,
  completedOrders,
  targetOrders = 3,
  windowDays = 14,
  bonusIqd = 2000,
}: StreakCardProps) {
  const c = COPY[language] ?? COPY.ku;
  const clamped = Math.max(0, Math.min(targetOrders, completedOrders));
  const remaining = Math.max(0, targetOrders - clamped);
  const bonusFormatted = formatIqd(bonusIqd, language);

  return (
    <div
      data-testid="streak-card"
      className="rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50 to-orange-50/70 p-3.5 shadow-2xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700">
            <Flame className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-display text-sm font-extrabold text-slate-900">
              {c.title}
            </h3>
            <p className="mt-0.5 text-xs font-medium text-slate-600">
              {c.subtitle(remaining, windowDays, bonusFormatted)}
            </p>
          </div>
        </div>

        <span className="shrink-0 rounded-lg bg-amber-500 px-2 py-1 text-xs font-extrabold text-white tabular-nums">
          {clamped}/{targetOrders}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {Array.from({ length: targetOrders }, (_, idx) => {
          const done = idx < clamped;
          return (
            <div
              key={idx}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-bold ${
                done
                  ? 'border-emerald-300 bg-emerald-600 text-white'
                  : 'border-amber-200/90 bg-white text-slate-500'
              }`}
            >
              {done && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              <span className="truncate tabular-nums">{c.stepLabel(idx + 1)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
