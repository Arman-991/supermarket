import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Search, SlidersHorizontal, X } from 'lucide-react';
import { FastProductImage } from '../components/FastProductImage';
import { ProductCard } from '../components/ProductCard';
import { getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type { Category, Language, Product } from '../types/grocery';
import {
  matchesCategoryOrAlias,
  sortCategoryProducts,
  type CategorySortOption,
} from '../utils/storefrontCatalogLogic';
import { matchesProductSearch } from '../utils/supermarketLogic';

export interface CategoryViewProps {
  t: TranslationDictionary;
  language: Language;
  categories: Category[];
  activeCategory: Category;
  allProducts: Product[];
  logoTextUrl?: string;
  getQuantity: (productId: string) => number;
  onSelectCategory: (categoryId: string) => void;
  onBack: () => void;
  onIncrement: (product: Product) => void;
  onDecrement: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
}

const VIEW_COPY = {
  ku: {
    allChips: 'هەمووی',
    searchIn: (cat: string) => `گەڕان لە ${cat}...`,
    sortRecommended: 'پێشنیارکراو',
    sortPriceAsc: 'نرخ: لە کەمەوە بۆ زۆر',
    sortPriceDesc: 'نرخ: لە زۆرەوە بۆ کەم',
    sortSavings: 'زۆرترین داشکاندن',
    backLabel: 'گەڕانەوە',
    resetFilters: 'سڕینەوەی فلتەر',
  },
  ar: {
    allChips: 'الكل',
    searchIn: (cat: string) => `ابحث في ${cat}...`,
    sortRecommended: 'مقترح',
    sortPriceAsc: 'السعر: من الأقل للأعلى',
    sortPriceDesc: 'السعر: من الأعلى للأقل',
    sortSavings: 'أعلى خصم',
    backLabel: 'رجوع',
    resetFilters: 'إعادة الضبط',
  },
  en: {
    allChips: 'All',
    searchIn: (cat: string) => `Search in ${cat}...`,
    sortRecommended: 'Recommended',
    sortPriceAsc: 'Price: Low to High',
    sortPriceDesc: 'Price: High to Low',
    sortSavings: 'Biggest Savings',
    backLabel: 'Back',
    resetFilters: 'Reset Filters',
  },
} as const;

export function CategoryView({
  t,
  language,
  categories,
  activeCategory,
  allProducts,
  getQuantity,
  onSelectCategory,
  onBack,
  onIncrement,
  onDecrement,
  onOpenDetail,
}: CategoryViewProps) {
  const [selectedSubId, setSelectedSubId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<CategorySortOption>('recommended');

  const switcherBarRef = useRef<HTMLDivElement | null>(null);
  const switcherItemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const dir = language === 'en' ? 'ltr' : 'rtl';
  const copy = VIEW_COPY[language] ?? VIEW_COPY.ku;
  const activeTitle = getNameByLang(activeCategory, language);

  // Reset local filters, return viewport to top, and horizontally center active category in switcher bar
  useEffect(() => {
    setSelectedSubId('all');
    setSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'auto' });

    const rafId = window.requestAnimationFrame(() => {
      const bar = switcherBarRef.current;
      const btn = switcherItemRefs.current.get(activeCategory.id);
      if (bar && btn && typeof bar.scrollBy === 'function') {
        const barRect = bar.getBoundingClientRect();
        const btnRect = btn.getBoundingClientRect();
        const delta =
          btnRect.left + btnRect.width / 2 - (barRect.left + barRect.width / 2);
        bar.scrollBy({ left: delta, behavior: 'smooth' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeCategory.id]);

  const categoryProducts = useMemo(() => {
    const filtered = allProducts.filter((product) => {
      if (!product.isActive) return false;
      if (!matchesCategoryOrAlias(product.categoryId, activeCategory)) {
        return false;
      }
      if (selectedSubId !== 'all' && product.subcategoryId !== selectedSubId) {
        return false;
      }
      if (searchQuery.trim() && !matchesProductSearch(product, searchQuery)) {
        return false;
      }
      return true;
    });
    return sortCategoryProducts(filtered, sortBy);
  }, [activeCategory, allProducts, searchQuery, selectedSubId, sortBy]);

  return (
    <main
      dir={dir}
      data-testid="category-detail-view"
      className="w-full pb-28"
    >
      {/* 1. Sticky Top Header + Sticky Horizontal Category Switcher Bar */}
      <div
        data-testid="category-detail-header"
        className="sticky top-14 z-20 -mx-3 border-b border-slate-200/80 bg-white/95 backdrop-blur-md sm:mx-0 sm:rounded-b-2xl sm:border-x md:top-16"
      >
        {/* Row A: Auto-flipped Back Arrow, Category Search */}
        <div className="flex items-center gap-2 px-3 pt-2.5 pb-2">
          <button
            type="button"
            data-testid="category-detail-back"
            onClick={onBack}
            aria-label={copy.backLabel}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-900 transition-colors hover:bg-slate-100 active:scale-95"
          >
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
          </button>

          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="category-detail-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={copy.searchIn(activeTitle)}
              aria-label={copy.searchIn(activeTitle)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#15803D] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.storefront.clearSearch}
                className="absolute end-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Row B: Sticky Horizontal Category Switcher Bar (frameless with bottom emerald underline) */}
        <div
          ref={switcherBarRef}
          data-testid="category-switcher-bar"
          role="tablist"
          aria-label={t.categoriesPage.title}
          className="flex snap-x gap-2 overflow-x-auto no-scrollbar px-3 pt-1 pb-0"
        >
          {categories.map((cat) => {
            const isSelected = cat.id === activeCategory.id;
            const label = getNameByLang(cat, language);
            const iconSrc =
              cat.imageUrl?.trim() || cat.icon?.trim() || '/categories/staples.png';

            return (
              <button
                key={cat.id}
                ref={(el) => {
                  if (el) switcherItemRefs.current.set(cat.id, el);
                  else switcherItemRefs.current.delete(cat.id);
                }}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`category-switcher-item-${cat.id}`}
                onClick={() => onSelectCategory(cat.id)}
                className={`flex w-20 flex-shrink-0 snap-center flex-col items-center justify-start bg-transparent px-1 pt-1 pb-2 text-center shadow-none transition-colors active:scale-95 ${
                  isSelected
                    ? 'border-b-2 border-[#15803D]'
                    : 'border-b-2 border-transparent hover:border-slate-200'
                }`}
              >
                <FastProductImage
                  src={iconSrc}
                  fallbackSrc="/categories/staples.png"
                  alt={label}
                  className="relative mb-1 h-14 w-14 shrink-0"
                  imgClassName="h-full w-full object-contain mix-blend-multiply"
                />
                <span
                  className={`line-clamp-2 text-[11px] leading-tight ${
                    isSelected
                      ? 'font-bold text-[#15803D]'
                      : 'font-semibold text-slate-700'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Subcategory Filter Chips + Item Count & Sort Bar */}
      <div className="space-y-2.5 pt-3 pb-3">
        {activeCategory.subcategories.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-0.5">
            <button
              type="button"
              data-testid="subcategory-chip-all"
              onClick={() => setSelectedSubId('all')}
              className={`min-h-[40px] shrink-0 rounded-full px-3.5 text-xs font-bold transition-colors ${
                selectedSubId === 'all'
                  ? 'bg-[#15803D] text-white shadow-2xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {copy.allChips}
            </button>
            {activeCategory.subcategories.map((sub) => {
              const active = selectedSubId === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  data-testid={`subcategory-pill-${sub.id}`}
                  onClick={() => setSelectedSubId(sub.id)}
                  className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-full px-3.5 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-[#15803D] text-white shadow-2xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {getNameByLang(sub, language)}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h1 className="font-display text-base font-extrabold text-slate-900 sm:text-lg">
              {activeTitle}
            </h1>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              ({categoryProducts.length} {t.storefront.itemsCount})
            </span>
          </div>

          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <select
              data-testid="category-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as CategorySortOption)}
              className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none"
            >
              <option value="recommended">{copy.sortRecommended}</option>
              <option value="price_asc">{copy.sortPriceAsc}</option>
              <option value="price_desc">{copy.sortPriceDesc}</option>
              <option value="savings_desc">{copy.sortSavings}</option>
            </select>
          </label>
        </div>
      </div>

      {/* 3. 2-Column Big-Photo, Low-Detail Product Grid */}
      {categoryProducts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center">
          <p className="font-display text-base font-bold text-slate-900">
            {t.categoriesPage.emptyCategoryTitle}
          </p>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            {t.categoriesPage.emptyCategoryBody}
          </p>
          {(selectedSubId !== 'all' || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setSelectedSubId('all');
                setSearchQuery('');
              }}
              className="mt-4 min-h-[44px] rounded-xl bg-[#15803D] px-5 text-xs font-bold text-white hover:bg-[#16A34A]"
            >
              {copy.resetFilters}
            </button>
          )}
        </div>
      ) : (
        <div
          data-testid="category-product-grid"
          className="columns-2 gap-3 pb-32 sm:columns-3 lg:columns-4"
        >
          {categoryProducts.map((product, idx) => (
            <ProductCard
              key={product.id}
              product={product}
              categories={categories}
              quantity={getQuantity(product.id)}
              language={language}
              t={t}
              layout="masonry"
              masonryIndex={idx}
              onIncrement={onIncrement}
              onDecrement={onDecrement}
              onOpenDetail={onOpenDetail}
            />
          ))}
        </div>
      )}
    </main>
  );
}
