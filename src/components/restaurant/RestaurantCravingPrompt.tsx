import { useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, X } from 'lucide-react';
import type { Language, RestaurantPriorityFilter } from '../../types/grocery';
import { RESTAURANT_CRAVING_CHIP_META } from '../../data/restaurantSeedData';
import type { RestaurantCravingSelection } from '../../utils/restaurantLogic';

interface RestaurantCravingPromptProps {
  language: Language;
  selectedCraving: RestaurantCravingSelection;
  selectedPriority: RestaurantPriorityFilter | null;
  sponsorRestaurant?: string | null;
  onSelectCraving: (craving: RestaurantCravingSelection) => void;
  onSelectPriority: (priority: RestaurantPriorityFilter | null) => void;
  onResetAll: () => void;
}

const PRIORITY_ITEMS: Array<{
  id: RestaurantPriorityFilter;
  labelKu: string;
  labelAr: string;
  labelEn: string;
}> = [
  { id: 'fastest', labelKu: 'خێراترین (٢٠ خولەک)', labelAr: 'الأسرع (٢٠ دقيقة)', labelEn: 'Fastest (20m)' },
  { id: 'best_price', labelKu: 'باشترین نرخ', labelAr: 'أفضل سعر', labelEn: 'Best Price' },
  { id: 'top_rated', labelKu: 'باشترین هەڵسەنگاندن', labelAr: 'الأعلى تقييماً', labelEn: 'Top Rated' },
  { id: 'deals', labelKu: 'داشکاندن', labelAr: 'عروض وخصومات', labelEn: 'Special Deals' },
  { id: 'family_box', labelKu: 'بۆکسی خێزانی', labelAr: 'بوكس عائلي', labelEn: 'Family Box' },
];

const COPY = {
  ku: {
    questionTitle: 'ئەمڕۆ حەزت لە چییە؟',
    priorityPrompt: 'گرنگترین شت لات چییە؟',
    reset: 'هەموو',
    cravingPrefix: 'حەز:',
    collapseLabel: 'بچووککردنەوەی هەڵبژاردن',
    expandLabel: 'کردنەوەی هەڵبژاردن',
  },
  ar: {
    questionTitle: 'ماذا تشتهي اليوم؟',
    priorityPrompt: 'ما الأهم بالنسبة لك؟',
    reset: 'الكل',
    cravingPrefix: 'اختيارك:',
    collapseLabel: 'طي خيارات الطعام',
    expandLabel: 'توسيع خيارات الطعام',
  },
  en: {
    questionTitle: 'What are you craving today?',
    priorityPrompt: 'What matters most?',
    reset: 'Reset',
    cravingPrefix: 'Craving:',
    collapseLabel: 'Collapse craving selector',
    expandLabel: 'Expand craving selector',
  },
} as const;

