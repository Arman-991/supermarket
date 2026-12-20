import type { MouseEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import { formatIqd } from '../../i18n/format';
import type { Language, Product } from '../../types/grocery';
import { getDishDiscountPercent } from '../../utils/restaurantLogic';
import { RollingCounter } from '../ui/TactileControls';

interface RestaurantFoodCardProps {
  dish: Product;
  quantity: number;
  language: Language;
  onOpenDetail: (dish: Product) => void;
  onQuickAdd: (dish: Product) => void;
  onDecrement: (dish: Product) => void;
}

function getDishName(dish: Product, language: Language): string {
  if (language === 'ku') return dish.nameKu || dish.nameEn;
  if (language === 'ar') return dish.nameAr || dish.nameEn;
  return dish.nameEn;
}

export function RestaurantFoodCard({
  dish,
  quantity,
  language,
  onOpenDetail,
  onQuickAdd,
  onDecrement,
}: RestaurantFoodCardProps) {
  const name = getDishName(dish, language);
  const discountPct = getDishDiscountPercent(dish);
  const refPrice = Math.max(
    Number(dish.otherShopPrice || 0),
    Number(dish.marketPrice || 0)
  );
  const hasDiscount = discountPct >= 5 && refPrice > dish.ourPrice;
  const featuredLabel =
    language === 'ku'
      ? 'پێشنیارکراو'
      : language === 'ar'
        ? 'مميز'
        : 'Featured';

  const handleQuickAdd = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onQuickAdd(dish);
  };

  const handleDecrement = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onDecrement(dish);
  };

  return (
    <article
      data-testid={`restaurant-dish-card-${dish.id}`}
      onClick={() => onOpenDetail(dish)}
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-[20px] border border-white/[0.08] bg-[#141A18] p-1.5 transition-transform duration-150 active:scale-[0.98]"
    >
      {/* GIANT Edge-to-Edge Appetizing Dish Photo (Concentric inner radius: 20 - 6 = 14px -> 15px) */}
      <div className="relative aspect-[4/4.2] w-full overflow-hidden rounded-[15px] bg-[#1B2320]">
        {dish.imageUrl ? (
          <img
            src={dish.imageUrl}
            alt={name}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1C2824] to-[#0E1412] text-xs font-bold text-slate-400">
            {name}
          </div>
        )}

        {/* Subtle bottom vignette so emerald quick-add button pops cleanly */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 via-black/15 to-transparent"
        />

        {/* Optional Tiny Top-Start Translucent Badge ONLY if discounted or featured */}
        {hasDiscount ? (
          <span
            dir="ltr"
            className="pointer-events-none absolute start-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[10.5px] font-extrabold text-[#F87171] backdrop-blur-md ring-1 ring-white/10 tabular-nums"
          >
            -{discountPct}%
          </span>
        ) : dish.isSponsored ? (
          <span className="pointer-events-none absolute start-2 top-2 rounded-full bg-[#059669]/85 px-2 py-0.5 text-[10px] font-extrabold text-white backdrop-blur-md">
            {featuredLabel}
          </span>
        ) : null}

        {/* Tactile Emerald Quick-Add Button or Compact Dark-Emerald Stepper */}
        <div className="absolute bottom-2 end-2 z-10">
          {quantity > 0 ? (
            <div
              data-testid={`restaurant-dish-stepper-${dish.id}`}
              onClick={(e) => e.stopPropagation()}
              className="flex h-9 items-center gap-0.5 rounded-full border border-[#10B981]/50 bg-[#059669] px-0.5 text-white shadow-lg shadow-black/50"
            >
              <button
                type="button"
                onClick={handleDecrement}
                aria-label={`Decrease quantity for ${name}`}
                className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15 active:scale-90 focus-visible:outline-2 focus-visible:outline-white"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span
                data-testid={`restaurant-dish-qty-${dish.id}`}
                className="min-w-[18px] text-center text-xs font-black tabular-nums"
              >
                <RollingCounter value={quantity} />
              </span>
              <button
                type="button"
                data-testid={`restaurant-dish-add-${dish.id}`}
                onClick={handleQuickAdd}
                aria-label={`Increase quantity for ${name}`}
                className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15 active:scale-90 focus-visible:outline-2 focus-visible:outline-white"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid={`restaurant-dish-add-${dish.id}`}
              onClick={handleQuickAdd}
              aria-label={`Add ${name}`}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#059669] text-white shadow-lg shadow-black/50 ring-1 ring-white/20 transition-all duration-150 hover:bg-[#10B981] active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
            >
              <Plus className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Ultra-Clean Small Minimal Text Footer: ONLY Dish Name + Price */}
      <div className="px-1.5 pb-1 pt-2">
        <button
          type="button"
          onClick={() => onOpenDetail(dish)}
          className="block w-full truncate text-start text-[12.5px] font-bold leading-tight tracking-[0.01em] text-slate-100 focus-visible:outline-none sm:text-[13px]"
        >
          {name}
        </button>

        <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
          <span
            className={`text-[12px] font-extrabold sm:text-[13px] ${
              hasDiscount ? 'text-[#F87171]' : 'text-[#34D399]'
            }`}
          >
            {formatIqd(dish.ourPrice, language)}
          </span>
          {hasDiscount && (
            <span className="truncate text-[10px] font-medium text-slate-500 line-through">
              {formatIqd(refPrice, language)}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
