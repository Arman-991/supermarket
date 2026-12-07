import { useEffect, useState, type ReactNode } from 'react';
import { Package } from 'lucide-react';

interface SmartImageProps {
  src?: string | null;
  alt: string;
  aspectClassName?: string;
  className?: string;
  imgClassName?: string;
  loading?: 'lazy' | 'eager';
  fallback?: ReactNode;
  onError?: () => void;
}

/**
 * Lightweight lazy-loading image component optimized for slow mobile connections:
 * - Uses `loading="lazy"` + `decoding="async"`
 * - Explicit container dimensions / aspect ratio to prevent layout shift (CLS = 0)
 * - Soft gray animated shimmer while loading, smooth opacity fade-in once loaded
 * - Graceful category/icon fallback if the image fails offline
 */
export function SmartImage({
  src,
  alt,
  aspectClassName = 'aspect-square',
  className = '',
  imgClassName = 'h-full w-full object-cover',
  loading = 'lazy',
  fallback,
  onError,
}: SmartImageProps) {
  const cleanSrc = typeof src === 'string' ? src.trim() : '';
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [cleanSrc]);

  const showImage = Boolean(cleanSrc) && !failed;

  return (
    <div
      className={`relative overflow-hidden bg-[#F1F3F1] ${aspectClassName} ${className}`}
    >
      {/* Animated shimmer placeholder while loading */}
      {showImage && !loaded && (
        <div
          aria-hidden="true"
          data-testid="smart-image-shimmer"
          className="absolute inset-0 z-[1] animate-pulse bg-gradient-to-r from-gray-200/80 via-gray-100 to-gray-200/80"
        />
      )}

      {/* Clean fallback icon / category art underneath or when image fails offline */}
      {(!showImage || !loaded) && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 flex items-center justify-center"
        >
          {fallback ?? (
            <Package className="h-7 w-7 text-gray-300" aria-hidden="true" />
          )}
        </div>
      )}

      {showImage && (
        <img
          src={cleanSrc}
          alt={alt}
          loading={loading}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => {
            setFailed(true);
            setLoaded(false);
            onError?.();
          }}
          className={`relative z-[2] transition-opacity duration-200 ease-out ${
            loaded ? 'opacity-100' : 'opacity-0'
          } ${imgClassName}`}
        />
      )}
    </div>
  );
}
