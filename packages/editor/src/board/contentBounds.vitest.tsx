// SPDX-License-Identifier: AGPL-3.0-only
import { beforeAll, describe, expect, it } from 'vitest';

import { contentBounds, stateItemBounds } from './contentBounds.js';
import { registerBoardSectionKind } from './kinds/boardSection.js';
import { registerConnectorKind, type Connector } from './kinds/connector.js';
import { registerPenStrokeKind } from './kinds/penStroke.js';
import { registerStickyNoteKind } from './kinds/stickyNote.js';

beforeAll(() => {
  registerStickyNoteKind();
  registerPenStrokeKind();
  registerConnectorKind();
  registerBoardSectionKind();
});

const note = { id: 'n1', x: 100, y: 100, width: 200, height: 100, color: 'yellow', text: '' };
const stroke = { id: 'p1', x: 10, y: 20, points: [0, 0, 100, 50], color: '#000', width: 4 };
const section = { id: 's1', x: 0, y: 0, width: 400, height: 200, title: '', color: 'blue' };
const shape = {
  id: 'sh1',
  type: 'rect',
  x: 500,
  y: 500,
  width: 100,
  height: 50,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
};
const connector = (over: Partial<Connector> = {}): Connector => ({
  id: 'c1',
  from: { elementId: 'n1', side: 'right', lastPoint: [200, 100] },
  to: { point: [600, 100] },
  routing: 'straight',
  heads: ['none', 'none'],
  color: '#000',
  width: 2,
  dash: false,
  label: '',
  ...over,
});

describe('stateItemBounds', () => {
  it('reads each board kind from the document', () => {
    const state = { stickyNotes: [note], penStrokes: [stroke], boardSections: [section] };
    expect(stateItemBounds(state, 'n1')).toEqual({ x: 0, y: 50, width: 200, height: 100 });
    expect(stateItemBounds(state, 'p1')).toEqual({ x: 8, y: 18, width: 104, height: 54 });
    expect(stateItemBounds(state, 's1')).toEqual({ x: -200, y: -100, width: 400, height: 200 });
  });

  it('reads a core kind through the editor geometry', () => {
    expect(stateItemBounds({ shapeInstances: [shape] }, 'sh1')).toEqual({
      x: 450,
      y: 475,
      width: 100,
      height: 50,
    });
  });

  it('is null for an unknown id', () => {
    expect(stateItemBounds({ stickyNotes: [note] }, 'nope')).toBeNull();
  });

  it('routes a connector from the document bounds of its bound elements', () => {
    const state = { stickyNotes: [note], connectors: [connector()] };
    const box = stateItemBounds(state, 'c1')!;
    // From the right side of the note (x 200) to the free point (600, 100), half a stroke wide.
    expect(box.x).toBeCloseTo(199, 5);
    expect(box.x + box.width).toBeCloseTo(601, 5);
  });

  it('draws a connector whose element is gone at its lastPoint', () => {
    const box = stateItemBounds({ connectors: [connector()] }, 'c1')!;
    expect(box.x).toBeCloseTo(199, 5);
  });
});

describe('contentBounds', () => {
  it('is null for an empty board', () => {
    expect(contentBounds({})).toBeNull();
    expect(contentBounds({ stickyNotes: [], penStrokes: [] })).toBeNull();
  });

  it('is the union over all kinds, pen points included', () => {
    const state = {
      stickyNotes: [note],
      penStrokes: [{ ...stroke, x: 900, y: 900, points: [0, 0, 100, 50] }],
    };
    expect(contentBounds(state)).toEqual({ x: 0, y: 50, width: 1002, height: 902 });
  });

  it('counts the shape and the sections of a mixed board', () => {
    const state = { shapeInstances: [shape], boardSections: [section] };
    expect(contentBounds(state)).toEqual({ x: -200, y: -100, width: 750, height: 625 });
  });

  it('falls back to the drawn box for a kind without document bounds', () => {
    const state = { additionalTexts: [{ id: 't1' }] };
    expect(contentBounds(state)).toBeNull();
    expect(contentBounds(state, { t1: { x: 5, y: 6, width: 7, height: 8 } })).toEqual({
      x: 5,
      y: 6,
      width: 7,
      height: 8,
    });
  });
});
