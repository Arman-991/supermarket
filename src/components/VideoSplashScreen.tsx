import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import type { Language } from '../types/grocery';
import {
  DEFAULT_THEME_COLOR,
  syncDocumentThemeColor,
} from '../utils/themeColor';

const LANGUAGE_STORAGE_KEY = 'bazar_fresh_lang_v2';
const SPLASH_THEME_COLOR = '#0B8B4E';
const SPLASH_MAX_DURATION_MS = 5000;
const SPLASH_FADE_MS = 300;

function readInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'ku';
  try {
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (raw === 'ku' || raw === 'ar' || raw === 'en') return raw;
    if (raw === 'ckb') return 'ku';
  } catch {
    // ignore storage access issues
  }
  return APP_CONFIG.defaultLang;
}

const SKIP_LABELS: Record<Language, string> = {
  ku: 'تێپەڕاندن',
  ar: 'تخطي',
  en: 'Skip',
};

export function shouldShowSplashOnLaunch(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('splash') === '0' || params.get('autostart') === '1') {
    return false;
  }
  return true;
}

interface VideoSplashScreenProps {
  onFinish: () => void;
}

export function VideoSplashScreen({ onFinish }: VideoSplashScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);
  const language = readInitialLanguage();
  const dir = language === 'en' ? 'ltr' : 'rtl';
  const skipLabel = SKIP_LABELS[language] ?? SKIP_LABELS.en;

  const triggerFinish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setFadingOut(true);
    syncDocumentThemeColor(DEFAULT_THEME_COLOR);
    fadeTimerRef.current = window.setTimeout(() => {
      onFinish();
    }, SPLASH_FADE_MS);
  }, [onFinish]);

  useEffect(() => {
    syncDocumentThemeColor(SPLASH_THEME_COLOR);

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.defaultMuted = true;
      videoEl.muted = true;
      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // 5-second max timeout guarantees user proceeds smoothly even if autoplay is blocked
        });
      }
    }

    const maxTimer = window.setTimeout(triggerFinish, SPLASH_MAX_DURATION_MS);

    return () => {
      window.clearTimeout(maxTimer);
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
    };
  }, [triggerFinish]);

  return (
    <div
      data-testid="video-splash-screen"
      role="presentation"
      dir={dir}
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black transition-opacity duration-300 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <video
        ref={videoRef}
        data-testid="splash-video"
        src={APP_CONFIG.splashVideoUrl}
        poster={APP_CONFIG.splashPosterUrl}
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={triggerFinish}
        onError={triggerFinish}
        className="h-full w-full object-cover sm:max-w-[520px] sm:object-contain"
      />

      <button
        type="button"
        data-testid="splash-skip-btn"
        aria-label={skipLabel}
        onClick={triggerFinish}
        className="fixed end-4 top-[calc(env(safe-area-inset-top,0px)+16px)] z-10 min-h-[38px] rounded-full border border-white/25 bg-black/35 px-4 py-1.5 text-xs font-bold tracking-wide text-white backdrop-blur-md transition-all hover:bg-black/55 active:scale-95"
      >
        {skipLabel}
      </button>
    </div>
  );
}
