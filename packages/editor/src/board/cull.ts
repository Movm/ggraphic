// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Viewport culling: the single owner of "which items meet a world rect".
 */

import type { Rect } from '../utils/coverFit.js';

function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/**
 * The items whose bounds meet `rect` grown by `margin` on every side. Overlap is strict: an item
 * that only touches the edge is out. An item whose bounds are unknown (`boundsOf` returns null:
 * it has not been drawn yet) is kept, because it has to render once for its position to be known.
 */
export function itemsInRect<T extends { id: string }>(
  items: T[],
  boundsOf: (item: T) => Rect | null,
  rect: Rect,
  margin: number
): T[] {
  const grown: Rect = {
    x: rect.x - margin,
    y: rect.y - margin,
    width: rect.width + 2 * margin,
    height: rect.height + 2 * margin,
  };
  return items.filter((item) => {
    const box = boundsOf(item);
    return box === null || intersects(grown, box);
  });
}
