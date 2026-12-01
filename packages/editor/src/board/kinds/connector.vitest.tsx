// SPDX-License-Identifier: AGPL-3.0-only
import { act, render, waitFor } from '@testing-library/react';
import Konva from 'konva';
import { useEffect } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';

import { BOARD_COLORS } from '../boardColors.js';
import { BoardSurface, type BoardChromeApi } from '../BoardSurface.js';
import {
  BOARD_SELECT_TOOL_ID,
  getBoardTools,
  registerBoardTool,
  type BoardToolContext,
} from '../tools.js';
import { registerWhiteboardConfig } from '../whiteboardConfig.js';
import {
  CONNECTOR_STATE_KEY,
  connectorBounds,
  connectorRoute,
  connectorTool,
  registerConnectorKind,
  type Connector,
} from './connector.js';
import { registerPenStrokeKind } from './penStroke.js';
import { registerStickyNoteKind, type StickyNote } from './stickyNote.js';
import { applyOperation } from '../../ai/applyOperation.js';
import { pagePersistedStateKeys } from '../../collab/pageElementStateKeys.js';
import { readPages, updatePageStateById } from '../../collab/pagesDoc.js';
import { loadCanvasConfig } from '../../configs/configLoader.js';
import { renderKindItem } from '../../components/kindRenderers.js';
import { useCanvasStore } from '../../stores/CanvasStoreProvider.js';
import { hostElementKind } from '../../utils/elementKinds.js';
import { messages } from '../../i18n/messages.js';
import { layerLabel } from '../../utils/layerLabels.js';
import { createCanvasEditorStore } from '../../stores/createCanvasEditorStore.js';
import { createCanvasCommands } from '../../utils/canvasCommands.js';
import { installNapiStageBridge } from '../../testing/napiStageBridge.js';

import type { BaseCanvasState } from '../../configs/factory/baseTypes.js';
import type { LayoutResult } from '../../configs/types.js';
import type { CanvasItem } from '../../utils/canvasLayerManager.js';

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
  registerStickyNoteKind();
  registerPenStrokeKind();
  registerConnectorKind();
  registerWhiteboardConfig();
}, 120_000);
afterAll(() => restoreBridge());

const conn = (over: Partial<Connector> = {}): Connector => ({
  id: 'c1',
  from: { elementId: 'a', side: null, lastPoint: [100, 30] },
  to: { elementId: 'b', side: null, lastPoint: [300, 30] },
  routing: 'straight',
  heads: ['none', 'arrow'],
  color: '#1f2937',
  width: 4,
  dash: false,
  label: '',
  ...over,
});
const rects: Record<string, { x: number; y: number; width: number; height: number }> = {
  a: { x: 0, y: 0, width: 100, height: 60 },
  b: { x: 300, y: 0, width: 100, height: 60 },
};
const rectOf = (id: string) => rects[id] ?? null;

