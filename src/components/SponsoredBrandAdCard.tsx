import { useEffect, useMemo, useRef } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { formatIqd, getNameByLang } from '../i18n/format';
import {
  incrementSponsoredAdMetric,
  resolveSponsoredAdProducts,
} from '../services/adRankingService';
import type { Language, Product, SponsoredBrandAd } from '../types/grocery';
import { FastProductImage } from './FastProductImage';
import { resolveProductFallbackPhotoUrl } from '../utils/productFallbackMedia';
import { SponsoredTagSvg } from './icons/BrandIcons';

interface SponsoredBrandAdCardProps {
  ad: SponsoredBrandAd;
  allProducts: Product[];
  language: Language;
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

  // Strictly 3 direct-buy products for the crisp 3-column grid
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
      ? 'سپۆنسەر • Sponsored'
      : language === 'ar'
        ? 'إعلان ممول • Sponsored'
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

  const handleQuickAdd = (product: Product) => {
    void incrementSponsoredAdMetric(ad.id, 'clicks');
    onIncrement(product);
  };

  return (
    <section
      data-testid={`sponsored-brand-ad-${ad.id}`}
      aria-label={`${ad.brandName} Sponsored Showcase`}
      className="my-3.5 w-full rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/75 via-white to-emerald-50/40 p-3 shadow-sm"
    >
      {/* Top Ad Header Row */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-emerald-100 bg-white p-1 shadow-xs">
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
            <p className="flex items-center gap-1 text-[10px] font-semibold text-emerald-700/80">
              <SponsoredTagSvg className="h-3 w-3 shrink-0" />
              <span className="truncate">{sponsoredLabel}</span>
            </p>
            <h3 className="truncate text-xs font-extrabold leading-tight text-slate-900 sm:text-sm">
              {displayHeadline}
            </h3>
          </div>
        </div>

        <button
          type="button"
          data-testid={`sponsored-ad-shop-all-${ad.id}`}
          onClick={handleShopBrandClick}
          className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-xs font-bold text-[#059669] transition hover:text-emerald-800 active:scale-95"
        >
          <span>{shopAllLabel}</span>
          <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
        </button>
      </div>

      {/* 3-Column Direct-Buy Mini Product Cards */}
      {showcaseProducts.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {showcaseProducts.map((product) => {
            const qty = getQuantity(product.id);
            const name = getNameByLang(product, language);
            const fallback = resolveProductFallbackPhotoUrl(product);
            return (
              <div
                key={product.id}
                data-testid={`sponsored-ad-product-${product.id}`}
                className="flex flex-col justify-between rounded-xl border border-slate-100 bg-white p-2 shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    void incrementSponsoredAdMetric(ad.id, 'clicks');
                    onOpenDetail(product);
                  }}
                  aria-label={name}
                  className="mb-1.5 block h-16 w-full sm:h-20"
                >
                  <FastProductImage
                    src={product.imageUrl}
                    fallbackSrc={fallback}
                    alt={name}
                    className="relative h-full w-full overflow-hidden rounded-lg"
                    imgClassName="absolute inset-0 h-full w-full object-contain"
                  />
                </button>

                <div className="mt-auto flex items-center justify-between gap-1">
                  <span
                    dir="ltr"
                    className="truncate text-[11px] font-black leading-none text-red-600 tabular-nums sm:text-xs"
                  >
                    {formatIqd(product.ourPrice, language)}
                  </span>

                  <button
                    type="button"
                    data-testid={`sponsored-ad-add-${product.id}`}
                    onClick={() => handleQuickAdd(product)}
                    aria-label={`Add ${name}`}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#059669] text-white transition hover:bg-emerald-700 active:scale-90"
                  >
                    {qty > 0 ? (
                      <span className="text-[10px] font-black tabular-nums">
                        {qty}
                      </span>
                    ) : (
                      <Plus className="h-3.5 w-3.5 stroke-[2.8]" aria-hidden="true" />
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
