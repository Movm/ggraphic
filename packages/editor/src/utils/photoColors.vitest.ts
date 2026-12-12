// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest';

import { dominantColors, PHOTO_CACHE_LIMIT, photoColors } from './photoColors.js';

function pixels(...runs: [number, number, number, number, number][]): Uint8ClampedArray {
  const out: number[] = [];
  for (const [n, r, g, b, a] of runs) for (let i = 0; i < n; i++) out.push(r, g, b, a);
  return new Uint8ClampedArray(out);
}

describe('dominantColors', () => {
  it('lists the colours by frequency as #RRGGBB', () => {
    expect(dominantColors(pixels([100, 255, 0, 0, 255], [50, 0, 0, 255, 255]))).toEqual([
      '#FF0000',
      '#0000FF',
    ]);
  });

  it('skips transparent pixels', () => {
    expect(dominantColors(pixels([200, 0, 255, 0, 10], [5, 0, 0, 255, 255]))).toEqual(['#0000FF']);
  });

  it('merges colours closer than 32', () => {
    expect(dominantColors(pixels([100, 255, 0, 0, 255], [50, 239, 10, 10, 255]))).toEqual([
      '#FF0000',
    ]);
  });

  it('keeps at most max colours', () => {
    const data = pixels([10, 255, 0, 0, 255], [9, 0, 255, 0, 255], [8, 0, 0, 255, 255]);
    expect(dominantColors(data, 2)).toHaveLength(2);
  });
});

describe('dominantColors near duplicates', () => {
  it('gives one entry for #FF0000 and #FA0505', () => {
    expect(dominantColors(pixels([100, 255, 0, 0, 255], [50, 250, 5, 5, 255]))).toHaveLength(1);
  });
});

describe('photoColors cache', () => {
  it('is capped, dropping the oldest entry first', async () => {
    const loads: string[] = [];
    class FakeImage {
      crossOrigin = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(value: string) {
        loads.push(value);
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal('Image', FakeImage);
    for (let i = 0; i < PHOTO_CACHE_LIMIT + 1; i++) await photoColors(`img-${i}`);
    loads.length = 0;
    await photoColors('img-0');
    expect(loads).toEqual(['img-0']);
    await photoColors(`img-${PHOTO_CACHE_LIMIT}`);
    expect(loads).toEqual(['img-0']);
    vi.unstubAllGlobals();
  });
});
