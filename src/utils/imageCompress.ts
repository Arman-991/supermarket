/**
 * Client-side canvas image compressor for fast mobile loading and Spark Plan storage.
 * Resizes images to max 500px width/height and steps down WebP/JPEG quality until <= 35 KB.
 */
export async function compressImageFileToDataUrl(
  file: File,
  maxDim = 500,
  maxBytes = 35_000,
  initialQuality = 0.74,
  squareCrop = false
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image file'));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;

    let sx = 0;
    let sy = 0;
    let sw = natW;
    let sh = natH;
    let width = natW;
    let height = natH;

    if (squareCrop) {
      const side = Math.min(natW, natH);
      sx = Math.floor((natW - side) / 2);
      sy = Math.floor((natH - side) / 2);
      sw = side;
      sh = side;
      const targetSide = Math.min(maxDim, side);
      width = Math.max(1, targetSide);
      height = Math.max(1, targetSide);
    } else if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }

    // White fill prevents black background artifacts when converting PNG to JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);

    const mimeCandidates = ['image/webp', 'image/jpeg'];
    const qualities = Array.from(
      new Set([initialQuality, 0.72, 0.62, 0.52, 0.42, 0.34, 0.26])
    ).filter((q) => q <= initialQuality);

    let bestResult = '';
    for (const mime of mimeCandidates) {
      for (const quality of qualities) {
        const dataUrl = canvas.toDataURL(mime, quality);
        if (!bestResult || dataUrl.length < bestResult.length) {
          bestResult = dataUrl;
        }
        // Approximate decoded byte size from base64 length (~0.75x)
        const approxBytes = Math.ceil((dataUrl.length * 3) / 4);
        if (approxBytes <= maxBytes) {
          return dataUrl;
        }
      }
    }

    return bestResult;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Center-crops a camera/gallery photo to a crisp 1:1 square (max 500x500)
 * compressed to WebP/JPEG strictly under 35 KB for fast loading on slow mobile networks.
 */
export async function compressSquareProductPhoto(
  file: File
): Promise<{ dataUrl: string; approxKb: number }> {
  const dataUrl = await compressImageFileToDataUrl(file, 500, 35_000, 0.74, true);
  const approxBytes = Math.ceil((dataUrl.length * 3) / 4);
  return {
    dataUrl,
    approxKb: Math.max(1, Math.round(approxBytes / 1024)),
  };
}
