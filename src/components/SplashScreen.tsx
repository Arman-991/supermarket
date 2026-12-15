import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type { Language } from '../types/grocery';
import {
  DEFAULT_THEME_COLOR,
  syncDocumentThemeColor,
} from '../utils/themeColor';

const LANGUAGE_STORAGE_KEY = 'suppermart_lang_v2';
const LEGACY_LANGUAGE_STORAGE_KEY = 'bazar_fresh_lang_v2';
const SPLASH_THEME_COLOR = '#073F28';
const SPLASH_DURATION_MS = 10000;
const SPLASH_FADE_MS = 320;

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
  return 'ku';
}

const SPLASH_COPY: Record<
  Language,
  {
    skip: string;
    unmuteAria: string;
    muteAria: string;
  }
> = {
  ku: {
    skip: 'تێپەڕاندن',
    unmuteAria: 'چالاککردنی دەنگ',
    muteAria: 'بێدەنگکردن',
  },
  ar: {
    skip: 'تخطي',
    unmuteAria: 'تشغيل الصوت',
    muteAria: 'كتم الصوت',
  },
  en: {
    skip: 'Skip',
    unmuteAria: 'Unmute video',
    muteAria: 'Mute video',
  },
};

export function shouldShowSplashOnLaunch(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('splash') === '0') return false;
  return true;
}

interface SplashScreenProps {
  onComplete: () => void;
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progressPct, setProgressPct] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const mutedRef = useRef(true);
  const language: Language = readInitialLanguage();
  const copy = SPLASH_COPY[language] ?? SPLASH_COPY.ku;

  const finishSplash = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setProgressPct(100);
    setFadingOut(true);
    syncDocumentThemeColor(DEFAULT_THEME_COLOR);
    window.setTimeout(() => {
      onComplete();
    }, SPLASH_FADE_MS);
  }, [onComplete]);

  const attemptPlay = useCallback(() => {
    const videoEl = videoRef.current;
    if (!videoEl || finishedRef.current) return;
    videoEl.defaultMuted = true;
    videoEl.muted = mutedRef.current;
    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Keep splash visible for the full 10s duration even if browser defers autoplay
      });
    }
  }, []);

  useEffect(() => {
    syncDocumentThemeColor(SPLASH_THEME_COLOR);
    attemptPlay();

    const startedAt = Date.now();
    const progressInterval = window.setInterval(() => {
      if (finishedRef.current) return;
      const videoEl = videoRef.current;
      if (
        videoEl &&
        Number.isFinite(videoEl.duration) &&
        videoEl.duration > 0 &&
        videoEl.currentTime > 0
      ) {
        const pct = Math.min(100, (videoEl.currentTime / videoEl.duration) * 100);
        setProgressPct(pct);
      } else {
        const elapsed = Date.now() - startedAt;
        setProgressPct(Math.min(100, (elapsed / SPLASH_DURATION_MS) * 100));
      }
    }, 80);

    const endTimer = window.setTimeout(finishSplash, SPLASH_DURATION_MS + 200);

    return () => {
      window.clearInterval(progressInterval);
      window.clearTimeout(endTimer);
    };
  }, [attemptPlay, finishSplash]);

  const toggleMute = () => {
    const nextMuted = !muted;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
      if (videoRef.current.paused) {
        void videoRef.current.play().catch(() => undefined);
      }
    }
  };

  return (
    <div
      data-testid="app-splash-screen"
      role="presentation"
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_38%,#0F6B45_0%,#08472E_52%,#04281A_100%)] transition-opacity duration-300 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Exact Frame-0 HD WebP Poster (28 KB) renders at 0ms so video starts seamlessly with zero flash */}
      <img
        src={APP_CONFIG.splashPosterUrl}
        alt={APP_CONFIG.brandName}
        aria-hidden="true"
        fetchPriority="high"
        decoding="async"
        className="pointer-events-none absolute inset-0 m-auto h-full w-full object-cover sm:max-w-[520px] sm:object-contain"
      />

      {/* Full-screen HD video: progressive VP9 WebM (1.1 MB) -> faststart H.264 MP4 (1.5 MB) -> original fallback */}
      <video
        ref={videoRef}
        data-testid="splash-video"
        poster={APP_CONFIG.splashPosterUrl}
        autoPlay
        muted={muted}
        playsInline
        preload="auto"
        onLoadedMetadata={attemptPlay}
        onCanPlay={() => {
          setVideoReady(true);
          attemptPlay();
        }}
        onLoadedData={() => setVideoReady(true)}
        onPlaying={() => setVideoReady(true)}
        onEnded={finishSplash}
        className={`relative z-[1] h-full w-full object-cover sm:max-w-[520px] sm:object-contain transition-opacity duration-200 ${
          videoReady ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <source src={APP_CONFIG.splashVideoWebmUrl} type="video/webm" />
        <source src={APP_CONFIG.splashVideoUrl} type="video/mp4" />
        <source src={APP_CONFIG.splashVideoFallbackUrl} type="video/mp4" />
      </video>

      {/* Top safe-area controls: Sound toggle & Skip */}
      <div
        dir="ltr"
        className="safe-area-top pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pt-3 sm:px-6 sm:pt-5"
      >
        <button
          type="button"
          data-testid="splash-mute-btn"
          aria-label={muted ? copy.unmuteAria : copy.muteAria}
          onClick={toggleMute}
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/25 text-white backdrop-blur-md transition-transform hover:bg-black/40 active:scale-90"
        >
          {muted ? (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-testid="splash-skip-btn"
          onClick={finishSplash}
          className="pointer-events-auto rounded-full border border-white/25 bg-black/25 px-4 py-2 text-xs font-bold tracking-wide text-white backdrop-blur-md transition-all hover:bg-black/40 active:scale-95"
        >
          {copy.skip}
        </button>
      </div>

      {/* Subtle bottom 10s progress bar */}
      <div className="safe-area-bottom pointer-events-none absolute inset-x-0 bottom-0 z-10 px-6 pb-4 sm:mx-auto sm:max-w-[420px]">
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
          <div
            className="h-full rounded-full bg-amber-300 transition-[width] duration-100 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
