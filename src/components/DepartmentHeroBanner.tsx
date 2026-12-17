import { Flame, Search, Sparkles, X } from 'lucide-react';
import { getCategoryName } from '../i18n/format';
import type { Category, DepartmentId, Language } from '../types/grocery';

export interface DepartmentHeroBannerProps {
  departmentId: DepartmentId;
  language: Language;
  title: string;
  subtitle: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  clearSearchLabel: string;
  categories: Category[];
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  allLabel: string;
  spotlight?: {
    variant: 'flash' | 'showcase';
    kicker: string;
    headline: string;
    ctaLabel: string;
    onCtaClick: () => void;
  } | null;
}

const HERO_THEME: Record<
  DepartmentId,
  {
    bgImage: string;
    fallbackGradient: string;
    overlayGradient: string;
    accentRing: string;
  }
> = {
  grocery: {
    bgImage: '/backgrounds/bg-grocery.webp',
    fallbackGradient: 'from-[#059669] via-[#047857] to-[#065F46]',
    overlayGradient: 'from-[#065F46]/90 via-[#059669]/75 to-[#047857]/60',
    accentRing: 'focus-within:ring-emerald-500/30 focus-within:border-emerald-500',
  },
  'food-restaurants': {
    bgImage: '/backgrounds/bg-food.webp',
    fallbackGradient: 'from-[#EA580C] via-[#C2410C] to-[#9A3412]',
    overlayGradient: 'from-[#9A3412]/90 via-[#EA580C]/75 to-[#C2410C]/60',
    accentRing: 'focus-within:ring-orange-500/30 focus-within:border-orange-500',
  },
  clothes: {
    bgImage: '/backgrounds/bg-clothes.webp',
    fallbackGradient: 'from-[#1E293B] via-[#334155] to-[#0F172A]',
    overlayGradient: 'from-[#0F172A]/90 via-[#1E293B]/75 to-[#334155]/60',
    accentRing: 'focus-within:ring-slate-500/30 focus-within:border-slate-500',
  },
  cosmetics: {
    bgImage: '/backgrounds/bg-cosmetics.webp',
    fallbackGradient: 'from-[#9D174D] via-[#BE185D] to-[#831843]',
    overlayGradient: 'from-[#831843]/90 via-[#9D174D]/75 to-[#BE185D]/60',
    accentRing: 'focus-within:ring-pink-500/30 focus-within:border-pink-500',
  },
  home: {
    bgImage: '/backgrounds/bg-home.webp',
    fallbackGradient: 'from-[#78350F] via-[#92400E] to-[#451A03]',
    overlayGradient: 'from-[#451A03]/90 via-[#78350F]/75 to-[#92400E]/60',
    accentRing: 'focus-within:ring-amber-600/30 focus-within:border-amber-600',
  },
  electronics: {
    bgImage: '/backgrounds/bg-electronics.webp',
    fallbackGradient: 'from-[#0F172A] via-[#1E3A8A] to-[#020617]',
    overlayGradient: 'from-[#020617]/92 via-[#0F172A]/78 to-[#1E3A8A]/65',
    accentRing: 'focus-within:ring-blue-500/30 focus-within:border-blue-500',
  },
  pharmacy: {
    bgImage: '/backgrounds/bg-grocery.webp',
    fallbackGradient: 'from-[#0D9488] via-[#0F766E] to-[#115E59]',
    overlayGradient: 'from-[#115E59]/90 via-[#0D9488]/75 to-[#0F766E]/60',
    accentRing: 'focus-within:ring-teal-500/30 focus-within:border-teal-500',
  },
  'flowers-gifts': {
    bgImage: '/backgrounds/bg-cosmetics.webp',
    fallbackGradient: 'from-[#BE123C] via-[#9F1239] to-[#881337]',
    overlayGradient: 'from-[#881337]/90 via-[#BE123C]/75 to-[#9F1239]/60',
    accentRing: 'focus-within:ring-rose-500/30 focus-within:border-rose-500',
  },
  'sweets-nuts': {
    bgImage: '/backgrounds/bg-food.webp',
    fallbackGradient: 'from-[#B45309] via-[#92400E] to-[#78350F]',
    overlayGradient: 'from-[#78350F]/90 via-[#B45309]/75 to-[#92400E]/60',
    accentRing: 'focus-within:ring-amber-500/30 focus-within:border-amber-500',
  },
  'baby-toys': {
    bgImage: '/backgrounds/bg-grocery.webp',
    fallbackGradient: 'from-[#0284C7] via-[#0369A1] to-[#075985]',
    overlayGradient: 'from-[#075985]/90 via-[#0284C7]/75 to-[#0369A1]/60',
    accentRing: 'focus-within:ring-sky-500/30 focus-within:border-sky-500',
  },
  'pet-shop': {
    bgImage: '/backgrounds/bg-grocery.webp',
    fallbackGradient: 'from-[#15803D] via-[#166534] to-[#14532D]',
    overlayGradient: 'from-[#14532D]/90 via-[#15803D]/75 to-[#166534]/60',
    accentRing: 'focus-within:ring-emerald-500/30 focus-within:border-emerald-500',
  },
  'mobile-cards': {
    bgImage: '/backgrounds/bg-electronics.webp',
    fallbackGradient: 'from-[#1D4ED8] via-[#1E40AF] to-[#1E3A8A]',
    overlayGradient: 'from-[#1E3A8A]/90 via-[#1D4ED8]/75 to-[#1E40AF]/60',
    accentRing: 'focus-within:ring-blue-500/30 focus-within:border-blue-500',
  },
};