describe('connector kind', () => {
  it('keeps the permanent state key and registers once, with the tool on c', () => {
    expect(CONNECTOR_STATE_KEY).toBe('connectors');
    registerConnectorKind();
    const first = hostElementKind('connector');
    expect(first?.stateKey).toBe('connectors');
    registerConnectorKind();
    expect(hostElementKind('connector')).toBe(first);
    const tools = getBoardTools().filter((t) => t.id === 'connector');
    expect(tools).toHaveLength(1);
    expect(tools[0]!.shortcut).toBe('c');
    expect(tools[0]!.writes).toBe(true);
  });

  it('draws a node for the item and has a neutral layer name', () => {
    const ctx = { state: {}, handlers: { actions: {} } } as never;
    expect(renderKindItem({ id: 'c1', type: 'connector', data: conn() } as never, ctx)).not.toBe(
      null
    );
    expect(layerLabel({ id: 'c1', type: 'connector', data: conn() } as never, {})).toBe(
      messages().board.connector
    );
  });

  it('survives a reload: the whiteboard page carries and persists the list', async () => {
    expect(pagePersistedStateKeys()).toContain('connectors');
    const config = await loadCanvasConfig('whiteboard');
    expect(config.createInitialState({ connectors: [conn()] }).connectors).toEqual([conn()]);
    expect(config.createInitialState({}).connectors).toEqual([]);
  });

  it('routes from the current boxes of the bound elements', () => {
    expect(connectorRoute(conn(), rectOf)).toEqual([100, 30, 300, 30]);
    const moved = (id: string) => (id === 'b' ? { ...rects.b!, y: 100 } : rectOf(id));
    expect(connectorRoute(conn(), moved)).toEqual([100, 30, 300, 130]);
  });

  it('draws a missing element at its lastPoint, and a free end at its point', () => {
    expect(connectorRoute(conn(), () => null)).toEqual([100, 30, 300, 30]);
    expect(connectorRoute(conn({ to: { point: [500, 90] } }), () => null).slice(-2)).toEqual([
      500, 90,
    ]);
  });

  it('bounds are the route polyline plus half the stroke, or the head size when there is a head', () => {
    expect(connectorBounds(conn({ heads: ['none', 'none'] }), rectOf)).toEqual({
      x: 98,
      y: 28,
      width: 204,
      height: 4,
    });
    expect(connectorBounds(conn(), rectOf)).toEqual({ x: 84, y: 14, width: 232, height: 32 });
  });

  it('dependents are the connectors bound to a removed element', () => {
    const kind = hostElementKind('connector')!;
    const state = {
      connectors: [
        conn(),
        conn({
          id: 'c2',
          from: { point: [0, 0] },
          to: { elementId: 'z', side: null, lastPoint: [1, 1] },
        }),
        conn({ id: 'c3', from: { point: [0, 0] }, to: { point: [5, 5] } }),
      ],
    };
    expect(kind.dependents!(state, new Set(['b']))).toEqual(['c1']);
    expect(kind.dependents!(state, new Set(['a', 'z']))).toEqual(['c1', 'c2']);
    expect(kind.dependents!(state, new Set(['q']))).toEqual([]);
  });

  it('moves only free ends when the connector itself moves, and duplicates likewise', () => {
    const kind = hostElementKind('connector')!;
    const half = conn({ to: { point: [10, 10] } });
    expect(kind.nudge!(half, { x: 5, y: 1 })).toEqual({ to: { point: [15, 11] } });
    expect(kind.nudge!(conn(), { x: 5, y: 1 })).toEqual({});
    expect(kind.duplicate!(half, 'c9' as never, { x: 24, y: 24 } as never)).toEqual({
      ...half,
      id: 'c9',
      to: { point: [34, 34] },
    });
  });
});

describe('deleting an element through the delete door', () => {
  it('removes the connectors bound to it in the same history step', async () => {
    const config = await loadCanvasConfig('whiteboard');
    const note = (id: string): StickyNote => ({
      id,
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      color: 'yellow',
      text: '',
    });
    let state = config.createInitialState({
      stickyNotes: [note('a'), note('b')],
      connectors: [conn(), conn({ id: 'c2', to: { point: [1, 1] } })],
      layerOrder: ['a', 'b', 'c1', 'c2'],
    }) as Record<string, unknown>;
    const setState = (next: unknown) => {
      state = typeof next === 'function' ? next(state) : { ...state, ...(next as object) };
    };
    const actions = config.createActions(
      () => state,
      setState,
      () => {},
      () => {},
      {}
    );
    const store = createCanvasEditorStore();
    const batches: string[] = [];
    const commands = createCanvasCommands<BaseCanvasState>({
      store,
      getState: () => state as unknown as BaseCanvasState,
      setState: setState as never,
      saveToHistory: vi.fn(),
      runHistoryBatch: (fn) => {
        batches.push('batch');
        fn();
      },
      getActions: () => actions as never,
      template: () => null,
      getRenderList: () => [] as CanvasItem[],
      getStage: () => null,
      logicalScale: () => 1,
      getElements: () => [],
      getLayout: () => ({}) as LayoutResult,
      isReadOnly: () => false,
      getPageSize: () => ({ width: 1000, height: 500 }),
    });
    store.getState().setSelectedLayers(['b']);
    commands.remove();
    expect((state.stickyNotes as StickyNote[]).map((n) => n.id)).toEqual(['a']);
    expect((state.connectors as Connector[]).map((c) => c.id)).toEqual(['c2']);
    expect(batches).toHaveLength(1);
  });
});

