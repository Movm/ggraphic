// SPDX-License-Identifier: AGPL-3.0-only
import { act, render, waitFor } from '@testing-library/react';
import Konva from 'konva';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';

import { BOARD_COLORS } from '../boardColors.js';
import { BoardSurface } from '../BoardSurface.js';
import {
  BOARD_SELECT_TOOL_ID,
  getBoardTools,
  registerBoardTool,
  type BoardToolContext,
} from '../tools.js';
import { registerWhiteboardConfig } from '../whiteboardConfig.js';
import {
  PEN_STATE_KEY,
  penStrokeBounds,
  penStrokeTool,
  registerPenStrokeKind,
  type PenStroke,
} from './penStroke.js';
import { PEN_MAX_POINTS } from '../simplifyPoints.js';
import { pagePersistedStateKeys } from '../../collab/pageElementStateKeys.js';
import { readPages, updatePageStateById } from '../../collab/pagesDoc.js';
import { loadCanvasConfig } from '../../configs/configLoader.js';
import { registerKindRenderers, renderKindItem } from '../../components/kindRenderers.js';
import { hostElementKind } from '../../utils/elementKinds.js';
import { messages } from '../../i18n/messages.js';
import { layerLabel } from '../../utils/layerLabels.js';
import { installNapiStageBridge } from '../../testing/napiStageBridge.js';

vi.mock('use-image', async () => {
  const { Image, createCanvas } = await import('@napi-rs/canvas');
  const bitmap = new Image();
  bitmap.src = createCanvas(4, 4).toBuffer('image/png');
  return { default: (url: string) => (url ? [bitmap, 'loaded'] : [undefined, 'loading']) };
});

Object.defineProperty(document, 'fonts', {
  configurable: true,
  value: { check: () => true, load: async () => [], ready: Promise.resolve(), add() {} },
});

let restoreBridge: () => void;
beforeAll(async () => {
  restoreBridge = installNapiStageBridge();
  registerPenStrokeKind();
  registerWhiteboardConfig();
}, 120_000);
afterAll(() => restoreBridge());

const stroke = (over: Partial<PenStroke> = {}): PenStroke => ({
  id: 's1',
  x: 10,
  y: 20,
  points: [0, 0, 30, 40],
  color: '#1f2937',
  width: 4,
  ...over,
});

describe('pen stroke kind', () => {
  it('keeps the permanent state key', () => {
    expect(PEN_STATE_KEY).toBe('penStrokes');
  });

  it('registers once, with the pen tool on p', () => {
    registerPenStrokeKind();
    const first = hostElementKind('penStroke');
    expect(first?.stateKey).toBe('penStrokes');
    registerPenStrokeKind();
    expect(hostElementKind('penStroke')).toBe(first);
    const pens = getBoardTools().filter((t) => t.id === 'pen');
    expect(pens).toHaveLength(1);
    expect(pens[0]!.shortcut).toBe('p');
    expect(pens[0]!.writes).toBe(true);
  });

  it('keeps its renderer next to other kinds', () => {
    registerPenStrokeKind();
    registerKindRenderers({ other: () => null } as never);
    const ctx = { handlers: { actions: {} } } as never;
    expect(renderKindItem({ id: 's1', type: 'penStroke', data: stroke() } as never, ctx)).not.toBe(
      null
    );
  });

  it('duplicates shifted by the offset and moves by nudge and orient', () => {
    const kind = hostElementKind('penStroke')!;
    expect(kind.duplicate!(stroke(), 's2' as never, { x: 24, y: 24 } as never)).toEqual(
      stroke({ id: 's2', x: 34, y: 44 })
    );
    expect(kind.nudge!(stroke(), { x: 1, y: -1 })).toEqual({ x: 11, y: 19 });
  });

  it('has a neutral layer name', () => {
    expect(layerLabel({ id: 's1', type: 'penStroke', data: stroke() } as never, {})).toBe(
      messages().board.penStroke
    );
  });

  it('computes bounds from x/y (top-left) and the points, grown by half the width', () => {
    expect(penStrokeBounds(stroke())).toEqual({ x: 8, y: 18, width: 34, height: 44 });
  });

  it('survives a reload: the whiteboard page carries and persists the list', async () => {
    expect(pagePersistedStateKeys()).toContain('penStrokes');
    const config = await loadCanvasConfig('whiteboard');
    expect(config.createInitialState({ penStrokes: [stroke()] }).penStrokes).toEqual([stroke()]);
    expect(config.createInitialState({}).penStrokes).toEqual([]);
  });

  it('gives the page actions to update and remove a stroke', async () => {
    const config = await loadCanvasConfig('whiteboard');
    let state = config.createInitialState({ penStrokes: [stroke()] }) as Record<string, unknown>;
    const actions = config.createActions(
      () => state,
      (partial: unknown) => {
        state =
          typeof partial === 'function' ? partial(state) : { ...state, ...(partial as object) };
      },
      () => {},
      () => {},
      {}
    ) as Record<string, (...a: unknown[]) => void>;
    actions.updatePenStroke!('s1', { x: 99 });
    expect((state.penStrokes as PenStroke[])[0]!.x).toBe(99);
    actions.removePenStroke!('s1');
    expect(state.penStrokes).toEqual([]);
  });
});