export function RestaurantCravingPrompt({
  language,
  selectedCraving,
  selectedPriority,
  sponsorRestaurant,
  onSelectCraving,
  onSelectPriority,
  onResetAll,
}: RestaurantCravingPromptProps) {
  const [collapsed, setCollapsed] = useState(false);
  const copy = COPY[language];

  const hasActiveFilter =
    selectedCraving !== 'all' ||
    selectedPriority !== null ||
    Boolean(sponsorRestaurant);

  const activeCravingMeta = RESTAURANT_CRAVING_CHIP_META.find(
    (c) => c.id === selectedCraving
  );
  const activePriorityMeta = PRIORITY_ITEMS.find(
    (p) => p.id === selectedPriority
  );

  const getChipName = (item: (typeof RESTAURANT_CRAVING_CHIP_META)[number]) => {
    if (language === 'ku') return item.nameKu;
    if (language === 'ar') return item.nameAr;
    return item.nameEn;
  };

  const getPriorityName = (item: (typeof PRIORITY_ITEMS)[number]) => {
    if (language === 'ku') return item.labelKu;
    if (language === 'ar') return item.labelAr;
    return item.labelEn;
  };

  if (collapsed) {
    const summaryParts: string[] = [];
    if (activeCravingMeta) summaryParts.push(getChipName(activeCravingMeta));
    if (activePriorityMeta) summaryParts.push(getPriorityName(activePriorityMeta));
    if (sponsorRestaurant) summaryParts.push(sponsorRestaurant);

    return (
      <div
        data-testid="restaurant-craving-collapsed"
        className="mx-3.5 mt-3 flex items-center justify-between gap-2 rounded-full border border-white/[0.09] bg-[#141A18] px-3.5 py-1.5 shadow-md shadow-black/25"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label={copy.expandLabel}
          className="flex min-h-[40px] min-w-0 flex-1 items-center gap-2 text-start text-xs font-bold text-[#F8FAFC]"
        >
          <span className="shrink-0 text-[#34D399]">{copy.cravingPrefix}</span>
          <span className="truncate text-slate-200">
            {summaryParts.join(' · ')}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        </button>
        {hasActiveFilter && (
          <button
            type="button"
            data-testid="restaurant-craving-collapsed-reset"
            onClick={onResetAll}
            aria-label={copy.reset}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-slate-300 hover:bg-white/[0.12] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <section
      data-testid="restaurant-craving-prompt"
      aria-labelledby="restaurant-craving-heading"
      className="mx-3.5 mt-3 rounded-[22px] border border-white/[0.08] bg-[#141A18] p-3.5 shadow-lg shadow-black/30"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <h2
          id="restaurant-craving-heading"
          className="font-display text-[15px] font-black tracking-[0.01em] text-[#F8FAFC] sm:text-base"
        >
          {copy.questionTitle}
        </h2>

        <div className="flex items-center gap-1.5">
          {hasActiveFilter && (
            <button
              type="button"
              data-testid="restaurant-craving-reset-btn"
              onClick={onResetAll}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#059669]/40 bg-[#1E2925] px-3 text-[11px] font-bold text-[#34D399] transition-colors hover:bg-[#059669]/25"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>{copy.reset}</span>
            </button>
          )}
          <button
            type="button"
            data-testid="restaurant-craving-collapse-btn"
            onClick={() => setCollapsed(true)}
            aria-label={copy.collapseLabel}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/[0.1] hover:text-white"
          >
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Step A: 8 Circular Visual Food Craving Chips (Single Horizontal Scroll Rail) */}
      <div
        role="radiogroup"
        aria-label={copy.questionTitle}
        className="mt-3 flex items-start gap-3 overflow-x-auto pb-1 no-scrollbar"
      >
        {RESTAURANT_CRAVING_CHIP_META.map((chip) => {
          const isSelected = selectedCraving === chip.id;
          const label = getChipName(chip);
          return (
            <button
              key={chip.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              data-testid={`restaurant-craving-chip-${chip.id}`}
              onClick={() => onSelectCraving(chip.id)}
              className="group flex w-[78px] shrink-0 flex-col items-center gap-1.5 focus-visible:outline-none"
            >
              <span
                className={`relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-[#1C2421] p-0.5 transition-all duration-200 ${
                  isSelected
                    ? 'scale-105 ring-2 ring-[#10B981] shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                    : 'ring-1 ring-white/[0.12] group-hover:ring-white/30'
                }`}
              >
                <img
                  src={chip.imageUrl}
                  alt={label}
                  referrerPolicy="no-referrer"
                  className="h-full w-full rounded-full object-cover"
                />
              </span>
              <span
                className={`w-full line-clamp-2 text-center text-[11px] leading-tight transition-colors ${
                  isSelected
                    ? 'font-extrabold text-[#34D399]'
                    : 'font-semibold text-[#94A3B8] group-hover:text-slate-200'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Step B: Quick Priority Row ("What matters most?") */}
      <div className="mt-3 border-t border-white/[0.06] pt-2.5">
        <p className="mb-2 text-[11px] font-semibold text-[#94A3B8]">
          {copy.priorityPrompt}
        </p>
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
          {PRIORITY_ITEMS.map((item) => {
            const active = selectedPriority === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                data-testid={`restaurant-priority-pill-${item.id}`}
                onClick={() => onSelectPriority(active ? null : item.id)}
                className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-bold transition-all duration-150 active:scale-95 ${
                  active
                    ? 'border-[#10B981] bg-[#059669] text-white shadow-md shadow-[#059669]/30'
                    : 'border-white/[0.09] bg-[#1A221F] text-slate-300 hover:border-white/20 hover:text-white'
                }`}
              >
                {getPriorityName(item)}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
