import { useEffect, useMemo, useState } from 'react';
import type { Category, Product } from '../types/grocery';
import {
  resolveProductFallbackPhotoUrl,
  resolveProductParentCategory,
} from '../utils/productFallbackMedia';
import { CategorySvgArt } from './CategorySvgArt';

interface ProductMediaImageProps {
  product: Pick<Product, 'categoryId' | 'imageUrl'>;
  categories?: Category[];
  alt: string;
  className?: string;
  imgClassName?: string;
  loading?: 'lazy' | 'eager';
  /** When true and product has no image, skip photo fetch and show instant category SVG only */
  svgOnlyFallback?: boolean;
}

/**
 * Renders a product's photo with graceful, zero-broken-icon fallback:
 * 1) Product's own `imageUrl` (if provided)
 * 2) Parent category's studio photo (`categories` or 15 default supermarket categories)
 * 3) Instant 0ms inline `<CategorySvgArt />` illustration underneath / on error
 */
export function ProductMediaImage({
  product,
  categories,
  alt,
  className = 'relative h-full w-full overflow-hidden bg-[#F5F7F5]',
  imgClassName = 'h-full w-full object-cover',
  loading = 'lazy',
  svgOnlyFallback = false,
}: ProductMediaImageProps) {
  const trimmedProductUrl = product.imageUrl?.trim() ?? '';
  const parentCategory = useMemo(
    () => resolveProductParentCategory(product.categoryId, categories),
    [categories, product.categoryId]
  );
  const categoryFallbackUrl = useMemo(
    () => resolveProductFallbackPhotoUrl(product, categories),
    [categories, product]
  );

  // Stage 0: product photo -> Stage 1: parent category photo -> Stage 2: inline CategorySvgArt only
  const initialStage = trimmedProductUrl
    ? 0
    : svgOnlyFallback
      ? 2
      : 1;
  const [stage, setStage] = useState<0 | 1 | 2>(initialStage);

  useEffect(() => {
    setStage(trimmedProductUrl ? 0 : svgOnlyFallback ? 2 : 1);
  }, [trimmedProductUrl, product.categoryId, svgOnlyFallback]);

  const activeSrc =
    stage === 0
      ? trimmedProductUrl
      : stage === 1
        ? categoryFallbackUrl
        : '';

  return (
    <div className={className}>
      {/* Instant inline SVG underneath guarantees zero broken-image flash on slow/offline networks */}
      <CategorySvgArt
        category={parentCategory}
        className="absolute inset-0 h-full w-full object-cover"
      />
      {activeSrc && (
        <img
          src={activeSrc}
          alt={alt}
          loading={loading}
          decoding="async"
          onError={() => {
            setStage((prev) => {
              if (prev === 0 && !svgOnlyFallback && categoryFallbackUrl && categoryFallbackUrl !== trimmedProductUrl) {
                return 1;
              }
              return 2;
            });
          }}
          className={`relative z-[1] ${imgClassName}`}
        />
      )}
    </div>
  );
}
