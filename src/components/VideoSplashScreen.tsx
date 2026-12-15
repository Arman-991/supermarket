import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import type { Language } from '../types/grocery';
import {
  SPLASH_DURATION_BUFFER_MS,
  SPLASH_FADE_OUT_MS,
  SPLASH_STARTUP_GUARD_MS,
  computeSplashBackupTimeoutMs,
  shouldStartupGuardAdvance,
} from '../utils/splashPlaybackLogic';
import {
  DEFAULT_THEME_COLOR,
  syncDocumentThemeColor,
} from '../utils/themeColor';

const LANGUAGE_STORAGE_KEY = 'suppermart_lang_v2';
const LEGACY_LANGUAGE_STORAGE_KEY = 'bazar_fresh_lang_v2';
const BRANDING_CACHE_KEY = 'suppermart_branding_v1';
const SPLASH_THEME_COLOR = '#0B8B4E';

function readCachedSplashVideoUrl(): string {
  if (typeof window === 'undefined') return APP_CONFIG.splashVideoUrl;
  try {
    const raw = window.localStorage.getItem(BRANDING_CACHE_KEY);
    if (!raw) return APP_CONFIG.splashVideoUrl;
    const parsed = JSON.parse(raw) as { splashVideoUrl?: string };
    if (typeof parsed.splashVideoUrl === 'string' && parsed.splashVideoUrl.trim()) {
      return parsed.splashVideoUrl.trim();
    }
  } catch {
    // ignore storage errors
  }
  return APP_CONFIG.splashVideoUrl;
}

function readInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'ku';
  try {
    const raw =
      window.localStorage.getItem(LANGUAGE_STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_LANGUAGE_STORAGE_KEY);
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
  splashVideoUrl?: string;
}

export function VideoSplashScreen({
  onFinish,
  splashVideoUrl: splashVideoUrlProp,
}: VideoSplashScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const [resolvedVideoUrl] = useState<string>(
    () => splashVideoUrlProp?.trim() || readCachedSplashVideoUrl() || '/splash.mp4'
  );
  const [language] = useState<Language>(readInitialLanguage);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onFinishRef = useRef(onFinish);
  const finishedRef = useRef(false);
  const hasStartedPlayingRef = useRef(false);
  const startupTimerRef = useRef<number | null>(null);
  const durationGuardTimerRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);

  onFinishRef.current = onFinish;

  const dir = language === 'en' ? 'ltr' : 'rtl';
  const skipLabel = SKIP_LABELS[language] ?? SKIP_LABELS.en;

  const clearGuardTimers = useCallback(() => {
    if (startupTimerRef.current !== null) {
      window.clearTimeout(startupTimerRef.current);
      startupTimerRef.current = null;
    }
    if (durationGuardTimerRef.current !== null) {
      window.clearTimeout(durationGuardTimerRef.current);
      durationGuardTimerRef.current = null;
    }
  }, []);

  const handleComplete = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearGuardTimers();
    setFadingOut(true);
    syncDocumentThemeColor(DEFAULT_THEME_COLOR);
    fadeTimerRef.current = window.setTimeout(() => {
      onFinishRef.current();
    }, SPLASH_FADE_OUT_MS);
  }, [clearGuardTimers]);

  const scheduleDynamicDurationGuard = useCallback(() => {
    if (finishedRef.current || !hasStartedPlayingRef.current) return;
    const videoEl = videoRef.current;
    if (!videoEl) return;

    const backupMs = computeSplashBackupTimeoutMs(
      videoEl.duration,
      videoEl.currentTime,
      SPLASH_DURATION_BUFFER_MS
    );
    if (backupMs === null) return;

    if (durationGuardTimerRef.current !== null) {
      window.clearTimeout(durationGuardTimerRef.current);
    }
    durationGuardTimerRef.current = window.setTimeout(() => {
      handleComplete();
    }, backupMs);
  }, [handleComplete]);

  const handlePlaying = useCallback(() => {
    if (finishedRef.current) return;
    hasStartedPlayingRef.current = true;

    // Video is actively playing: cancel the 4s startup-blocked guard immediately
    if (startupTimerRef.current !== null) {
      window.clearTimeout(startupTimerRef.current);
      startupTimerRef.current = null;
    }

    // Set dynamic backup guard based on real video duration + 1.5s buffer
    scheduleDynamicDurationGuard();
  }, [scheduleDynamicDurationGuard]);

  useEffect(() => {
    syncDocumentThemeColor(SPLASH_THEME_COLOR);

    // Startup guard: advance after 4s ONLY if playback never started (e.g. autoplay blocked or broken file)
    startupTimerRef.current = window.setTimeout(() => {
      if (shouldStartupGuardAdvance(hasStartedPlayingRef.current)) {
        handleComplete();
      }
    }, SPLASH_STARTUP_GUARD_MS);

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.defaultMuted = true;
      videoEl.muted = true;
      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Autoplay blocked (e.g. iOS Low Power Mode): 4s startup guard will advance smoothly
        });
      }
    }

    return () => {
      clearGuardTimers();
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };
  }, [clearGuardTimers, handleComplete]);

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
        src={resolvedVideoUrl}
        poster={APP_CONFIG.splashPosterUrl}
        autoPlay
        muted
        playsInline
        preload="auto"
        onPlaying={handlePlaying}
        onLoadedMetadata={scheduleDynamicDurationGuard}
        onDurationChange={scheduleDynamicDurationGuard}
        onEnded={handleComplete}
        onError={handleComplete}
        className="h-full w-full object-cover sm:max-w-[520px] sm:object-contain"
      />

      <button
        type="button"
        data-testid="splash-skip-btn"
        aria-label={skipLabel}
        onClick={handleComplete}
        className="fixed end-4 top-[calc(env(safe-area-inset-top,0px)+16px)] z-10 min-h-[38px] rounded-full border border-white/25 bg-black/35 px-4 py-1.5 text-xs font-bold tracking-wide text-white backdrop-blur-md transition-all hover:bg-black/55 active:scale-95"
      >
        {skipLabel}
      </button>
    </div>
  );
}
