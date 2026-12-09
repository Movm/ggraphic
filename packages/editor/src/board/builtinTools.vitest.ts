// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { registerBuiltinBoardTools, setShapeToolKind } from './builtinTools.js';
import {
  BOARD_SELECT_TOOL_ID,
  getBoardTools,
  type BoardPointerEvent,
  type BoardToolContext,
} from './tools.js';

const ev = (x: number, y: number, extra: Partial<BoardPointerEvent> = {}): BoardPointerEvent => ({
  world: { x, y },
  screen: { x, y },
  shift: false,
  alt: false,
  mod: false,
  pressure: 0.5,
  targetId: null,
  ...extra,
});

function makeCtx() {
  const ctx = {
    camera: { x: 0, y: 0, zoom: 1 },
    readOnly: false,
    fontFamily: 'Board Sans',
    addElement: vi.fn((..._args: unknown[]) => 'new-id'),
    updateElement: vi.fn(),
    select: vi.fn(),
    setActiveTool: vi.fn(),
    panBy: vi.fn(),
    setPreview: vi.fn(),
    editText: vi.fn(),
    elementKind: () => null,
    elementBounds: () => null,
  };
  return ctx satisfies BoardToolContext;
}

const tool = (id: string) => {
  const found = getBoardTools().find((t) => t.id === id);
  if (!found) throw new Error(`tool ${id} is not registered`);
  return found;
};

beforeEach(() => {
  registerBuiltinBoardTools();
  setShapeToolKind('rect');
});

describe('registerBuiltinBoardTools', () => {
  it('registers select, hand, text and shape once, with their shortcuts', () => {
    registerBuiltinBoardTools();
    const ours = getBoardTools().filter((t) => ['select', 'hand', 'text', 'shape'].includes(t.id));
    expect(ours.map((t) => [t.id, t.shortcut])).toEqual([
      ['select', 'v'],
      ['hand', 'h'],
      ['text', 't'],
      ['shape', 'r'],
    ]);
    expect(tool(BOARD_SELECT_TOOL_ID).writes).toBe(false);
    expect(tool('hand').writes).toBe(false);
    expect(tool('text').writes).toBe(true);
    expect(tool('shape').writes).toBe(true);
    for (const t of ours) expect(t.label()).not.toBe('');
  });
});

describe('select tool', () => {
  it('leaves picking, dragging and the frame selection to the scene', () => {
    const select = tool(BOARD_SELECT_TOOL_ID);
    const ctx = makeCtx();
    select.onPointerDown?.(ev(5, 5), ctx);
    select.onPointerMove?.(ev(50, 50), ctx);
    select.onPointerUp?.(ev(50, 50), ctx);
    expect(ctx.addElement).not.toHaveBeenCalled();
    expect(ctx.panBy).not.toHaveBeenCalled();
    expect(ctx.select).not.toHaveBeenCalled();
  });
});

describe('hand tool', () => {
  it('pans by the pointer delta while pressed and writes nothing', () => {
    const hand = tool('hand');
    const ctx = makeCtx();
    hand.onPointerMove?.(ev(10, 10), ctx);
    expect(ctx.panBy).not.toHaveBeenCalled();

    hand.onPointerDown?.(ev(100, 100), ctx);
    hand.onPointerMove?.(ev(130, 90), ctx);
    hand.onPointerMove?.(ev(135, 95), ctx);
    expect(ctx.panBy).toHaveBeenNthCalledWith(1, 30, -10);
    expect(ctx.panBy).toHaveBeenNthCalledWith(2, 5, 5);

    hand.onPointerUp?.(ev(135, 95), ctx);
    hand.onPointerMove?.(ev(200, 200), ctx);
    expect(ctx.panBy).toHaveBeenCalledTimes(2);

    expect(ctx.addElement).not.toHaveBeenCalled();
    expect(ctx.updateElement).not.toHaveBeenCalled();
  });
});

