import { APP_CONFIG } from '../config/appConfig';
import { normalizeDigits, normalizeIraqiPhone } from './supermarketLogic';
import type { Language, UserProfile } from '../types/grocery';

export const OTP_EXPIRY_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SEC = 60;
export const SUPPERMART_CUSTOMER_PROFILE_KEY = 'suppermart_customer_profile';

export const IRAQI_MOBILE_PREFIXES = [
  '0750',
  '0751',
  '0752',
  '0770',
  '0771',
  '0772',
  '0773',
  '0774',
  '0775',
  '0780',
  '0781',
  '0782',
  '0783',
  '0784',
  '0785',
  '0790',
] as const;

export interface NormalizedWhatsAppPhone {
  valid: boolean;
  /** E.164 format required for WhatsApp OTP & Firestore otpVerifications/{phone}: +9647XXXXXXXXX */
  e164: string;
  /** 13-digit format used across existing orders & users collections: 9647XXXXXXXXX */
  phoneNormalized: string;
  /** Local Iraqi display format: 0750 123 4567 */
  phoneDisplay: string;
  /** Formatted international WhatsApp display: +964 750 123 4567 */
  formattedE164: string;
}

/**
 * Normalizes and validates Iraqi mobile numbers (0750, 0751, 0770, 0771, 0772,
 * 0780, 0781, 0782, 0790, or +9647XXXXXXXXX) into canonical E.164 (+9647XXXXXXXXX).
 */
export function normalizeIraqiWhatsAppPhone(rawInput: string): NormalizedWhatsAppPhone {
  const cleaned = normalizeDigits(rawInput || '').trim();
  const base = normalizeIraqiPhone(cleaned);
  if (!base.valid || !/^9647[0-9]{9}$/.test(base.phoneNormalized)) {
    return {
      valid: false,
      e164: '',
      phoneNormalized: '',
      phoneDisplay: cleaned,
      formattedE164: cleaned,
    };
  }

  const subscriber = base.phoneNormalized.slice(3); // 7XXXXXXXXX (10 digits)
  const e164 = `+${base.phoneNormalized}`;
  const formattedE164 = `+964 ${subscriber.slice(0, 3)} ${subscriber.slice(3, 6)} ${subscriber.slice(6)}`;

  return {
    valid: true,
    e164,
    phoneNormalized: base.phoneNormalized,
    phoneDisplay: base.phoneDisplay,
    formattedE164,
  };
}

/**
 * Returns true if the phone number must complete WhatsApp OTP verification before saving.
 * Already-verified profiles whose normalized phone has not changed skip OTP immediately.
 */
export function shouldRequireWhatsAppOtp(
  profile: Pick<UserProfile, 'whatsappVerified' | 'phoneNormalized' | 'phoneDisplay' | 'phone'> | null | undefined,
  candidatePhoneInput: string
): boolean {
  const candidate = normalizeIraqiWhatsAppPhone(candidatePhoneInput);
  if (!candidate.valid) return true;
  if (!profile?.whatsappVerified) return true;

  const savedRaw = profile.phoneNormalized || profile.phoneDisplay || profile.phone || '';
  const saved = normalizeIraqiWhatsAppPhone(savedRaw);
  if (!saved.valid) return true;

  return saved.e164 !== candidate.e164;
}

/**
 * Generates a 4-digit numeric verification code between 1000 and 9999.
 */
export function generateFourDigitOtp(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    const num = 1000 + (arr[0] % 9000);
    return String(num);
  }
  const num = Math.floor(1000 + Math.random() * 9000);
  return String(num);
}

/**
 * Builds a clean wa.me fallback verification link when server WhatsApp API credentials are not configured.
 */
export function buildWhatsAppOtpFallbackLink(
  code: string,
  customerPhoneE164: string,
  language: Language = 'ku',
  storeWhatsappPhone: string = APP_CONFIG.supportWhatsappPhone
): string {
  const storeDigits = normalizeDigits(storeWhatsappPhone).replace(/\D/g, '') || '9647507442404';
  const cleanCode = normalizeDigits(code).replace(/\D/g, '').slice(0, 4);
  const cleanCustomer = customerPhoneE164.trim();

  let message: string;
  if (language === 'ku') {
    message = `سڵاو ${APP_CONFIG.brandName}، کۆدی پشتڕاستکردنەوەی واتسئاپم: ${cleanCode} (${cleanCustomer})`;
  } else if (language === 'ar') {
    message = `مرحباً ${APP_CONFIG.brandName}، رمز التحقق الخاص بي على واتساب هو: ${cleanCode} (${cleanCustomer})`;
  } else {
    message = `Hello ${APP_CONFIG.brandName}, my WhatsApp verification code is: ${cleanCode} (${cleanCustomer})`;
  }

  return `https://wa.me/${storeDigits}?text=${encodeURIComponent(message)}`;
}

export interface StoredCustomerProfileCache {
  uid: string;
  fullName: string;
  phone: string;
  phoneNormalized: string;
  whatsappVerified: boolean;
  whatsappVerifiedAtMs: number | null;
  customerLocation: { lat: number; lng: number } | null;
  neighborhood: string;
  buildingNote: string;
  receiveWhatsappReceipts: boolean;
  updatedAtMs: number;
}

export function saveVerifiedCustomerProfileToStorage(
  record: StoredCustomerProfileCache | null
): void {
  if (typeof window === 'undefined') return;
  try {
    if (!record) {
      window.localStorage.removeItem(SUPPERMART_CUSTOMER_PROFILE_KEY);
      return;
    }
    window.localStorage.setItem(
      SUPPERMART_CUSTOMER_PROFILE_KEY,
      JSON.stringify(record)
    );
  } catch {
    // ignore storage quota/private-mode errors
  }
}

export function loadVerifiedCustomerProfileFromStorage(): StoredCustomerProfileCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SUPPERMART_CUSTOMER_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCustomerProfileCache>;
    if (!parsed || typeof parsed.fullName !== 'string' || typeof parsed.phone !== 'string') {
      return null;
    }
    return {
      uid: typeof parsed.uid === 'string' ? parsed.uid : 'local-device',
      fullName: parsed.fullName,
      phone: parsed.phone,
      phoneNormalized: typeof parsed.phoneNormalized === 'string' ? parsed.phoneNormalized : '',
      whatsappVerified: Boolean(parsed.whatsappVerified),
      whatsappVerifiedAtMs:
        typeof parsed.whatsappVerifiedAtMs === 'number' ? parsed.whatsappVerifiedAtMs : null,
      customerLocation:
        parsed.customerLocation &&
        typeof parsed.customerLocation.lat === 'number' &&
        typeof parsed.customerLocation.lng === 'number'
          ? { lat: parsed.customerLocation.lat, lng: parsed.customerLocation.lng }
          : null,
      neighborhood: typeof parsed.neighborhood === 'string' ? parsed.neighborhood : '',
      buildingNote: typeof parsed.buildingNote === 'string' ? parsed.buildingNote : '',
      receiveWhatsappReceipts: parsed.receiveWhatsappReceipts !== false,
      updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : Date.now(),
    };
  } catch {
    return null;
  }
}
