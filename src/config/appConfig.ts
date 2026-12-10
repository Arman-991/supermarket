import type { Language } from '../types/grocery';

export interface AppConfig {
  readonly brandName: string;
  readonly logoUrl: string;
  readonly splashVideoUrl: string;
  readonly defaultLang: Language;
  readonly currency: 'IQD';
  readonly minOrderIqd: number;
  readonly deliveryPromiseMinutes: number;
  readonly defaultCityId: string;
  readonly defaultZoneId: string;
  readonly supportWhatsappPhone: string;
}

export const APP_CONFIG: AppConfig = {
  brandName: 'Snap Market',
  logoUrl: '/assets/aistudio/Gemini_Generated_Image_x3vs0qx3vs0qx3vs_126f9797.jpeg',
  splashVideoUrl: '/assets/aistudio/splash_03d8971e.mp4',
  defaultLang: 'ku',
  currency: 'IQD',
  minOrderIqd: 10000,
  deliveryPromiseMinutes: 45,
  defaultCityId: 'erbil',
  defaultZoneId: 'erbil-center',
  supportWhatsappPhone: '9647507442404',
} as const;