describe('connector tool', () => {
  const ctx = () => {
    const boxes: Record<string, unknown> = {
      a: rects.a,
      b: rects.b,
      pen: { x: 0, y: 200, width: 50, height: 50 },
    };
    const kinds: Record<string, string> = {
      a: 'stickyNote',
      b: 'shape',
      pen: 'penStroke',
      c1: 'connector',
    };
    const c = {
      camera: { x: 0, y: 0, zoom: 1 },
      readOnly: false,
      addElement: vi.fn(() => 'new-id'),
      select: vi.fn(),
      setActiveTool: vi.fn(),
      setPreview: vi.fn(),
      elementKind: (id: string) => kinds[id] ?? null,
      elementBounds: (id: string) => (kinds[id] === 'connector' ? null : (boxes[id] ?? null)),
    };
    return c as unknown as typeof c & BoardToolContext;
  };
  const at = (x: number, y: number, targetId: string | null = null) => ({
    world: { x, y },
    screen: { x, y },
    shift: false,
    alt: false,
    mod: false,
    pressure: 0.5,
    targetId,
  });
  const added = (c: ReturnType<typeof ctx>) =>
    (c.addElement.mock.calls[0] as unknown as [string, Omit<Connector, 'id'>])[1];

  it('binds both ends when dragged from element to element, with lastPoint at the anchors', () => {
    const c = ctx();
    connectorTool.onPointerDown!(at(50, 30, 'a'), c);
    connectorTool.onPointerMove!(at(200, 30, null), c);
    connectorTool.onPointerUp!(at(350, 30, 'b'), c);
    expect(c.addElement).toHaveBeenCalledTimes(1);
    const data = added(c);
    expect((c.addElement.mock.calls[0] as unknown as [string])[0]).toBe('connector');
    expect(data.from).toEqual({ elementId: 'a', side: null, lastPoint: [100, 30] });
    expect(data.to).toEqual({ elementId: 'b', side: null, lastPoint: [300, 30] });
    expect(data.heads).toEqual(['none', 'arrow']);
    expect(data.color).toBe(BOARD_COLORS.ink);
    expect(c.setPreview).toHaveBeenLastCalledWith(null);
  });

  it('ends on free ground as a point', () => {
    const c = ctx();
    connectorTool.onPointerDown!(at(50, 30, 'a'), c);
    connectorTool.onPointerUp!(at(700, 400), c);
    expect(added(c).to).toEqual({ point: [700, 400] });
  });

  it('never binds to a connector or a pen stroke', () => {
    const c = ctx();
    connectorTool.onPointerDown!(at(10, 210, 'pen'), c);
    connectorTool.onPointerUp!(at(600, 600, 'c1'), c);
    const data = added(c);
    expect(data.from).toEqual({ point: [10, 210] });
    expect(data.to).toEqual({ point: [600, 600] });
  });

  it('highlights a valid target under the pointer while dragging, and nothing for an invalid one', () => {
    const c = ctx();
    const rectsDrawn = (): number => {
      const node = c.setPreview.mock.calls.at(-1)![0] as { props: { children: unknown[] } };
      return node.props.children.filter((n) => (n as { key: string }).key.startsWith('target-'))
        .length;
    };
    connectorTool.onPointerDown!(at(10, 10), c);
    connectorTool.onPointerMove!(at(350, 30, 'b'), c);
    expect(rectsDrawn()).toBe(1);
    connectorTool.onPointerMove!(at(10, 210, 'pen'), c);
    expect(rectsDrawn()).toBe(0);
    connectorTool.onPointerCancel!(at(10, 210), c);
  });

  it('a click, a drag onto the same element and a cancel write nothing', () => {
    const c = ctx();
    connectorTool.onPointerDown!(at(500, 500), c);
    connectorTool.onPointerUp!(at(501, 501), c);
    connectorTool.onPointerDown!(at(10, 10, 'a'), c);
    connectorTool.onPointerUp!(at(20, 20, 'a'), c);
    connectorTool.onPointerDown!(at(10, 10), c);
    connectorTool.onPointerCancel!(at(900, 900), c);
    connectorTool.onPointerUp!(at(900, 900), c);
    expect(c.addElement).not.toHaveBeenCalled();
  });
});