const PASTEL_TILE_PALETTE = [
  { bg: 'bg-[#E6F9F0]', text: 'text-[#065F46]', activeRing: 'ring-emerald-600' },
  { bg: 'bg-[#FFE4E6]', text: 'text-[#9F1239]', activeRing: 'ring-rose-500' },
  { bg: 'bg-[#FEF3C7]', text: 'text-[#92400E]', activeRing: 'ring-amber-500' },
  { bg: 'bg-[#E0F2FE]', text: 'text-[#075985]', activeRing: 'ring-sky-500' },
];

export function DepartmentHeroBanner({
  departmentId,
  language,
  title,
  subtitle,
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  clearSearchLabel,
  categories,
  selectedCategoryId,
  onSelectCategory,
  allLabel,
  spotlight,
}: DepartmentHeroBannerProps) {
  const theme = HERO_THEME[departmentId] ?? HERO_THEME.grocery;
  const visibleTiles = categories.slice(0, 7);

  return (
    <section
      data-testid={`department-hero-${departmentId}`}
      className="space-y-4"
    >
      {/* Compact Curved Hero Banner with Background Image + Smooth Gradient Overlay */}
      <div className="relative">
        <div
          className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${theme.fallbackGradient} px-5 pb-10 pt-5 text-white shadow-sm sm:px-7 sm:pb-11 sm:pt-6`}
        >
          <img
            src={theme.bgImage}
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="async"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 mix-blend-luminosity"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
          <div
            className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${theme.overlayGradient}`}
            aria-hidden="true"
          />

          <div className="relative z-10 max-w-2xl">
            <h1 className="font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              {title}
            </h1>
            <p className="mt-1 text-xs font-medium leading-relaxed text-white/90 sm:text-sm">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Overlapping Pure-White Floating Search Bar (-mt-6 shadow-md rounded-2xl) */}
        <div className="relative z-20 mx-3 -mt-6 sm:mx-5">
          <div
            className={`relative flex items-center rounded-2xl border border-slate-200/80 bg-white shadow-md transition-all ring-2 ring-transparent ${theme.accentRing}`}
          >
            <Search
              className="pointer-events-none absolute start-4 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="department-floating-search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-12 w-full rounded-2xl bg-transparent ps-11 pe-10 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label={clearSearchLabel}
                className="absolute end-2 flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4-Column Soft Pastel Subcategory Tiles */}
      {visibleTiles.length > 0 && (
        <div
          data-testid="department-pastel-tiles"
          className="grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-2.5 lg:grid-cols-8"
        >
          <button
            type="button"
            onClick={() => onSelectCategory('all')}
            className={`flex flex-col items-center justify-start rounded-2xl bg-[#E6F9F0] px-1.5 py-2.5 text-center transition-all active:scale-95 ${
              selectedCategoryId === 'all'
                ? 'ring-2 ring-emerald-600 shadow-xs'
                : 'hover:brightness-95'
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-base shadow-2xs">
              ✨
            </span>
            <span className="mt-1.5 line-clamp-2 text-[11px] font-bold leading-tight text-[#065F46]">
              {allLabel}
            </span>
          </button>

          {visibleTiles.map((cat, idx) => {
            const palette = PASTEL_TILE_PALETTE[(idx + 1) % PASTEL_TILE_PALETTE.length];
            const isSelected = selectedCategoryId === cat.id;
            const hasImage =
              typeof cat.imageUrl === 'string' &&
              (cat.imageUrl.startsWith('http') ||
                cat.imageUrl.startsWith('data:image') ||
                cat.imageUrl.startsWith('/'));
            const iconText =
              cat.icon && cat.icon.length <= 4 && !cat.icon.startsWith('http')
                ? cat.icon
                : '🛒';

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`flex flex-col items-center justify-start rounded-2xl ${palette.bg} px-1.5 py-2.5 text-center transition-all active:scale-95 ${
                  isSelected
                    ? `ring-2 ${palette.activeRing} shadow-xs`
                    : 'hover:brightness-95'
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/85 shadow-2xs">
                  {hasImage ? (
                    <img
                      src={cat.imageUrl}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-base leading-none">{iconText}</span>
                  )}
                </span>
                <span className={`mt-1.5 line-clamp-2 text-[11px] font-bold leading-tight ${palette.text}`}>
                  {getCategoryName(cat, language)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Single Focal Promo Spotlight Band (Coral Red Flash Deals or Midnight Navy Showcase) */}
      {spotlight && (
        <div
          data-testid="department-promo-spotlight"
          className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-white shadow-sm sm:px-5 ${
            spotlight.variant === 'flash'
              ? 'bg-gradient-to-r from-[#EF4454] to-[#E11D48]'
              : 'bg-gradient-to-r from-[#0F172A] to-[#1E293B]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
              {spotlight.variant === 'flash' ? (
                <Flame className="h-5 w-5 text-amber-200" aria-hidden="true" />
              ) : (
                <Sparkles className="h-5 w-5 text-emerald-300" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                {spotlight.kicker}
              </p>
              <p className="line-clamp-2 font-display text-sm font-extrabold leading-snug sm:text-base">
                {spotlight.headline}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={spotlight.onCtaClick}
            className="shrink-0 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-slate-900 shadow-xs transition-transform hover:bg-slate-50 active:scale-95"
          >
            {spotlight.ctaLabel}
          </button>
        </div>
      )}
    </section>
  );
}