describe('pen tool', () => {
  const ctx = (zoom = 1) => {
    const c = {
      camera: { x: 0, y: 0, zoom },
      readOnly: false,
      addElement: vi.fn(() => 'new-id'),
      select: vi.fn(),
      setActiveTool: vi.fn(),
      setPreview: vi.fn(),
    };
    return c as typeof c & BoardToolContext;
  };
  const at = (x: number, y: number) => ({
    world: { x, y },
    screen: { x, y },
    shift: false,
    alt: false,
    mod: false,
    pressure: 0.5,
    targetId: null,
  });

  it('writes nothing while dragging and exactly once on pointer up, relative to the top-left', () => {
    const c = ctx();
    penStrokeTool.onPointerDown!(at(100, 200), c);
    for (let i = 1; i <= 20; i++) penStrokeTool.onPointerMove!(at(100 + i * 5, 200 + 40), c);
    expect(c.addElement).not.toHaveBeenCalled();
    expect(c.setPreview).toHaveBeenCalled();
    penStrokeTool.onPointerUp!(at(200, 240), c);
    expect(c.addElement).toHaveBeenCalledTimes(1);
    const [kind, data] = (c.addElement.mock.calls[0] ?? []) as unknown as [string, PenStroke];
    expect(kind).toBe('penStroke');
    expect(data.x).toBe(100);
    expect(data.y).toBe(200);
    expect(data.color).toBe(BOARD_COLORS.pen);
    expect(data.points.slice(0, 2)).toEqual([0, 0]);
    expect(data.points.every((v, i) => (i % 2 === 0 ? v >= 0 : v >= 0))).toBe(true);
    expect(c.setPreview).toHaveBeenLastCalledWith(null);
  });

  it('a pointer cancel writes nothing and clears the preview', () => {
    const c = ctx();
    penStrokeTool.onPointerDown!(at(10, 10), c);
    penStrokeTool.onPointerMove!(at(30, 30), c);
    penStrokeTool.onPointerCancel!(at(30, 30), c);
    expect(c.addElement).not.toHaveBeenCalled();
    expect(c.setPreview).toHaveBeenLastCalledWith(null);
    penStrokeTool.onPointerUp!(at(30, 30), c);
    expect(c.addElement).not.toHaveBeenCalled();
  });

  it('a click leaves a dot', () => {
    const c = ctx();
    penStrokeTool.onPointerDown!(at(50, 60), c);
    penStrokeTool.onPointerUp!(at(50, 60), c);
    const data = (c.addElement.mock.calls[0] as unknown as [string, PenStroke])[1];
    expect(data.points).toEqual([0, 0, 0, 0]);
    expect(data.x).toBe(50);
  });

  it('hands the preview a fresh, longer array on each move', () => {
    const c = ctx();
    const seen: number[][] = [];
    c.setPreview.mockImplementation(((node: { props?: { points: number[] } } | null) => {
      if (node?.props) seen.push(node.props.points);
    }) as never);
    penStrokeTool.onPointerDown!(at(0, 0), c);
    penStrokeTool.onPointerMove!(at(10, 0), c);
    penStrokeTool.onPointerMove!(at(20, 5), c);
    expect(seen).toHaveLength(2);
    expect(seen[1]).not.toBe(seen[0]);
    expect(seen[1]!.length).toBeGreaterThan(seen[0]!.length);
    penStrokeTool.onPointerCancel!(at(20, 5), c);
  });

  it('drops points closer than the tolerance', () => {
    const c = ctx();
    penStrokeTool.onPointerDown!(at(0, 0), c);
    penStrokeTool.onPointerMove!(at(0.1, 0.1), c);
    expect(c.setPreview).not.toHaveBeenCalled();
    penStrokeTool.onPointerCancel!(at(0, 0), c);
  });

  it('caps a very long scribble at PEN_MAX_POINTS', () => {
    const c = ctx();
    penStrokeTool.onPointerDown!(at(0, 0), c);
    for (let i = 1; i < 12_000; i++) {
      penStrokeTool.onPointerMove!(at(i, (i * 7919) % 500), c);
    }
    penStrokeTool.onPointerUp!(at(12_000, 0), c);
    const data = (c.addElement.mock.calls[0] as unknown as [string, PenStroke])[1];
    expect(data.points.length / 2).toBeLessThanOrEqual(PEN_MAX_POINTS);
    expect(data.points.length).toBeGreaterThan(2);
  });
});

describe('pen on a mounted board', () => {
  const settle = () => act(async () => {});

  async function seeded(readOnly: boolean) {
    const doc = new Y.Doc();
    const first = render(
      <BoardSurface
        ydoc={doc}
        provider={null}
        isSynced
        readOnly={false}
        label="B"
        renderChrome={() => null}
      />
    );
    await settle();
    first.unmount();
    const page = readPages(doc)[0]!;
    doc.transact(() => updatePageStateById(doc, page.id, { penStrokes: [stroke()] }), 'seed');
    const tools: { current: readonly { id: string }[] } = { current: [] };
    const view = render(
      <BoardSurface
        ydoc={doc}
        provider={null}
        isSynced
        readOnly={readOnly}
        label="B"
        renderChrome={(a) => {
          tools.current = a.tools;
          return null;
        }}
      />
    );
    await settle();
    return { doc, tools, view };
  }

  it('draws a stroke as a node found by its id', async () => {
    registerBoardTool({
      id: BOARD_SELECT_TOOL_ID,
      label: () => 'Select',
      icon: () => null,
      shortcut: 'v',
      cursor: 'default',
      writes: false,
    });
    const { view } = await seeded(false);
    await waitFor(() => expect(Konva.stages.some((s) => s.findOne('#s1'))).toBe(true));
    view.unmount();
  }, 60_000);

  it('hides the pen from a reader', async () => {
    const { tools, view } = await seeded(true);
    expect(tools.current.map((t) => t.id)).not.toContain('pen');
    view.unmount();
  }, 60_000);
});