describe('shape tool', () => {
  it('draws a centre-based shape from the dragged box and returns to select', () => {
    const shape = tool('shape');
    const ctx = makeCtx();
    shape.onPointerDown?.(ev(0, 0), ctx);
    shape.onPointerMove?.(ev(200, 100), ctx);
    expect(ctx.setPreview).toHaveBeenCalled();
    shape.onPointerUp?.(ev(200, 100), ctx);

    expect(ctx.addElement).toHaveBeenCalledTimes(1);
    const [kind, data] = ctx.addElement.mock.calls[0] as unknown as [
      string,
      Record<string, unknown>,
    ];
    expect(kind).toBe('shape');
    expect(data).toMatchObject({ type: 'rect', x: 100, y: 50, width: 200, height: 100 });
    expect(data).not.toHaveProperty('id');
    expect(ctx.setPreview).toHaveBeenLastCalledWith(null);
    expect(ctx.select).toHaveBeenCalledWith(['new-id']);
    expect(ctx.setActiveTool).toHaveBeenCalledWith(BOARD_SELECT_TOOL_ID);
  });

  it('draws against the drag direction too', () => {
    const shape = tool('shape');
    const ctx = makeCtx();
    shape.onPointerDown?.(ev(200, 100), ctx);
    shape.onPointerUp?.(ev(0, 0), ctx);
    expect(ctx.addElement.mock.calls[0]![1]).toMatchObject({
      x: 100,
      y: 50,
      width: 200,
      height: 100,
    });
  });

  it('places a 160 x 100 shape centred on a click without a drag', () => {
    const shape = tool('shape');
    const ctx = makeCtx();
    shape.onPointerDown?.(ev(300, 200), ctx);
    shape.onPointerUp?.(ev(301, 200), ctx);
    expect(ctx.addElement.mock.calls[0]![1]).toMatchObject({
      type: 'rect',
      x: 300,
      y: 200,
      width: 160,
      height: 100,
    });
  });

  it('uses the kind chosen with setShapeToolKind for the next shape', () => {
    setShapeToolKind('ellipse');
    const shape = tool('shape');
    const ctx = makeCtx();
    shape.onPointerDown?.(ev(0, 0), ctx);
    shape.onPointerUp?.(ev(80, 40), ctx);
    expect(ctx.addElement.mock.calls[0]![1]).toMatchObject({ type: 'ellipse' });
  });

  it('ignores a release it never saw the press of, and adds nothing when read-only', () => {
    const shape = tool('shape');
    const ctx = makeCtx();
    shape.onPointerUp?.(ev(10, 10), ctx);
    expect(ctx.addElement).not.toHaveBeenCalled();

    const reader = { ...makeCtx(), readOnly: true, addElement: vi.fn((..._args: unknown[]) => '') };
    shape.onPointerDown?.(ev(0, 0), reader);
    shape.onPointerUp?.(ev(100, 100), reader);
    expect(reader.select).not.toHaveBeenCalled();
    expect(reader.setActiveTool).not.toHaveBeenCalled();
  });
});

describe('text tool', () => {
  it('adds a text where the pointer was released, selects it and opens its editor', () => {
    const text = tool('text');
    const ctx = makeCtx();
    text.onPointerDown?.(ev(40, 60), ctx);
    expect(ctx.addElement).not.toHaveBeenCalled();
    text.onPointerUp?.(ev(41, 61), ctx);

    expect(ctx.addElement).toHaveBeenCalledTimes(1);
    const [kind, data] = ctx.addElement.mock.calls[0] as unknown as [
      string,
      Record<string, unknown>,
    ];
    expect(kind).toBe('additional-text');
    // In the board's family, which the host chose (`BoardSurfaceProps.fontFamily`).
    expect(data).toMatchObject({ x: 40, y: 60, fontFamily: 'Board Sans' });
    expect(typeof data.text).toBe('string');
    expect(ctx.select).toHaveBeenCalledWith(['new-id']);
    expect(ctx.setActiveTool).toHaveBeenCalledWith(BOARD_SELECT_TOOL_ID);
    expect(ctx.editText).toHaveBeenCalledWith('new-id');
  });

  it('does nothing when no element was created', () => {
    const text = tool('text');
    const ctx = { ...makeCtx(), addElement: vi.fn((..._args: unknown[]) => '') };
    text.onPointerDown?.(ev(1, 1), ctx);
    text.onPointerUp?.(ev(1, 1), ctx);
    expect(ctx.editText).not.toHaveBeenCalled();
    expect(ctx.select).not.toHaveBeenCalled();
  });
});

describe('a cancelled gesture', () => {
  it('creates no shape and clears the preview', () => {
    const shape = tool('shape');
    const ctx = makeCtx();
    shape.onPointerDown?.(ev(0, 0), ctx);
    shape.onPointerMove?.(ev(50, 50), ctx);
    shape.onPointerCancel?.(ev(50, 50), ctx);
    expect(ctx.setPreview).toHaveBeenLastCalledWith(null);
    // A release that follows (it should not) has nothing to finish.
    shape.onPointerUp?.(ev(50, 50), ctx);
    expect(ctx.addElement).not.toHaveBeenCalled();
  });

  it('creates no text', () => {
    const text = tool('text');
    const ctx = makeCtx();
    text.onPointerDown?.(ev(10, 10), ctx);
    text.onPointerCancel?.(ev(10, 10), ctx);
    expect(ctx.addElement).not.toHaveBeenCalled();
    expect(ctx.editText).not.toHaveBeenCalled();
  });

  it('stops the hand from panning', () => {
    const hand = tool('hand');
    const ctx = makeCtx();
    hand.onPointerDown?.(ev(0, 0), ctx);
    hand.onPointerCancel?.(ev(0, 0), ctx);
    hand.onPointerMove?.(ev(20, 20), ctx);
    expect(ctx.panBy).not.toHaveBeenCalled();
  });
});
