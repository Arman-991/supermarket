import { useCallback, useEffect, useRef, useState } from 'react';
import type { Language, SponsoredBrandAd } from '../../types/grocery';
import { getNextCarouselIndex } from '../../utils/restaurantLogic';

interface RestaurantHeroAdsProps {
  slides: SponsoredBrandAd[];
  language: Language;
  onSelectSlide: (ad: SponsoredBrandAd) => void;
}

function getSlideHeadline(ad: SponsoredBrandAd, language: Language): string {
  if (language === 'ku') return ad.headlineKu || ad.headlineEn;
  if (language === 'ar') return ad.headlineAr || ad.headlineEn;
  return ad.headlineEn;
}

function getSlideTagline(ad: SponsoredBrandAd, language: Language): string {
  if (language === 'ku') return ad.taglineKu || ad.taglineEn;
  if (language === 'ar') return ad.taglineAr || ad.taglineEn;
  return ad.taglineEn;
}

function getSlideBadge(ad: SponsoredBrandAd, language: Language): string {
  if (language === 'ku') return ad.badgeTextKu || ad.badgeTextEn || 'ئۆفەری تایبەت';
  if (language === 'ar') return ad.badgeTextAr || ad.badgeTextEn || 'عرض خاص';
  return ad.badgeTextEn || 'Featured Offer';
}

export function RestaurantHeroAds({
  slides,
  language,
  onSelectSlide,
}: RestaurantHeroAdsProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const pointerStartXRef = useRef<number | null>(null);
  const draggedRef = useRef(false);

  const safeIndex = slides.length > 0 ? activeIndex % slides.length : 0;

  // Auto-advance every 4000ms unless paused by touch/pointer interaction or reduced motion
  useEffect(() => {
    if (slides.length <= 1 || paused) return undefined;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => getNextCarouselIndex(prev, slides.length, 1));
    }, 4000);

    return () => window.clearInterval(timer);
  }, [paused, slides.length]);

  const handleStep = useCallback(
    (delta: number) => {
      setActiveIndex((prev) => getNextCarouselIndex(prev, slides.length, delta));
    },
    [slides.length]
  );

  if (slides.length === 0) {
    return null;
  }

  const activeSlide = slides[safeIndex];
  const isRtl = language === 'ku' || language === 'ar';

  const handlePointerDown = (clientX: number) => {
    setPaused(true);
    pointerStartXRef.current = clientX;
    draggedRef.current = false;
  };

  const handlePointerEnd = (clientX: number) => {
    const startX = pointerStartXRef.current;
    pointerStartXRef.current = null;
    if (startX !== null) {
      const dx = clientX - startX;
      if (Math.abs(dx) >= 36) {
        draggedRef.current = true;
        // Swipe left advances in LTR; swipe right advances in RTL
        const forward = isRtl ? dx > 0 : dx < 0;
        handleStep(forward ? 1 : -1);
      }
    }
    setPaused(false);
  };

  return (
    <section
      data-testid="restaurant-hero-ads"
      aria-label={
        language === 'ku'
          ? 'ئۆفەرە تایبەتەکانی چێشتخانەکان'
          : language === 'ar'
            ? 'عروض المطاعم المميزة'
            : 'Featured Restaurant Offers'
      }
      className="px-3.5 pt-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        className="relative overflow-hidden rounded-[22px] border border-white/[0.09] bg-gradient-to-br from-[#0F2920] via-[#131F1B] to-[#0E1412] shadow-xl shadow-black/40"
        onTouchStart={(e) => handlePointerDown(e.touches[0]?.clientX ?? 0)}
        onTouchEnd={(e) => handlePointerEnd(e.changedTouches[0]?.clientX ?? 0)}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') {
            handlePointerDown(e.clientX);
          }
        }}
        onPointerUp={(e) => {
          if (e.pointerType === 'mouse') {
            handlePointerEnd(e.clientX);
          }
        }}
      >
        <button
          type="button"
          data-testid={`restaurant-hero-slide-${activeSlide.id}`}
          onClick={() => {
            if (draggedRef.current) {
              draggedRef.current = false;
              return;
            }
            onSelectSlide(activeSlide);
          }}
          className="group relative flex h-[152px] w-full cursor-pointer items-stretch justify-between overflow-hidden text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#10B981] sm:h-[172px] lg:h-[190px]"
        >
          {/* Ambient radial emerald glow behind text */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -start-10 -top-12 h-44 w-44 rounded-full bg-[#059669]/25 blur-3xl"
          />

          {/* Start Column: Localized Offer Badge + Bold 2-Line Headline */}
          <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-center pb-7 pt-3 ps-4 pe-2 sm:pb-8 sm:ps-6">
            <div className="mb-1.5 flex items-center gap-2 overflow-hidden">
              <span className="inline-flex shrink-0 whitespace-nowrap items-center rounded-full bg-[#059669]/25 px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#34D399] ring-1 ring-[#10B981]/35">
                {getSlideBadge(activeSlide, language)}
              </span>
              <span className="min-w-0 truncate text-[10.5px] font-semibold text-slate-400">
                {activeSlide.brandName}
              </span>
            </div>

            <h2 className="font-display line-clamp-2 text-[14.5px] font-black leading-snug tracking-[0.01em] text-[#F8FAFC] text-balance sm:text-xl lg:text-2xl">
              {getSlideHeadline(activeSlide, language)}
            </h2>

            {getSlideTagline(activeSlide, language) ? (
              <p className="mt-1 line-clamp-1 text-[11px] font-medium text-[#94A3B8] sm:text-xs">
                {getSlideTagline(activeSlide, language)}
              </p>
            ) : null}
          </div>

          {/* End Column: Appetizing Hero Food Photo with seamless dark gradient fade */}
          <div className="relative h-full w-[42%] shrink-0 overflow-hidden sm:w-[40%] lg:w-[38%]">
            {activeSlide.bannerImageUrl ? (
              <img
                src={activeSlide.bannerImageUrl}
                alt={getSlideHeadline(activeSlide, language)}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[#182620]" />
            )}
            {/* Smooth horizontal scrim blending photo seamlessly into charcoal-emerald banner */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#121D19] via-[#121D19]/35 to-transparent rtl:bg-gradient-to-l"
            />
          </div>
        </button>

        {/* Centered Animated Pill Pagination Dots */}
        {slides.length > 1 && (
          <div
            role="tablist"
            aria-label="Offer slides"
            className="pointer-events-auto absolute inset-x-0 bottom-2 z-20 flex items-center justify-center gap-1.5"
          >
            {slides.map((slide, idx) => {
              const isActive = idx === safeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Slide ${idx + 1}`}
                  data-testid={`restaurant-hero-dot-${idx}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIndex(idx);
                  }}
                  className="flex min-h-[24px] min-w-[20px] items-center justify-center focus-visible:outline-2 focus-visible:outline-[#10B981]"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-300 ${
                      isActive
                        ? 'w-6 bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.6)]'
                        : 'w-1.5 bg-white/30 hover:bg-white/55'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