// ── mounted ────────────────────────────────────────────────────────────────────────────────────

const settle = () => act(async () => {});
const note = (id: string, x: number): StickyNote => ({
  id,
  x,
  y: 100,
  width: 100,
  height: 100,
  color: 'yellow',
  text: id,
});
const pageOf = (doc: Y.Doc) => readPages(doc)[0]!;
const connectorsOf = (doc: Y.Doc) => pageOf(doc).state.connectors as Connector[];
const notesOf = (doc: Y.Doc) => (pageOf(doc).state.stickyNotes ?? []) as StickyNote[];

registerBoardTool({
  id: BOARD_SELECT_TOOL_ID,
  label: () => 'Select',
  icon: () => null,
  shortcut: 'v',
  cursor: 'default',
  writes: false,
});
/** Moves note `a` on a press: a local edit of the element only. */
registerBoardTool({
  id: 'move-a',
  label: () => 'Move',
  icon: () => null,
  shortcut: null,
  cursor: 'default',
  writes: true,
  onPointerDown: (_e, ctx) => ctx.updateElement('a', { y: 400 }),
});

let probedStore: ReturnType<typeof useCanvasStore> | null = null;
function Probe({ api, into }: { api: BoardChromeApi; into: { current: BoardChromeApi | null } }) {
  probedStore = useCanvasStore();
  useEffect(() => {
    into.current = api;
  });
  return null;
}

async function board() {
  const docA = new Y.Doc();
  docA.clientID = 2;
  const first = render(
    <BoardSurface
      ydoc={docA}
      provider={null}
      isSynced
      readOnly={false}
      label="B"
      renderChrome={() => null}
    />
  );
  await settle();
  first.unmount();
  const page = pageOf(docA);
  docA.transact(
    () =>
      updatePageStateById(docA, page.id, {
        stickyNotes: [note('a', 100), note('b', 500)],
        connectors: [
          conn({
            from: { elementId: 'a', side: null, lastPoint: [150, 100] },
            to: { elementId: 'b', side: null, lastPoint: [999, 999] },
          }),
        ],
      }),
    'seed'
  );
  const docB = new Y.Doc();
  docB.clientID = 1;
  Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));
  docA.on('update', (u: Uint8Array, origin: unknown) => {
    if (origin !== 'net') Y.applyUpdate(docB, u, 'net');
  });
  docB.on('update', (u: Uint8Array, origin: unknown) => {
    if (origin !== 'net') Y.applyUpdate(docA, u, 'net');
  });
  const api: { current: BoardChromeApi | null } = { current: null };
  const view = render(
    <BoardSurface
      ydoc={docA}
      provider={null}
      isSynced
      readOnly={false}
      label="B"
      renderChrome={(a) => <Probe api={a} into={api} />}
    />
  );
  await settle();
  const press = () => {
    const el = view.getByTestId('board-surface');
    const Ctor = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
    const ev = new Ctor('pointerdown', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 });
    if (!('pointerId' in ev)) Object.defineProperty(ev, 'pointerId', { value: 1 });
    act(() => {
      el.dispatchEvent(ev);
    });
  };
  return { docA, docB, api, press, page, unmount: view.unmount };
}

const nodeOf = (id: string) => {
  for (const stage of Konva.stages) {
    const found = stage.findOne(`#${id}`);
    if (found) return found as Konva.Group;
  }
  return null;
};
const routeOf = (id: string): number[] | null => {
  const line = nodeOf(id)?.findOne<Konva.Line>('Line');
  return line ? [...line.points()] : null;
};

