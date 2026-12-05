/**
 * Safe Vite asset resolver for images inside `src/assets/images/`.
 *
 * Uses `import.meta.glob` directly so Vite bundles every existing local image
 * without ever failing with `[UNRESOLVED_IMPORT]` when a file is absent, and
 * falls back to a category-matched stock image URL for missing files.
 */
const LOCAL_IMAGE_MODULES = import.meta.glob<string>(
  '../assets/images/*.{jpg,jpeg,png,webp}',
  {
    eager: true,
    import: 'default',
  }
);

export function resolveLocalImage(
  filename: string,
  fallbackUrl: string
): string {
  const exactKey = `../assets/images/${filename}`;
  const exactMatch = LOCAL_IMAGE_MODULES[exactKey];
  if (typeof exactMatch === 'string' && exactMatch.length > 0) {
    return exactMatch;
  }
  return fallbackUrl;
}
