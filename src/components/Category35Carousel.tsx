import { getNameByLang } from '../i18n/format';
import type { Category, Language } from '../types/grocery';
import { FastProductImage } from './FastProductImage';

interface Category35CarouselProps {
  categories: Category[];
  language: Language;
  selectedCategoryId?: string | null;
  onSelectCategory: (categoryId: string) => void;
  testId?: string;
}

/**
 * 3.5-Item Horizontal Category Slider:
 * - Each card is `w-[27.5%] min-w-[96px] flex-shrink-0 snap-start` so exactly 3.5 cards
 *   are visible on standard mobile screens (360–430px), prompting effortless horizontal swiping.
 * - Automatically respects the app's active `dir` (`rtl` for Kurdish/Arabic, `ltr` for English)
 *   using CSS logical properties only.
 */
export function Category35Carousel({
  categories,
  language,
  selectedCategoryId = null,
  onSelectCategory,
  testId = 'category-35-carousel',
}: Category35CarouselProps) {
  const dir = language === 'en' ? 'ltr' : 'rtl';

  return (
    <div
      dir={dir}
      data-testid={testId}
      className="flex snap-x snap-mandatory gap-2 overflow-x-auto no-scrollbar px-3 pb-1 sm:px-0"
    >
      {categories.map((cat) => {
        const title = getNameByLang(cat, language);
        const isActive = selectedCategoryId === cat.id;
        const iconSrc = cat.imageUrl?.trim() || cat.icon?.trim() || '/categories/staples.png';

        return (
          <button
            key={cat.id}
            type="button"
            data-testid={`cat-slider-card-${cat.id}`}
            onClick={() => onSelectCategory(cat.id)}
            className={`group flex w-[27.5%] min-w-[96px] flex-shrink-0 snap-start flex-col items-center justify-start bg-transparent p-1 text-center shadow-none transition-transform active:scale-95 sm:w-[118px] ${
              isActive
                ? 'border-b-2 border-[#059669]'
                : 'border-0'
            }`}
          >
            <FastProductImage
              src={iconSrc}
              fallbackSrc="/categories/staples.png"
              alt={title}
              className="relative mb-1.5 h-20 w-20 shrink-0 sm:h-24 sm:w-24"
              imgClassName="h-full w-full object-contain mix-blend-multiply transition-transform duration-200 group-hover:scale-105"
            />
            <span
              className={`line-clamp-2 min-h-[2rem] text-center text-xs leading-tight ${
                isActive
                  ? 'font-bold text-[#059669]'
                  : 'font-semibold text-slate-800'
              }`}
            >
              {title}
            </span>
          </button>
        );
      })}
    </div>
  );
}
