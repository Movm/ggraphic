// SPDX-License-Identifier: AGPL-3.0-only

const SAMPLE_SIZE = 48;
const MIN_DISTANCE = 32;

const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, '0').toUpperCase();

/**
 * The dominant colours of RGBA pixel data: channels quantised to 4 bit, buckets by frequency,
 * each bucket as the mean of its pixels. A bucket closer than 32 (RGB, euclidean) to one already
 * chosen drops out. Pixels with alpha below 128 do not count.
 */
export function dominantColors(pixels: Uint8ClampedArray, max = 6): string[] {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3]! < 128) continue;
    const r = pixels[i]!;
    const g = pixels[i + 1]!;
    const b = pixels[i + 2]!;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bucket.n += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }

  const chosen: [number, number, number][] = [];
  const sorted = [...buckets.values()].sort((a, b) => b.n - a.n);
  for (const bucket of sorted) {
    if (chosen.length >= max) break;
    const mean: [number, number, number] = [
      bucket.r / bucket.n,
      bucket.g / bucket.n,
      bucket.b / bucket.n,
    ];
    const near = chosen.some(
      (c) => Math.hypot(c[0] - mean[0], c[1] - mean[1], c[2] - mean[2]) < MIN_DISTANCE
    );
    if (!near) chosen.push(mean);
  }
  return chosen.map(([r, g, b]) => `#${hex2(r)}${hex2(g)}${hex2(b)}`);
}

/** Most pictures whose colours are kept; the oldest goes first. */
export const PHOTO_CACHE_LIMIT = 50;
const cache = new Map<string, string[]>();

/**
 * The dominant colours of the image at `src`, read from a 48 × 48 canvas. A tainted canvas or an
 * image that does not load gives `[]`; this never throws.
 */
export function photoColors(src: string, max = 6): Promise<string[]> {
  const cached = cache.get(src);
  if (cached) return Promise.resolve(cached.slice(0, max));
  return new Promise((resolve) => {
    const done = (colors: string[], failed = false) => {
      // A failed load is not kept: a later attempt (the network is back, CORS is fixed) may work.
      if (!failed) {
        cache.set(src, colors);
        if (cache.size > PHOTO_CACHE_LIMIT) cache.delete(cache.keys().next().value!);
      }
      resolve(colors.slice(0, max));
    };
    try {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = SAMPLE_SIZE;
          canvas.height = SAMPLE_SIZE;
          const context = canvas.getContext('2d', { willReadFrequently: true });
          if (!context) return done([], true);
          context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
          done(dominantColors(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data, 6));
        } catch {
          done([], true);
        }
      };
      image.onerror = () => done([], true);
      image.src = src;
    } catch {
      done([], true);
    }
  });
}
