import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type { Category, Language } from '../types/grocery';
import { computeHorizontalScrollProgress } from '../utils/forYouLogic';
import { resolveCategoryPhotoSrc } from '../utils/supermarketLogic';
import { CategorySvgArt } from './CategorySvgArt';

interface CategoryHorizontalSliderProps {
  categories: Category[];
  language: Language;
  t: TranslationDictionary;
  selectedCategoryId: string;
  lowBandwidthMode?: boolean;
  onSelectCategory: (categoryId: string) => void;
  onOpenCategoriesGrid?: () => void;
  titleOverride?: string;
  forYouLabelOverride?: string;
}

function ForYouTileArt() {
  return (
    <svg
      viewBox="0 0 160 160"
      className="h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="forYouBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ECFDF5" />
          <stop offset="55%" stopColor="#F0FDF4" />
          <stop offset="100%" stopColor="#FEF3C7" />
        </linearGradient>
        <linearGradient id="forYouBasket" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#16A34A" />
          <stop offset="100%" stopColor="#15803D" />
        </linearGradient>
        <linearGradient id="forYouHeart" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="100%" stopColor="#E11D48" />
        </linearGradient>
      </defs>

      <rect width="160" height="160" fill="url(#forYouBg)" />

      {/* Soft studio backdrop glow */}
      <circle cx="80" cy="84" r="52" fill="#FFFFFF" fillOpacity="0.82" />
      <circle cx="122" cy="36" r="18" fill="#FDE68A" fillOpacity="0.45" />
      <circle cx="34" cy="124" r="14" fill="#BBF7D0" fillOpacity="0.5" />

      {/* Shopping basket body */}
      <path
        d="M42 74h76l-8.5 40a10 10 0 0 1-9.8 8H60.3a10 10 0 0 1-9.8-8L42 74Z"
        fill="url(#forYouBasket)"
      />
      <rect x="36" y="65" width="88" height="12" rx="6" fill="#15803D" />
      {/* Basket handles */}
      <path
        d="M57 65 68 44M103 65 92 44"
        stroke="#15803D"
        strokeWidth="6"
        strokeLinecap="round"
      />
      {/* Basket ribs */}
      <line x1="65" y1="84" x2="67" y2="110" stroke="#DCFCE7" strokeWidth="4" strokeLinecap="round" />
      <line x1="80" y1="84" x2="80" y2="110" stroke="#DCFCE7" strokeWidth="4" strokeLinecap="round" />
      <line x1="95" y1="84" x2="93" y2="110" stroke="#DCFCE7" strokeWidth="4" strokeLinecap="round" />

      {/* Heart badge floating cleanly above basket */}
      <circle cx="110" cy="48" r="21" fill="#FFFFFF" />
      <path
        d="M110 59.5c-.5 0-1-.2-1.4-.5C102.3 53.7 98 49.9 98 45.2c0-3.8 2.9-6.7 6.5-6.7 2.2 0 4.2 1.1 5.5 2.8 1.3-1.7 3.3-2.8 5.5-2.8 3.6 0 6.5 2.9 6.5 6.7 0 4.7-4.3 8.5-10.6 13.8-.4.3-.9.5-1.4.5Z"
        fill="url(#forYouHeart)"
      />

      {/* Crisp small sparkle */}
      <path
        d="M42 42l2.2 5.8 5.8 2.2-5.8 2.2L42 58l-2.2-5.8L34 50l5.8-2.2L42 42Z"
        fill="#F59E0B"
      />
    </svg>
  );
}

interface SliderCategoryTileProps {
  category: Category;
  language: Language;
  isSelected: boolean;
  lowBandwidthMode: boolean;
  onSelect: (el: HTMLButtonElement) => void;
  buttonRef: (el: HTMLButtonElement | null) => void;
}

