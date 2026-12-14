import type { Language } from '../types/grocery';

export interface AppConfig {
  readonly brandName: string;
  readonly logoUrl: string;
  readonly logoTextUrl: string;
  readonly splashPosterUrl: string;
  readonly splashVideoWebmUrl: string;
  readonly splashVideoUrl: string;
  readonly splashVideoFallbackUrl: string;
  readonly defaultLang: Language;
  readonly currency: 'IQD';
  readonly minOrderIqd: number;
  readonly deliveryPromiseMinutes: number;
  readonly defaultCityId: string;
  readonly defaultZoneId: string;
  readonly supportWhatsappPhone: string;
  readonly installVideoUrl: string;
  readonly requireSmsOtp: boolean;
}

export const APP_CONFIG: AppConfig = {
  brandName: 'Suppermart',
  logoUrl: '/logo-icon.png',
  logoTextUrl: '/logo-text.png',
  splashPosterUrl: '/assets/splash-poster.webp',
  splashVideoWebmUrl: '/splash.mp4',
  splashVideoUrl: '/splash.mp4',
  splashVideoFallbackUrl: '/assets/aistudio/splash_3_492e9c4c.mp4',
  defaultLang: 'ku',
  currency: 'IQD',
  minOrderIqd: 10000,
  deliveryPromiseMinutes: 45,
  defaultCityId: 'erbil',
  defaultZoneId: 'erbil-center',
  supportWhatsappPhone: '9647507442404',
  installVideoUrl: '',
  requireSmsOtp: false,
} as const;
