import { useEffect, useRef, type MouseEvent } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { formatIqd } from '../../i18n/format';
import { incrementSponsoredAdMetric } from '../../services/adRankingService';
import type { Language, Product, SponsoredBrandAd } from '../../types/grocery';

interface RestaurantSponsoredAdCardProps {
  ad: SponsoredBrandAd;
  dishes: Product[];
  language: Language;
  getQuantity: (productId: string) => number;
  onQuickAdd: (dish: Product) => void;
  onOpenDish: (dish: Product) => void;
  onFilterRestaurant: (ad: SponsoredBrandAd) => void;
}

function getHeadline(ad: SponsoredBrandAd, language: Language): string {
  if (language === 'ku') return ad.headlineKu || ad.headlineEn;
  if (language === 'ar') return ad.headlineAr || ad.headlineEn;
  return ad.headlineEn;
}

function getDishName(dish: Product, language: Language): string {
  if (language === 'ku') return dish.nameKu || dish.nameEn;
  if (language === 'ar') return dish.nameAr || dish.nameEn;
  return dish.nameEn;
}

export function RestaurantSponsoredAdCard({
  ad,
  dishes,
  language,
  getQuantity,
  onQuickAdd,
  onOpenDish,
  onFilterRestaurant,
}: RestaurantSponsoredAdCardProps) {
  const impressionTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (impressionTrackedRef.current === ad.id) return;
    impressionTrackedRef.current = ad.id;
    void incrementSponsoredAdMetric(ad.id, 'impressions');
  }, [ad.id]);

  const featuredThree = dishes.slice(0, 3);
  if (featuredThree.length === 0) {
    return null;
  }

  const sponsoredLabel =
    language === 'ku'
      ? 'سپۆنسەر · Sponsored'
      : language === 'ar'
        ? 'إعلان ممول · Sponsored'
        : 'Sponsored · سپۆنسەر';

  const menuLabel =
    language === 'ku'
      ? 'مێنوو'
      : language === 'ar'
        ? 'القائمة'
        : 'Menu';

  const handleMenuClick = () => {
    void incrementSponsoredAdMetric(ad.id, 'clicks');
    onFilterRestaurant(ad);
  };

  const handleMiniAdd = (e: MouseEvent<HTMLButtonElement>, dish: Product) => {
    e.stopPropagation();
    void incrementSponsoredAdMetric(ad.id, 'clicks');
    onQuickAdd(dish);
  };

  return (
    <section
      data-testid={`restaurant-sponsored-ad-${ad.id}`}
      aria-label={ad.brandName}
      className="mx-3.5 my-4 rounded-[22px] border border-emerald-500/30 bg-gradient-to-br from-[#16241F] via-[#121917] to-[#1A1D18] p-3 shadow-xl shadow-black/40"
    >
      {/* Header Row */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-white/10 p-1">
            {ad.logoUrl ? (
              <img
                src={ad.logoUrl}
                alt={ad.brandName}
                referrerPolicy="no-referrer"
                className="h-full w-full rounded-full object-contain"
              />
            ) : (
              <span className="text-xs font-black text-[#34D399]">
                {ad.brandName.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold tracking-wide text-emerald-400">
              {sponsoredLabel}
            </p>
            <h3 className="truncate text-xs font-extrabold text-white sm:text-sm">
              {getHeadline(ad, language)}
            </h3>
          </div>
        </div>

        <button
          type="button"
          data-testid={`restaurant-sponsored-menu-btn-${ad.id}`}
          onClick={handleMenuClick}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-3 text-xs font-bold text-emerald-400 ring-1 ring-emerald-500/30 transition-colors hover:bg-emerald-500/25 hover:text-emerald-300"
        >
          <span>{menuLabel}</span>
          <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
        </button>
      </div>

      {/* 3-Column Direct-Buy Mini Dish Row */}
      <div className="grid grid-cols-3 gap-2">
        {featuredThree.map((dish) => {
          const qty = getQuantity(dish.id);
          const dishName = getDishName(dish, language);
          return (
            <div
              key={dish.id}
              data-testid={`restaurant-sponsored-mini-${dish.id}`}
              onClick={() => {
                void incrementSponsoredAdMetric(ad.id, 'clicks');
                onOpenDish(dish);
              }}
              className="group cursor-pointer overflow-hidden rounded-[14px] border border-white/[0.07] bg-[#0E1311] p-1.5 transition-transform duration-150 active:scale-[0.98]"
            >
              <div className="relative aspect-square w-full overflow-hidden rounded-[10px] bg-[#18201D]">
                {dish.imageUrl ? (
                  <img
                    src={dish.imageUrl}
                    alt={dishName}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : null}

                <button
                  type="button"
                  data-testid={`restaurant-sponsored-add-${dish.id}`}
                  onClick={(e) => handleMiniAdd(e, dish)}
                  aria-label={`Add ${dishName}`}
                  className="absolute bottom-1.5 end-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#059669] text-xs font-black text-white shadow-md shadow-black/50 ring-1 ring-white/20 transition-all hover:bg-[#10B981] active:scale-90"
                >
                  {qty > 0 ? (
                    <span className="tabular-nums">{qty}</span>
                  ) : (
                    <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                  )}
                </button>
              </div>

              <div className="px-0.5 pt-1.5">
                <p className="truncate text-[11px] font-bold leading-tight text-slate-100">
                  {dishName}
                </p>
                <p className="mt-0.5 text-[11px] font-extrabold text-emerald-400 tabular-nums">
                  {formatIqd(dish.ourPrice, language)}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
