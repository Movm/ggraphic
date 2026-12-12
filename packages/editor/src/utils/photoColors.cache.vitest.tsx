// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PHOTO_CACHE_LIMIT, photoColors } from './photoColors.js';

function pixels(...runs: [number, number, number, number, number][]): Uint8ClampedArray {
  const out: number[] = [];
  for (const [n, r, g, b, a] of runs) for (let i = 0; i < n; i++) out.push(r, g, b, a);
  return new Uint8ClampedArray(out);
}

describe('photoColors cache', () => {
  const loads: string[] = [];
  let outcome: 'ok' | 'error' | 'taint' = 'ok';

  beforeEach(() => {
    loads.length = 0;
    outcome = 'ok';
    class FakeImage {
      crossOrigin = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(value: string) {
        loads.push(value);
        queueMicrotask(() => (outcome === 'error' ? this.onerror?.() : this.onload?.()));
      }
    }
    vi.stubGlobal('Image', FakeImage);
    const realCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      if (tag !== 'canvas') return realCreate(tag);
      return {
        getContext: () => ({
          drawImage: () => {},
          getImageData: () => {
            if (outcome === 'taint') throw new Error('tainted');
            return { data: pixels([4, 255, 0, 0, 255]) };
          },
        }),
      } as unknown as HTMLCanvasElement;
    }) as typeof document.createElement);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is capped, dropping the oldest entry first', async () => {
    for (let i = 0; i < PHOTO_CACHE_LIMIT + 1; i++) await photoColors(`cap-${i}`);
    loads.length = 0;
    await photoColors('cap-0');
    expect(loads).toEqual(['cap-0']);
    await photoColors(`cap-${PHOTO_CACHE_LIMIT}`);
    expect(loads).toEqual(['cap-0']);
  });

  it.each(['error', 'taint'] as const)(
    'does not keep a failed load (%s), so a retry can succeed',
    async (kind) => {
      outcome = kind;
      expect(await photoColors(`retry-${kind}`)).toEqual([]);
      outcome = 'ok';
      expect(await photoColors(`retry-${kind}`)).toEqual(['#FF0000']);
      expect(loads).toEqual([`retry-${kind}`, `retry-${kind}`]);
    }
  );
});
