import { useMemo } from 'react';
import { ChevronRight, ClipboardCheck } from 'lucide-react';
import { FastProductImage } from '../components/FastProductImage';
import { findCategoryByIdOrAlias } from '../data/categories';
import { getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type { Category, Language, Product } from '../types/grocery';
import { CategoryView } from './CategoryView';

interface CategoriesPageProps {
  t: TranslationDictionary;
  language: Language;
  categories: Category[];
  allProducts: Product[];
  selectedCategoryId: string | null;
  logoTextUrl?: string;
  lowBandwidthMode?: boolean;
  getQuantity: (productId: string) => number;
  isFavorite?: (productId: string) => boolean;
  onToggleFavorite?: (productId: string) => void;
  onSelectCategory: (categoryId: string | null) => void;
  onOpenQuickList: () => void;
  onIncrement: (product: Product) => void;
  onDecrement: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
}

export function CategoriesPage({
  t,
  language,
  categories,
  allProducts,
  selectedCategoryId,
  logoTextUrl,
  getQuantity,
  onSelectCategory,
  onOpenQuickList,
  onIncrement,
  onDecrement,
  onOpenDetail,
}: CategoriesPageProps) {
  const activeCategory = useMemo(
    () => findCategoryByIdOrAlias(categories, selectedCategoryId),
    [categories, selectedCategoryId]
  );

  // When any category is selected, open the unified CategoryView with sticky switcher bar & 2-col Big-Photo grid
  if (activeCategory) {
    return (
      <CategoryView
        t={t}
        language={language}
        categories={categories}
        activeCategory={activeCategory}
        allProducts={allProducts}
        logoTextUrl={logoTextUrl}
        getQuantity={getQuantity}
        onSelectCategory={(catId) => onSelectCategory(catId)}
        onBack={() => onSelectCategory(null)}
        onIncrement={onIncrement}
        onDecrement={onDecrement}
        onOpenDetail={onOpenDetail}
      />
    );
  }

  return (
    <main className="w-full space-y-4 pt-4 pb-6 sm:space-y-5 sm:pt-6">
      <div>
        <h1 className="font-display text-lg font-extrabold text-[#0F172A]">
          {t.categoriesPage.title}
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          {t.categoriesPage.subtitle}
        </p>
      </div>

      {/* Quick Shopping List Entry Banner */}
      <button
        type="button"
        data-testid="categories-quicklist-banner"
        onClick={onOpenQuickList}
        className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 text-start transition-all hover:border-[#86EFAC] hover:bg-[#DCFCE7]/60 active:scale-[0.99]"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white shadow-xs">
            <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-xs font-extrabold leading-snug text-[#14532D] sm:text-sm">
              {t.quickList.bannerText}
            </span>
          </span>
        </span>
        <ChevronRight
          className="h-5 w-5 shrink-0 text-[#059669] rtl:rotate-180"
          aria-hidden="true"
        />
      </button>

      {/* All 19 Categories Clean Frameless Grid on White */}
      <div
        data-testid="categories-visual-grid"
        className="grid grid-cols-3 gap-x-2 gap-y-4 rounded-2xl bg-white px-2 py-4 sm:grid-cols-4 sm:gap-4 sm:p-4 md:grid-cols-5 lg:grid-cols-6"
      >
        {categories.map((cat) => {
          const title = getNameByLang(cat, language);
          const iconSrc =
            cat.imageUrl?.trim() || cat.icon?.trim() || '/categories/staples.png';

          return (
            <button
              key={cat.id}
              type="button"
              data-testid={`category-tile-${cat.id}`}
              onClick={() => onSelectCategory(cat.id)}
              className="group flex flex-col items-center justify-start border-0 bg-transparent p-1 text-center shadow-none transition-transform active:scale-95"
            >
              <FastProductImage
                src={iconSrc}
                fallbackSrc="/categories/staples.png"
                alt={title}
                className="relative mb-1.5 h-20 w-20 shrink-0 sm:h-24 sm:w-24"
                imgClassName="h-full w-full object-contain mix-blend-multiply transition-transform duration-200 group-hover:scale-105"
              />
              <span className="line-clamp-2 min-h-[2rem] text-center text-xs font-semibold leading-tight text-slate-800">
                {title}
              </span>
            </button>
          );
        })}
      </div>
    </main>
  );
}
