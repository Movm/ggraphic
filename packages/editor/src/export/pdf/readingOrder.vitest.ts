// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { readingOrder } from './readingOrder.js';

import type { Rect } from './pdfGeometry.js';

const box = (x0: number, y0: number, x1: number, y1: number): Rect => ({ x0, y0, x1, y1 });

describe('readingOrder', () => {
  it('reads a headline, then two columns one after the other, then a footer', () => {
    // Drawing order: right column first, the footer, then the left column, the headline last.
    // The paragraphs of both columns line up, so a band cut alone would read them across.
    const boxes = [
      box(220, 100, 400, 180), // 0 right, top
      box(220, 200, 400, 280), // 1 right, bottom
      box(0, 320, 400, 350), // 2 footer, both columns
      box(0, 100, 180, 180), // 3 left, top
      box(0, 200, 180, 280), // 4 left, bottom
      box(0, 20, 400, 70), // 5 headline, both columns
    ];
    expect(readingOrder(boxes)).toEqual([5, 3, 4, 0, 1, 2]);
  });

  it('reads top to bottom where the stacking order says otherwise', () => {
    // A text box moved to the front sits at the bottom of the page.
    const boxes = [box(20, 400, 300, 440), box(20, 40, 300, 80), box(20, 200, 300, 240)];
    expect(readingOrder(boxes)).toEqual([1, 2, 0]);
  });

  it('reads overlapping boxes by their top edge, then their left edge, then drawing order', () => {
    const boxes = [box(50, 20, 200, 120), box(0, 0, 100, 100), box(0, 20, 100, 60)];
    expect(readingOrder(boxes)).toEqual([1, 2, 0]);
    expect(readingOrder([box(0, 0, 10, 10), box(0, 0, 10, 10)])).toEqual([0, 1]);
  });

  it('reads a part without a box last, in drawing order', () => {
    expect(readingOrder([null, box(0, 50, 10, 60), null, box(0, 0, 10, 10)])).toEqual([3, 1, 0, 2]);
  });
});
