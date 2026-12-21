import { Flame } from 'lucide-react';
import { HighlightBadgeSvg, StoreHubSvg } from './icons/BrandIcons';
import { BasketIcon } from './icons/MarketIcons';
import { getCategoryName } from '../i18n/format';
import { getDepartmentTheme } from '../styles/departmentThemes';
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

export function DepartmentHeroBanner({
  departmentId,
  language,
  title,
  subtitle,
  categories,
  selectedCategoryId,
  onSelectCategory,
  allLabel,
  spotlight,
}: DepartmentHeroBannerProps) {
  const theme = getDepartmentTheme(departmentId);
  const visibleTiles = categories.slice(0, 7);

  const isSharp = theme.cardVariant === 'technical-sharp';
  const isWarmCraft = theme.cardVariant === 'warm-craft';
  const tileRadius = isSharp ? 'rounded-xl' : isWarmCraft ? 'rounded-[18px]' : 'rounded-2xl';

  return (
    <section
      data-testid={`department-hero-${departmentId}`}
      data-department-personality={theme.personalityName}
      className="space-y-4"
    >
      {/* Department Editorial Header Card backed by curated photographic texture */}
      <div
        style={{ backgroundColor: theme.heroAccentColorHex }}
        className={`relative overflow-hidden px-5 py-5 text-white sm:px-7 sm:py-6 ${theme.heroCardClass}`}
      >
        <img
          src={theme.ambientBackdropImage}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-70"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
        <div
          className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${theme.heroOverlayGradient}`}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-2xl">
          <h1 className="font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
            {title}
          </h1>
          <p className="mt-1 text-xs font-medium leading-relaxed text-white/92 sm:text-sm">
            {subtitle}
          </p>
        </div>
      </div>

      {/* Theme-Matched Subcategory Filter Tiles (44px+ touch targets, anti-cookie-cutter radii) */}
      {visibleTiles.length > 0 && (
        <div
          data-testid="department-pastel-tiles"
          className="grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-2.5 lg:grid-cols-8"
        >
          <button
            type="button"
            onClick={() => onSelectCategory('all')}
            className={`flex min-h-[76px] cursor-pointer flex-col items-center justify-start px-1.5 py-2.5 text-center transition-all active:scale-95 ${tileRadius} ${theme.focusOutlineClass} focus-visible:outline-2 focus-visible:outline-offset-2 ${
              selectedCategoryId === 'all'
                ? `${theme.headerActivePillClass} shadow-xs`
                : `${theme.cardClass} ${theme.textPrimaryClass}`
            }`}
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-2xs ${
                selectedCategoryId === 'all'
                  ? 'bg-white/20 text-white'
                  : `${theme.mediaContainerClass} ${theme.primaryAccentTextClass}`
              }`}
            >
              <StoreHubSvg className="h-4 w-4" />
            </span>
            <span className="mt-1.5 line-clamp-2 text-[11px] font-bold leading-tight">
              {allLabel}
            </span>
          </button>

          {visibleTiles.map((cat) => {
            const isSelected = selectedCategoryId === cat.id;
            const hasImage =
              typeof cat.imageUrl === 'string' &&
              (cat.imageUrl.startsWith('http') ||
                cat.imageUrl.startsWith('data:image') ||
                cat.imageUrl.startsWith('/'));
            const iconText =
              cat.icon &&
              cat.icon.length <= 4 &&
              !cat.icon.startsWith('http') &&
              !/\p{Extended_Pictographic}/u.test(cat.icon)
                ? cat.icon
                : null;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`flex min-h-[76px] cursor-pointer flex-col items-center justify-start px-1.5 py-2.5 text-center transition-all active:scale-95 ${tileRadius} ${theme.focusOutlineClass} focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  isSelected
                    ? `${theme.headerActivePillClass} shadow-xs`
                    : `${theme.cardClass} ${theme.textPrimaryClass}`
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl shadow-2xs ${
                    isSelected
                      ? 'bg-white/95 text-[#1C1C1C]'
                      : `${theme.mediaContainerClass} ${theme.primaryAccentTextClass}`
                  }`}
                >
                  {hasImage ? (
                    <img
                      src={cat.imageUrl}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : iconText ? (
                    <span className="text-xs font-extrabold leading-none">{iconText}</span>
                  ) : (
                    <BasketIcon className="h-4 w-4" />
                  )}
                </span>
                <span className="mt-1.5 line-clamp-2 text-[11px] font-bold leading-tight">
                  {getCategoryName(cat, language)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Single Focal Spotlight Band */}
      {spotlight && (
        <div
          data-testid="department-promo-spotlight"
          style={
            spotlight.variant !== 'flash'
              ? { backgroundColor: theme.heroAccentColorHex }
              : undefined
          }
          className={`flex items-center justify-between gap-3 px-4 py-3 text-white shadow-sm sm:px-5 ${tileRadius} ${
            spotlight.variant === 'flash'
              ? 'bg-gradient-to-r from-[#B3203F] to-[#8F1932]'
              : ''
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
              {spotlight.variant === 'flash' ? (
                <Flame className="h-5 w-5 text-[#E9C46A]" aria-hidden="true" />
              ) : (
                <HighlightBadgeSvg className="h-5 w-5 text-[#E9C46A]" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold tracking-wide text-white/85">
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
            className="min-h-[44px] shrink-0 cursor-pointer rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-[#1C1C1C] shadow-xs transition-transform hover:bg-slate-50 active:scale-95"
          >
            {spotlight.ctaLabel}
          </button>
        </div>
      )}
    </section>
  );
}
