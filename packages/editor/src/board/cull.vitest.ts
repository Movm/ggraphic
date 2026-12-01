// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { itemsInRect } from './cull.js';

import type { Rect } from '../utils/coverFit.js';

interface Item {
  id: string;
  box: Rect | null;
}
const boundsOf = (i: Item) => i.box;
const rect: Rect = { x: 0, y: 0, width: 100, height: 100 };
const at = (id: string, x: number, y: number, size = 10): Item => ({
  id,
  box: { x, y, width: size, height: size },
});

describe('itemsInRect', () => {
  it('drops an item outside rect + margin and keeps one that overlaps', () => {
    const items = [at('in', 50, 50), at('cut', 95, 95), at('out', 300, 300)];
    expect(itemsInRect(items, boundsOf, rect, 0).map((i) => i.id)).toEqual(['in', 'cut']);
  });

  it('margin widens the rect on every side', () => {
    const near = at('near', 120, 50);
    expect(itemsInRect([near], boundsOf, rect, 0)).toEqual([]);
    expect(itemsInRect([near], boundsOf, rect, 30)).toEqual([near]);
    const left = at('left', -35, 50);
    expect(itemsInRect([left], boundsOf, rect, 30)).toEqual([left]);
  });

  it('keeps an item whose geometry is not registered yet', () => {
    const unknown: Item = { id: 'x', box: null };
    expect(itemsInRect([unknown], boundsOf, rect, 0)).toEqual([unknown]);
  });

  it('excludes an item that only touches the edge (strict overlap)', () => {
    expect(itemsInRect([at('edge', 100, 50)], boundsOf, rect, 0)).toEqual([]);
  });

  it('culls 2000 items in under 5 ms', () => {
    const items = Array.from({ length: 2000 }, (_, i) =>
      at(`i${i}`, (i % 50) * 40, Math.floor(i / 50) * 40)
    );
    itemsInRect(items, boundsOf, rect, 0);
    const t0 = performance.now();
    itemsInRect(items, boundsOf, rect, 0);
    expect(performance.now() - t0).toBeLessThan(5);
  });
});
