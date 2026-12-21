import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { useFlyToBasket } from '../context/FlyToBasketContext';
import { formatIqd, getNameByLang } from '../i18n/format';
import {
  incrementSponsoredAdMetric,
  resolveSponsoredAdProducts,
} from '../services/adRankingService';
import type {
  DepartmentId,
  Language,
  Product,
  SponsoredBrandAd,
} from '../types/grocery';
import { FastProductImage } from './FastProductImage';
import { resolveProductFallbackPhotoUrl } from '../utils/productFallbackMedia';
import { SponsoredTagSvg } from './icons/BrandIcons';

interface SponsoredBrandAdCardProps {
  ad: SponsoredBrandAd;
  allProducts: Product[];
  language: Language;
  departmentId?: DepartmentId;
  getQuantity: (productId: string) => number;
  onIncrement: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
  onShopBrand: (ad: SponsoredBrandAd, products: Product[]) => void;
}

export function SponsoredBrandAdCard({
  ad,
  allProducts,
  language,
  getQuantity,
  onIncrement,
  onOpenDetail,
  onShopBrand,
}: SponsoredBrandAdCardProps) {
  const impressionSentRef = useRef(false);
  const { triggerFly } = useFlyToBasket();

  // Strictly 3 direct-buy slightly lifted white mini product cards inside the colorful flyer spread
  const showcaseProducts = useMemo(
    () => resolveSponsoredAdProducts(ad, allProducts, 3),
    [ad, allProducts]
  );

  useEffect(() => {
    if (impressionSentRef.current) return;
    impressionSentRef.current = true;
    void incrementSponsoredAdMetric(ad.id, 'impressions');
  }, [ad.id]);

  const rawHeadline =
    language === 'ku'
      ? ad.headlineKu || ad.headlineEn
      : language === 'ar'
        ? ad.headlineAr || ad.headlineEn
        : ad.headlineEn;

  const displayHeadline = rawHeadline
    .toLowerCase()
    .includes(ad.brandName.trim().toLowerCase())
    ? rawHeadline
    : `${rawHeadline} • ${ad.brandName}`;

  const sponsoredLabel =
    language === 'ku'
      ? 'Sponsored • سپۆنسەر'
      : language === 'ar'
        ? 'Sponsored • إعلان ممول'
        : 'Sponsored • سپۆنسەر';

  const shopAllLabel =
    language === 'ku'
      ? 'بینینی هەموو'
      : language === 'ar'
        ? 'تسوّق الكل'
        : 'Shop All';

  const handleShopBrandClick = () => {
    void incrementSponsoredAdMetric(ad.id, 'clicks');
    onShopBrand(ad, showcaseProducts);
  };

  const handleQuickAdd = (
    product: Product,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.stopPropagation();
    void incrementSponsoredAdMetric(ad.id, 'clicks');
    onIncrement(product);
    const fallback = resolveProductFallbackPhotoUrl(product);
    triggerFly(event.currentTarget, product.imageUrl?.trim() || fallback);
  };

  return (
    <section
      data-testid={`sponsored-brand-ad-${ad.id}`}
      aria-label={`${ad.brandName} Sponsored Showcase`}
      className="relative z-10 my-4 w-full overflow-hidden rounded-[24px] bg-gradient-to-br from-[#086A48] via-[#0B875B] to-[#D97706] p-3.5 shadow-lg ring-1 ring-white/25"
    >
      {/* Layered Curved SVG Brochure Wave Ribbons */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <svg
          viewBox="0 0 420 260"
          preserveAspectRatio="none"
          className="h-full w-full"
        >
          <path
            d="M0,132 C85,92 185,158 295,104 C350,78 390,68 420,76 L420,260 L0,260 Z"
            fill="#F59E0B"
            opacity="0.34"
          />
          <path
            d="M0,174 C105,134 215,196 330,142 C372,122 400,114 420,120 L420,260 L0,260 Z"
            fill="#FEF3C7"
            opacity="0.22"
          />
          <circle cx="382" cy="24" r="56" fill="#FFFFFF" opacity="0.10" />
          <circle cx="34" cy="240" r="68" fill="#064E3B" opacity="0.22" />
        </svg>
      </div>

      {/* Flyer Header Row */}
      <div className="relative z-10 mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {/* Crisp White Square Brand Logo Badge */}
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5 shadow-md ring-1 ring-white/90">
            <img
              src={ad.logoUrl || '/logo-icon.png'}
              alt={ad.brandName}
              loading="lazy"
              className="h-full w-full object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/logo-icon.png';
              }}
            />
          </div>

          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[9.5px] font-extrabold tracking-wide text-[#FEF08A]">
              <SponsoredTagSvg className="h-3 w-3 shrink-0" />
              <span className="truncate">{sponsoredLabel}</span>
            </p>
            <h3 className="truncate font-display text-[13px] font-black leading-tight text-white drop-shadow-2xs sm:text-sm">
              {displayHeadline}
            </h3>
          </div>
        </div>

        <button
          type="button"
          data-testid={`sponsored-ad-shop-all-${ad.id}`}
          onClick={handleShopBrandClick}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-white px-3 text-[11px] font-black text-[#086A48] shadow-sm transition hover:bg-[#FEF3C7] active:scale-95"
        >
          <span>{shopAllLabel}</span>
          <ArrowRight
            className="h-3.5 w-3.5 rtl:rotate-180"
            aria-hidden="true"
          />
        </button>
      </div>

      {/* 3 Slightly Lifted White Direct-Buy Product Cards */}
      {showcaseProducts.length > 0 && (
        <div className="relative z-10 grid grid-cols-3 gap-2">
          {showcaseProducts.map((product, idx) => {
            const qty = getQuantity(product.id);
            const name = getNameByLang(product, language);
            const fallback = resolveProductFallbackPhotoUrl(product);
            const liftClass =
              idx === 0
                ? '-rotate-[1.2deg] hover:rotate-0'
                : idx === 2
                  ? 'rotate-[1.2deg] hover:rotate-0'
                  : '-translate-y-1 hover:translate-y-0';

            return (
              <div
                key={product.id}
                data-testid={`sponsored-ad-product-${product.id}`}
                className={`flex flex-col justify-between rounded-[16px] border border-white/95 bg-white p-1.5 shadow-[0_8px_18px_rgba(6,44,30,0.22)] transition-transform duration-200 ${liftClass}`}
              >
                <button
                  type="button"
                  onClick={() => {
                    void incrementSponsoredAdMetric(ad.id, 'clicks');
                    onOpenDetail(product);
                  }}
                  aria-label={name}
                  className="mb-1 block aspect-[4/4.05] w-full overflow-hidden rounded-[12px] bg-[#F8FAF8] p-1"
                >
                  <FastProductImage
                    src={product.imageUrl}
                    fallbackSrc={fallback}
                    alt={name}
                    className="relative h-full w-full overflow-hidden rounded-[9px] bg-white"
                    imgClassName="absolute inset-0 h-full w-full object-cover object-center"
                  />
                </button>

                <p className="mb-1 line-clamp-1 px-0.5 text-[10px] font-bold leading-tight text-[#1C1C1C]">
                  {name}
                </p>

                <div className="mt-auto flex items-center justify-between gap-1 px-0.5">
                  <span
                    dir="ltr"
                    className="truncate font-display text-[10.5px] font-black leading-none text-[#C81E3A] tabular-nums sm:text-[11.5px]"
                  >
                    {formatIqd(product.ourPrice, language)}
                  </span>

                  <button
                    type="button"
                    data-testid={`sponsored-ad-add-${product.id}`}
                    onClick={(ev) => handleQuickAdd(product, ev)}
                    aria-label={`Add ${name}`}
                    className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#0B875B] text-white shadow-sm transition-transform hover:bg-[#096E4A] active:scale-90"
                  >
                    {qty > 0 ? (
                      <span className="text-[10.5px] font-black tabular-nums">
                        {qty}
                      </span>
                    ) : (
                      <Plus className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
