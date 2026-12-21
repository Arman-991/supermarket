import { Briefcase } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { getDeliveryHoursByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type { Language, StoreSettings } from '../types/grocery';
import { navigateAppRoute } from '../utils/secretAdminUnlock';
import { BrandWordmarkLogo } from './BrandWordmarkLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface FooterProps {
  t: TranslationDictionary;
  language: Language;
  settings: StoreSettings;
}

export function Footer({ t, language, settings }: FooterProps) {
  const trimmedStoreName = settings.storeName.trim();
  const isLegacyOrDefaultBrand =
    !trimmedStoreName ||
    trimmedStoreName.toLowerCase() === 'bazar fresh' ||
    trimmedStoreName.toLowerCase() === 'snap market' ||
    trimmedStoreName.toLowerCase() === APP_CONFIG.brandName.toLowerCase() ||
    trimmedStoreName === 'بازار فريش' ||
    trimmedStoreName === 'بازاڕ فرێش';
  const brandLabel = isLegacyOrDefaultBrand
    ? APP_CONFIG.brandName
    : trimmedStoreName;
  const rawLogo = settings.logoUrl?.trim();
  const brandLogo =
    rawLogo && !rawLogo.includes('snap-logo') ? rawLogo : APP_CONFIG.logoUrl;
  const partnerPortalLabel =
    language === 'ku'
      ? 'پۆرتاڵی هاوبەشەکان'
      : language === 'ar'
        ? 'بوابة الشركاء'
        : 'Partner Portal';

  return (
    <footer className="mt-10 w-full border-t border-gray-200/80 bg-white py-6 sm:py-8">
      <div className="mx-auto w-full max-w-[1400px] space-y-4 px-3 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <img
                src={brandLogo}
                alt={brandLabel}
                className="h-8 w-8 shrink-0 rounded-lg bg-[#0B8B4E] object-cover shadow-2xs"
              />
              <BrandWordmarkLogo
                heightClassName="h-7 sm:h-8"
                fallbackClassName="text-[#141A15]"
              />
            </div>
            <p className="text-xs leading-relaxed text-gray-500">
              {t.footer.tagline}
            </p>
            <p className="text-[11px] font-medium text-gray-500">
              {t.storefront.deliveryHoursLabel}:{' '}
              {getDeliveryHoursByLang(settings.deliveryHoursText, language)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              data-testid="footer-partner-portal-link"
              onClick={() => navigateAppRoute('/investor')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-gray-200 bg-[#F8FAFC] px-3.5 text-xs font-bold text-[#2E6F40] transition hover:border-[#2E6F40]/40 hover:bg-[#F0FDF4]"
            >
              <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{partnerPortalLabel}</span>
            </button>
            <PWAInstallButton t={t} />
          </div>
        </div>

        <p className="border-t border-gray-100 pt-3 text-[11px] text-gray-400">
          {t.footer.copyright}
        </p>
      </div>
    </footer>
  );
}
