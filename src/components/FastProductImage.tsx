import { useEffect, useState } from 'react';
import { appendCacheBustParam } from '../utils/storefrontCatalogLogic';

interface FastProductImageProps {
  src: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
}

/**
 * Resilient mobile-first image renderer with:
 * - Soft shimmer skeleton while loading
 * - Automatic retry (up to 2 attempts) on weak 3G/4G connections
 * - Secondary fallback photo (e.g. matching category PNG)
 * - Clean inline SVG fallback so zero broken image icons ever appear
 */
export function FastProductImage({
  src,
  fallbackSrc,
  alt,
  className = 'relative h-full w-full overflow-hidden',
  imgClassName = 'h-full w-full object-contain',
  priority = false,
}: FastProductImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [useFallback, setUseFallback] = useState(false);
  const [permanentlyFailed, setPermanentlyFailed] = useState(false);

  const primaryClean = src?.trim() || '';
  const fallbackClean = fallbackSrc?.trim() || '';

  useEffect(() => {
    setLoaded(false);
    setRetryCount(0);
    setUseFallback(!primaryClean && Boolean(fallbackClean));
    setPermanentlyFailed(!primaryClean && !fallbackClean);
  }, [primaryClean, fallbackClean]);

  const activeBase = useFallback ? fallbackClean : primaryClean;
  const resolvedSrc = activeBase
    ? appendCacheBustParam(activeBase, retryCount)
    : '';

  const handleError = () => {
    if (!useFallback && retryCount < 2 && primaryClean && !primaryClean.startsWith('data:')) {
      setRetryCount((c) => c + 1);
      return;
    }
    if (!useFallback && fallbackClean && fallbackClean !== primaryClean) {
      setUseFallback(true);
      setRetryCount(0);
      setLoaded(false);
      return;
    }
    setPermanentlyFailed(true);
    setLoaded(true);
  };

  if (permanentlyFailed || !resolvedSrc) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center rounded-xl bg-slate-100 text-emerald-700/60 ${className}`}
      >
        <svg
          viewBox="0 0 64 64"
          className="h-10 w-10"
          fill="none"
          aria-hidden="true"
        >
          <rect x="10" y="24" width="44" height="28" rx="6" fill="currentColor" fillOpacity="0.16" />
          <path
            d="M14 26h36l-3 22a4 4 0 0 1-4 3.5H21a4 4 0 0 1-4-3.5L14 26Z"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M23 26v-4a9 9 0 0 1 18 0v4"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  return (
    <div className={className}>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse rounded-xl bg-slate-200/70"
        />
      )}
      <img
        src={resolvedSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={handleError}
        className={`${imgClassName} transition-opacity duration-200 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