function SliderCategoryTile({
  category,
  language,
  isSelected,
  lowBandwidthMode,
  onSelect,
  buttonRef,
}: SliderCategoryTileProps) {
  const photoSrc = resolveCategoryPhotoSrc(category);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    const el = imgRef.current;
    if (!lowBandwidthMode && el && el.complete && el.naturalWidth > 0) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [photoSrc, lowBandwidthMode]);

  const title = getNameByLang(category, language);

  return (
    <button
      ref={buttonRef}
      type="button"
      data-testid={`home-category-card-${category.id}`}
      aria-pressed={isSelected}
      onClick={(e) => onSelect(e.currentTarget)}
      className="group flex w-[38%] min-w-[128px] max-w-[152px] shrink-0 snap-start flex-col items-center text-center focus-visible:outline-none md:w-[148px] md:min-w-[148px] md:max-w-[148px] lg:w-[160px] lg:min-w-[160px] lg:max-w-[160px]"
    >
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-2xl bg-white shadow-sm transition-all duration-200 group-active:scale-[0.97] group-focus-visible:ring-2 group-focus-visible:ring-green-600 group-focus-visible:ring-offset-2 ${
          isSelected
            ? 'scale-[1.03] shadow-md ring-2 ring-green-600 ring-offset-2'
            : 'hover:shadow-md'
        }`}
      >
        <CategorySvgArt
          category={category}
          className="absolute inset-0 h-full w-full"
        />

        {!lowBandwidthMode && !imgFailed && (
          <img
            ref={imgRef}
            src={photoSrc}
            alt={title}
            loading="lazy"
            decoding="async"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-300 group-hover:scale-[1.04] ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}
      </div>

      <span
        dir="auto"
        className={`mt-2 line-clamp-2 w-full text-center font-display text-xs font-bold leading-tight transition-colors duration-200 sm:text-sm ${
          isSelected ? 'text-green-700' : 'text-gray-800'
        }`}
      >
        {title}
      </span>
    </button>
  );
}

export function CategoryHorizontalSlider({
  categories,
  language,
  t,
  selectedCategoryId,
  lowBandwidthMode = false,
  onSelectCategory,
  onOpenCategoriesGrid,
  titleOverride,
  forYouLabelOverride,
}: CategoryHorizontalSliderProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [scrollProgress, setScrollProgress] = useState(0);
  const [hasOverflow, setHasOverflow] = useState(true);
  const [hasUserScrolled, setHasUserScrolled] = useState(false);

  const isRtl = language !== 'en';
  const sliderDir = isRtl ? 'rtl' : 'ltr';

  const updateScrollMetrics = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setHasOverflow(maxScroll > 8);
    const nextProgress = computeHorizontalScrollProgress(
      el.scrollLeft,
      el.scrollWidth,
      el.clientWidth
    );
    setScrollProgress(nextProgress);
    if (nextProgress > 0.03) {
      setHasUserScrolled(true);
    }
  }, []);

  useEffect(() => {
    updateScrollMetrics();
    const handleResize = () => updateScrollMetrics();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [categories.length, language, updateScrollMetrics]);

  // Keep active card smoothly centered whenever selection changes externally (e.g. "Back to For You" or Hero banner)
  const prevSelectedRef = useRef(selectedCategoryId);
  useEffect(() => {
    if (prevSelectedRef.current === selectedCategoryId) return;
    prevSelectedRef.current = selectedCategoryId;
    const key = selectedCategoryId === 'all' ? 'for-you' : selectedCategoryId;
    const targetBtn = itemRefs.current.get(key);
    if (targetBtn) {
      targetBtn.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [selectedCategoryId]);

  const handleTileTap = (categoryId: string, buttonEl: HTMLButtonElement) => {
    onSelectCategory(categoryId);
    buttonEl.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  };

  const handleDesktopScrollBy = (direction: 'prev' | 'next') => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = 360;
    const forwardDelta = isRtl ? -step : step;
    const left = direction === 'next' ? forwardDelta : -forwardDelta;
    el.scrollBy({ left, behavior: 'smooth' });
  };

  if (categories.length === 0) return null;

  // Progress bar SVG geometry (thumb moves cleanly LTR in English, RTL in Kurdish/Arabic)
  const thumbWidth = 30;
  const maxTravel = 100 - thumbWidth;
  const thumbX = isRtl
    ? maxTravel - scrollProgress * maxTravel
    : scrollProgress * maxTravel;

  const isForYouActive = selectedCategoryId === 'all';

  return (
    <div
      data-testid="home-shop-by-categories"
      dir={sliderDir}
      className="space-y-2 pt-1"
    >
      {/* Top Row: Section Title + Subtle Swipe Hint + All Categories > Button */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <h2 className="shrink-0 font-display text-[15px] font-extrabold text-[#141A15] whitespace-nowrap">
            {titleOverride || t.categoriesPage.shopByCategoriesTitle}
          </h2>

          {hasOverflow && (
            <span
              data-testid="home-slider-swipe-hint"
              aria-hidden="true"
              className={`inline-flex shrink-0 items-center gap-0.5 rounded-full bg-green-50/90 px-1.5 py-0.5 text-[10px] font-semibold text-green-700 whitespace-nowrap transition-opacity duration-300 ${
                hasUserScrolled ? 'pointer-events-none opacity-0' : 'opacity-100'
              }`}
            >
              <span>{t.categoriesPage.swipeHint}</span>
              <ChevronRight className="h-3 w-3 shrink-0 animate-swipe-hint rtl:rotate-180" />
            </span>
          )}
        </div>

        {onOpenCategoriesGrid && (
          <button
            type="button"
            data-testid="home-all-categories-shortcut"
            onClick={onOpenCategoriesGrid}
            className="inline-flex min-h-[32px] shrink-0 items-center gap-0.5 rounded-full border border-green-600 bg-white px-2.5 text-[11px] font-bold text-green-700 transition-transform duration-100 hover:bg-green-50 active:scale-95 whitespace-nowrap"
          >
            <span>{t.categoriesPage.allCategoriesShortcut}</span>
            <ChevronRight
              className="h-3.5 w-3.5 shrink-0 rtl:rotate-180"
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {/* Horizontal Peeking Carousel (~2.5 Cards Mobile, 5–7 Cards Tablet/Desktop) */}
      <div className="relative -mx-3 sm:mx-0">
        {/* Desktop Floating Prev Arrow */}
        {hasOverflow && scrollProgress > 0.02 && (
          <button
            type="button"
            data-testid="slider-scroll-prev"
            aria-label="Scroll categories back"
            onClick={() => handleDesktopScrollBy('prev')}
            className="absolute start-2 top-[42%] z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white/95 text-[#141A15] shadow-md backdrop-blur-xs transition-all hover:scale-105 hover:border-emerald-300 hover:text-emerald-700 active:scale-95 md:flex"
          >
            <ChevronLeft
              className="h-5 w-5 rtl:rotate-180"
              aria-hidden="true"
            />
          </button>
        )}

        {/* Desktop Floating Next Arrow */}
        {hasOverflow && scrollProgress < 0.98 && (
          <button
            type="button"
            data-testid="slider-scroll-next"
            aria-label="Scroll categories forward"
            onClick={() => handleDesktopScrollBy('next')}
            className="absolute end-2 top-[42%] z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white/95 text-[#141A15] shadow-md backdrop-blur-xs transition-all hover:scale-105 hover:border-emerald-300 hover:text-emerald-700 active:scale-95 md:flex"
          >
            <ChevronRight
              className="h-5 w-5 rtl:rotate-180"
              aria-hidden="true"
            />
          </button>
        )}

        <div
          ref={scrollerRef}
          data-testid="home-category-slider"
          onScroll={updateScrollMetrics}
          className="momentum-scroll flex touch-pan-x snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-3.5 py-2.5 no-scrollbar sm:px-1 md:gap-4"
        >
          {/* Special First Tile: For You — Ordered Before & Favorites */}
          <button
            ref={(el) => {
              if (el) {
                itemRefs.current.set('for-you', el);
              } else {
                itemRefs.current.delete('for-you');
              }
            }}
            type="button"
            data-testid="home-category-card-for-you"
            aria-pressed={isForYouActive}
            onClick={(e) => handleTileTap('all', e.currentTarget)}
            className="group flex w-[38%] min-w-[128px] max-w-[152px] shrink-0 snap-start flex-col items-center text-center focus-visible:outline-none md:w-[148px] md:min-w-[148px] md:max-w-[148px] lg:w-[160px] lg:min-w-[160px] lg:max-w-[160px]"
          >
            <div
              className={`relative aspect-square w-full overflow-hidden rounded-2xl bg-white shadow-sm transition-all duration-200 group-active:scale-[0.97] group-focus-visible:ring-2 group-focus-visible:ring-green-600 group-focus-visible:ring-offset-2 ${
                isForYouActive
                  ? 'scale-[1.03] shadow-md ring-2 ring-green-600 ring-offset-2'
                  : 'hover:shadow-md'
              }`}
            >
              <ForYouTileArt />
            </div>

            <span
              dir="auto"
              className={`mt-2 line-clamp-2 w-full text-center font-display text-xs font-bold leading-tight transition-colors duration-200 sm:text-sm ${
                isForYouActive ? 'text-green-700' : 'text-gray-800'
              }`}
            >
              {forYouLabelOverride || t.categoriesPage.forYouTitle}
            </span>
          </button>

          {/* All 15 Active Supermarket Categories */}
          {categories.map((category) => (
            <SliderCategoryTile
              key={category.id}
              category={category}
              language={language}
              isSelected={selectedCategoryId === category.id}
              lowBandwidthMode={lowBandwidthMode}
              onSelect={(el) => handleTileTap(category.id, el)}
              buttonRef={(el) => {
                if (el) {
                  itemRefs.current.set(category.id, el);
                } else {
                  itemRefs.current.delete(category.id);
                }
              }}
            />
          ))}
        </div>

        {/* Subtle Trailing-Edge Fade Gradient indicating more cards off-screen */}
        {hasOverflow && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 end-0 w-9 transition-opacity duration-200 ${
              isRtl
                ? 'bg-gradient-to-r from-[#F8FAFC] via-[#F8FAFC]/70 to-transparent'
                : 'bg-gradient-to-l from-[#F8FAFC] via-[#F8FAFC]/70 to-transparent'
            } ${scrollProgress > 0.96 ? 'opacity-0' : 'opacity-100'}`}
          />
        )}
      </div>

      {/* Slim Scroll-Progress Track Bar directly underneath the slider */}
      {hasOverflow && (
        <div
          data-testid="home-slider-progress"
          className="flex items-center justify-center pt-0.5"
        >
          <svg
            viewBox="0 0 100 6"
            className="h-1.5 w-24 overflow-visible"
            aria-hidden="true"
          >
            <rect
              x="0"
              y="0"
              width="100"
              height="6"
              rx="3"
              className="fill-gray-200/90"
            />
            <rect
              x={thumbX}
              y="0"
              width={thumbWidth}
              height="6"
              rx="3"
              className="fill-green-600 transition-all duration-100"
            />
          </svg>
        </div>
      )}
    </div>
  );
}