describe('connectors on a mounted board', () => {
  it('follows a moved element and writes only that element', async () => {
    const { docA, api, press, unmount } = await board();
    await waitFor(() => expect(routeOf('c1')).toEqual([150, 100, 450, 100]), { timeout: 10_000 });
    const before = JSON.stringify(connectorsOf(docA));
    act(() => api.current!.setActiveTool('move-a'));
    press();
    await waitFor(() => expect(notesOf(docA).find((n) => n.id === 'a')!.y).toBe(400), {
      timeout: 10_000,
    });
    expect(JSON.stringify(connectorsOf(docA))).toBe(before);
    await waitFor(() => expect(routeOf('c1')).toEqual([150, 400, 450, 100]), { timeout: 10_000 });
    unmount();
  }, 60_000);

  it('draws to lastPoint when the bound element is deleted by a peer, without an error', async () => {
    const { docA, docB, unmount } = await board();
    await waitFor(() => expect(routeOf('c1')).toEqual([150, 100, 450, 100]), { timeout: 10_000 });
    const page = pageOf(docB);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await act(async () => {
        docB.transact(
          () =>
            updatePageStateById(docB, page.id, {
              stickyNotes: notesOf(docB).filter((n) => n.id !== 'b'),
            }),
          'b-delete'
        );
      });
      expect(notesOf(docA).map((n) => n.id)).toEqual(['a']);
      // The end moves to its lastPoint, which differs from where the live element was.
      await waitFor(() => expect(routeOf('c1')).toEqual([150, 100, 999, 999]), {
        timeout: 10_000,
      });
      expect(connectorsOf(docA)).toHaveLength(1);
      expect(errors).not.toHaveBeenCalled();
    } finally {
      errors.mockRestore();
    }
    unmount();
  }, 60_000);

  it('an AI remove-element of a bound element removes its connector in one batch', async () => {
    const config = await loadCanvasConfig('whiteboard');
    const note = (id: string): StickyNote => ({
      id,
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      color: 'yellow',
      text: '',
    });
    let state = config.createInitialState({
      stickyNotes: [note('a'), note('b')],
      connectors: [conn(), conn({ id: 'c2', to: { point: [1, 1] } })],
    }) as Record<string, unknown>;
    const setState = (next: unknown) => {
      state = typeof next === 'function' ? next(state) : { ...state, ...(next as object) };
    };
    const batches: number[] = [];
    const actions = {
      ...config.createActions(
        () => state,
        setState,
        () => {},
        () => {},
        {}
      ),
      runHistoryBatch: (fn: () => void) => {
        batches.push(1);
        fn();
      },
    };
    const result = applyOperation(
      { kind: 'remove-element', elementId: 'b' } as never,
      actions as never,
      () => state as never,
      {} as never
    );
    expect(result.ok).toBe(true);
    expect((state.stickyNotes as StickyNote[]).map((n) => n.id)).toEqual(['a']);
    expect((state.connectors as Connector[]).map((c) => c.id)).toEqual(['c2']);
    expect(batches).toHaveLength(1);
  });

  it('deletes the connectors bound to a deleted element in one undo step', async () => {
    const { docA, docB, api, unmount } = await board();
    await waitFor(() => expect(nodeOf('b')).not.toBeNull(), { timeout: 10_000 });
    act(() => probedStore!.getState().selectLayer('b', false));
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });
    await waitFor(() => expect(notesOf(docA).map((n) => n.id)).toEqual(['a']), { timeout: 10_000 });
    for (const doc of [docA, docB]) {
      expect(connectorsOf(doc)).toEqual([]);
      expect(notesOf(doc).map((n) => n.id)).toEqual(['a']);
    }
    await waitFor(() => expect(api.current!.canUndo).toBe(true), { timeout: 10_000 });
    act(() => api.current!.undo());
    await settle();
    for (const doc of [docA, docB]) {
      expect(
        notesOf(doc)
          .map((n) => n.id)
          .sort()
      ).toEqual(['a', 'b']);
      expect(connectorsOf(doc).map((c) => c.id)).toEqual(['c1']);
    }
    unmount();
  }, 60_000);
});
