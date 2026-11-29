const preloadedImageUrls = new Set<string>();

/**
 * Incrementally preload a single upcoming image into browser cache/decoder
 * without flooding initial network bandwidth.
 */
export function preloadImage(src?: string): void {
  if (typeof window === 'undefined' || !src) return;
  if (preloadedImageUrls.has(src)) return;

  preloadedImageUrls.add(src);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {
          // ignore decode errors on preload
        });
      }
    };
    img.onerror = () => {
      // Allow future preload retry if transient network failure occurred
      preloadedImageUrls.delete(src);
    };
    img.src = src;
  } catch {
    preloadedImageUrls.delete(src);
  }
}
