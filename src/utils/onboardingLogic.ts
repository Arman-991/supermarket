import { normalizeIraqiPhone } from './supermarketLogic';

export const ERBIL_DEFAULT_COORDS = {
  lat: 36.1911,
  lng: 44.0092,
} as const;

export interface InstallVideoSource {
  kind: 'empty' | 'youtube' | 'video';
  src: string;
}

/**
 * Classifies an admin-configured onboarding video URL into a safe YouTube embed
 * or direct HTML5 video URL (rejecting unsafe schemes like javascript:).
 */
export function resolveInstallVideoSource(
  rawUrl: string | null | undefined
): InstallVideoSource {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return { kind: 'empty', src: '' };

  // Allow relative app assets (e.g. /assets/install-guide.mp4)
  if (trimmed.startsWith('/')) {
    return { kind: 'video', src: trimmed };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: 'empty', src: '' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { kind: 'empty', src: '' };
  }

  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    const v = parsed.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
      return {
        kind: 'youtube',
        src: `https://www.youtube.com/embed/${v}?rel=0&modestbranding=1&playsinline=1`,
      };
    }
    const shortsMatch = parsed.pathname.match(
      /^\/(?:shorts|embed)\/([a-zA-Z0-9_-]{6,20})/
    );
    if (shortsMatch) {
      return {
        kind: 'youtube',
        src: `https://www.youtube.com/embed/${shortsMatch[1]}?rel=0&modestbranding=1&playsinline=1`,
      };
    }
  }

  if (host === 'youtu.be') {
    const id = parsed.pathname.replace(/^\//, '').split('/')[0];
    if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return {
        kind: 'youtube',
        src: `https://www.youtube.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`,
      };
    }
  }

  return { kind: 'video', src: parsed.toString() };
}

/**
 * Formats an Iraqi mobile input into E.164 (`+9647XXXXXXXXX`) for Firebase Phone Auth.
 */
export function formatIraqiPhoneForOtp(rawInput: string): {
  valid: boolean;
  e164: string;
  phoneDisplay: string;
  phoneNormalized: string;
} {
  const res = normalizeIraqiPhone(rawInput);
  return {
    valid: res.valid,
    e164: res.valid ? `+${res.phoneNormalized}` : '',
    phoneDisplay: res.phoneDisplay,
    phoneNormalized: res.phoneNormalized,
  };
}
