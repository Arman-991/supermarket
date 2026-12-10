import { Plus, RefreshCw } from 'lucide-react';
import { formatIqd, getProductName } from '../i18n/format';
import type { Language, Product } from '../types/grocery';
import type { RunningLowSuggestion } from '../utils/rewardEngine';

interface RunningLowCardProps {
  language: Language;
  suggestions: RunningLowSuggestion[];
  onQuickAdd: (product: Product, sourceEl: HTMLElement | null) => void;
}

const COPY = {
  ku: {
    title: 'لەوانەیە لە ماڵەوە خەریکە تەواو ببن',
    subtitle: 'پێش ٥–٧ ڕۆژ کڕیوتن — بە یەک کرتە زیادی بکە',
    daysAgo: (d: number) => `پێش ${d} ڕۆژ`,
  },
  ar: {
    title: 'قد توشك على النفاد في المنزل',
    subtitle: 'اشتريتها قبل 5–7 أيام — أضفها بضغطة واحدة',
    daysAgo: (d: number) => `قبل ${d} أيام`,
  },
  en: {
    title: 'Running Low at Home?',
    subtitle: 'Bought 5–7 days ago — 1-tap restock',
    daysAgo: (d: number) => `${d}d ago`,
  },
} as const;

export function RunningLowCard({
  language,
  suggestions,
  onQuickAdd,
}: RunningLowCardProps) {
  if (suggestions.length === 0) return null;
  const c = COPY[language] ?? COPY.ku;

  return (
    <section
      data-testid="running-low-section"
      className="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-[#F0F9FF] to-white p-4 shadow-2xs"
    >
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h3 className="font-display text-sm font-extrabold text-slate-900">
            {c.title}
          </h3>
          <p className="text-[11px] font-medium text-slate-500">{c.subtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {suggestions.map(({ product, daysSinceLastOrder }) => (
          <div
            key={product.id}
            className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 bg-white p-2.5"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src={product.imageUrl}
                alt={getProductName(product, language)}
                loading="lazy"
                className="h-11 w-11 shrink-0 rounded-xl bg-slate-50 object-contain p-1"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-900">
                  {getProductName(product, language)}
                </p>
                <div className="mt-0.5 flex items-center gap-2 text-[11px]">
                  <span className="font-extrabold text-emerald-700 tabular-nums">
                    {formatIqd(product.ourPrice, language)}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="font-medium text-sky-700">
                    {c.daysAgo(daysSinceLastOrder)}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => onQuickAdd(product, e.currentTarget)}
              aria-label={`Add ${getProductName(product, language)}`}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs transition-transform hover:bg-emerald-700 active:scale-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
