// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { pageElementEntries, pagePosition, type ElementBox } from './pageElements.js';

import type { CanvasItem } from './canvasLayerManager.js';

const PAGE = { width: 900, height: 900 };

const shape = (id: string, type: string): CanvasItem =>
  ({ id, type: 'shape', data: { id, type, x: 0, y: 0 } }) as unknown as CanvasItem;
const photo = (id: string, alt?: string): CanvasItem =>
  ({ id, type: 'user-image', data: { id, src: 'a.png', alt } }) as unknown as CanvasItem;

function entries(
  items: readonly CanvasItem[],
  boxes: Record<string, ElementBox>,
  state: Record<string, unknown> = {}
) {
  return pageElementEntries(items, state, (item) => boxes[item.id] ?? null, PAGE).map(
    (entry) => entry.label
  );
}

describe('pageElementEntries', () => {
  it('orders by position, not by drawing order', () => {
    // Drawn back to front: bottom, top right, top left.
    const items = [shape('unten', 'heart'), shape('rechts', 'star'), shape('links', 'circle')];
    const boxes = {
      unten: { x: 50, y: 700, width: 800, height: 100 },
      rechts: { x: 700, y: 50, width: 100, height: 100 },
      links: { x: 50, y: 50, width: 100, height: 100 },
    };
    expect(entries(items, boxes)).toEqual([
      'Form: Kreis, oben links',
      'Form: Stern, oben rechts',
      'Form: Herz, unten Mitte',
    ]);
  });

  it('reads two columns one after the other, as the PDF does', () => {
    const items = [shape('b1', 'star'), shape('a2', 'heart'), shape('a1', 'circle')];
    const boxes = {
      a1: { x: 50, y: 50, width: 300, height: 100 },
      a2: { x: 50, y: 500, width: 300, height: 100 },
      b1: { x: 500, y: 100, width: 300, height: 100 },
    };
    expect(entries(items, boxes)).toEqual([
      'Form: Kreis, oben links',
      'Form: Herz, Mitte links',
      'Form: Stern, oben rechts',
    ]);
  });

  it('names a picture by its alt text, or says that it has none', () => {
    const boxes = {
      mit: { x: 0, y: 0, width: 100, height: 100 },
      ohne: { x: 800, y: 800, width: 100, height: 100 },
    };
    expect(entries([photo('ohne'), photo('mit', 'Zwei Menschen am Fluss')], boxes)).toEqual([
      'Bild: Zwei Menschen am Fluss, oben links',
      'Bild, ohne Alternativtext, unten rechts',
    ]);
  });

  it('marks locked elements and puts backgrounds last', () => {
    const background = {
      id: 'bg',
      type: 'element',
      data: { id: 'bg', type: 'background' },
    } as unknown as CanvasItem;
    const items = [background, shape('stern', 'star')];
    const boxes = {
      bg: { x: 0, y: 0, width: 900, height: 900 },
      stern: { x: 400, y: 400, width: 100, height: 100 },
    };
    expect(entries(items, boxes, { lockedLayerIds: ['stern'] })).toEqual([
      'Form: Stern, Mitte, gesperrt',
      'Hintergrund',
    ]);
  });

  it('lists an element it cannot place after the others, without a position', () => {
    const items = [shape('irgendwo', 'heart'), shape('da', 'star')];
    expect(entries(items, { da: { x: 800, y: 800, width: 50, height: 50 } })).toEqual([
      'Form: Stern, unten rechts',
      'Form: Herz',
    ]);
  });
});

describe('pagePosition', () => {
  it('names the middle cell plainly', () => {
    expect(pagePosition({ x: 300, y: 300, width: 300, height: 300 }, PAGE)).toBe('Mitte');
  });
});
