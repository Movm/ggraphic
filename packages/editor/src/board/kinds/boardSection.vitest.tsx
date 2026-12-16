// SPDX-License-Identifier: AGPL-3.0-only
import { act, render, waitFor } from '@testing-library/react';
import Konva from 'konva';
import { useEffect } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';

import { BoardSurface, type BoardChromeApi } from '../BoardSurface.js';
import {
  BOARD_SELECT_TOOL_ID,
  getBoardTools,
  registerBoardTool,
  type BoardToolContext,
} from '../tools.js';
import { registerWhiteboardConfig } from '../whiteboardConfig.js';
import {
  SECTION_STATE_KEY,
  boardSectionTool,
  elementsInside,
  registerBoardSectionKind,
  type BoardSection,
} from './boardSection.js';
import { registerStickyNoteKind, type StickyNote } from './stickyNote.js';
import { pagePersistedStateKeys } from '../../collab/pageElementStateKeys.js';
import { readPages, updatePageStateById } from '../../collab/pagesDoc.js';
import { loadCanvasConfig } from '../../configs/configLoader.js';
import { useCanvasStore } from '../../stores/CanvasStoreProvider.js';
import { installNapiStageBridge } from '../../testing/napiStageBridge.js';
import { buildCanvasItems, buildSortedRenderList } from '../../utils/canvasLayerManager.js';
import { duplicateElementInState, insertInstance } from '../../utils/duplicateElement.js';
import { createShape, type ShapeInstance } from '../../utils/shapes.js';
import { hostElementKind } from '../../utils/elementKinds.js';
import { layerLabel } from '../../utils/layerLabels.js';
import { messages } from '../../i18n/messages.js';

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
  registerBoardSectionKind();
  registerWhiteboardConfig();
}, 120_000);
afterAll(() => restoreBridge());
afterEach(() => {
  // A stage an earlier test left behind must not answer this one's lookups.
  [...Konva.stages].forEach((stage) => stage.destroy());
});

registerBoardTool({
  id: BOARD_SELECT_TOOL_ID,
  label: () => 'Select',
  icon: () => null,
  shortcut: 'v',
  cursor: 'default',
  writes: false,
});

const section = (over: Partial<BoardSection> = {}): BoardSection => ({
  id: 's1',
  x: 500,
  y: 400,
  width: 600,
  height: 400,
  title: 'Plan',
  color: 'white',
  ...over,
});
// Section s1 spans x 200..800, y 200..600.
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe('elementsInside', () => {
  it('takes what lies completely inside, edges included', () => {
    expect(
      elementsInside(section(), [
        { id: 'in', rect: box(300, 300, 100, 100) },
        { id: 'edge', rect: box(200, 200, 600, 400) },
      ])
    ).toEqual(['in', 'edge']);
  });

  it('leaves out an element that only overlaps, or lies outside', () => {
    expect(
      elementsInside(section(), [
        { id: 'overlap', rect: box(750, 300, 100, 100) },
        { id: 'outside', rect: box(900, 300, 50, 50) },
        { id: 'bigger', rect: box(100, 100, 900, 700) },
      ])
    ).toEqual([]);
  });

  it('never lists the section itself', () => {
    expect(elementsInside(section(), [{ id: 's1', rect: box(300, 300, 10, 10) }])).toEqual([]);
  });
});

describe('board section kind', () => {
  it('keeps the permanent state key', () => {
    expect(SECTION_STATE_KEY).toBe('boardSections');
  });

  it('registers once, however often it is called', () => {
    registerBoardSectionKind();
    const first = hostElementKind('boardSection');
    expect(first?.stateKey).toBe('boardSections');
    registerBoardSectionKind();
    expect(hostElementKind('boardSection')).toBe(first);
    expect(getBoardTools().filter((t) => t.id === 'section')).toHaveLength(1);
    expect(boardSectionTool.shortcut).toBe('f');
  });

  it('shows its title as layer content, and a neutral name when empty', () => {
    const kind = hostElementKind('boardSection')!;
    expect(kind.layerContent!(section({ title: ' Plan ' }) as never)).toBe('Plan');
    expect(layerLabel({ id: 's1', type: 'boardSection', data: section() } as never, {})).toContain(
      'Plan'
    );
    expect(
      layerLabel({ id: 's1', type: 'boardSection', data: section({ title: '' }) } as never, {})
    ).toBe(messages().board.boardSection);
  });

  it('duplicates shifted by the offset, with the new id', () => {
    const copy = hostElementKind('boardSection')!.duplicate!(
      section(),
      's2' as never,
      { x: 24, y: 24 } as never
    );
    expect(copy).toEqual(section({ id: 's2', x: 524, y: 424 }));
  });

  it('survives a reload: the whiteboard page carries and persists the list', async () => {
    expect(pagePersistedStateKeys()).toContain('boardSections');
    const config = await loadCanvasConfig('whiteboard');
    const state = config.createInitialState({ boardSections: [section()] }) as Record<
      string,
      unknown
    >;
    expect(state.boardSections).toEqual([section()]);
    expect(config.createInitialState({}).boardSections).toEqual([]);
  });

  it('gives the page actions to update and remove a section', async () => {
    const config = await loadCanvasConfig('whiteboard');
    let state = config.createInitialState({ boardSections: [section()] }) as Record<
      string,
      unknown
    >;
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
    actions.updateBoardSection!('s1', { title: 'Changed' });
    expect((state.boardSections as BoardSection[])[0]!.title).toBe('Changed');
    actions.removeBoardSection!('s1');
    expect(state.boardSections).toEqual([]);
  });
});

describe('section tool', () => {
  const ctx = () => {
    const c = {
      camera: { x: 0, y: 0, zoom: 1 },
      readOnly: false,
      addElement: vi.fn(() => 'new-id'),
      select: vi.fn(),
      editText: vi.fn(),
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

  it('a click places a default section behind everything and opens its title', () => {
    const c = ctx();
    boardSectionTool.onPointerDown!(at(300, 400), c);
    boardSectionTool.onPointerUp!(at(300, 400), c);
    expect(c.addElement).toHaveBeenCalledWith('boardSection', {
      x: 300,
      y: 400,
      width: 600,
      height: 400,
      title: '',
      color: 'white',
    });
    expect(c.select).toHaveBeenCalledWith(['new-id']);
    expect(c.setActiveTool).toHaveBeenCalledWith(BOARD_SELECT_TOOL_ID);
    expect(c.editText).toHaveBeenCalledWith('new-id');
  });

  it('a drag draws the section between its corners', () => {
    const c = ctx();
    boardSectionTool.onPointerDown!(at(100, 100), c);
    boardSectionTool.onPointerMove!(at(400, 300), c);
    expect(c.setPreview).toHaveBeenCalled();
    boardSectionTool.onPointerUp!(at(400, 300), c);
    expect(c.addElement).toHaveBeenCalledWith('boardSection', {
      x: 250,
      y: 200,
      width: 300,
      height: 200,
      title: '',
      color: 'white',
    });
  });

  it('a cancelled gesture adds nothing and clears the preview', () => {
    const c = ctx();
    boardSectionTool.onPointerDown!(at(10, 10), c);
    boardSectionTool.onPointerMove!(at(200, 200), c);
    boardSectionTool.onPointerCancel!(at(12, 12), c);
    expect(c.addElement).not.toHaveBeenCalled();
    expect(c.setPreview).toHaveBeenLastCalledWith(null);
  });
});

const note = (id: string, x: number, y: number): StickyNote => ({
  id,
  x,
  y,
  width: 100,
  height: 100,
  color: 'yellow',
  text: id,
});

const settle = () => act(async () => {});
const WAIT = { timeout: 10_000 };

let probedStore: ReturnType<typeof useCanvasStore> | null = null;

function Probe({ api, into }: { api: BoardChromeApi; into: { current: BoardChromeApi | null } }) {
  probedStore = useCanvasStore();
  useEffect(() => {
    into.current = api;
  });
  return null;
}

describe('board section on a mounted board', () => {
  async function mount(state: Record<string, unknown>) {
    const doc = new Y.Doc();
    const first = render(
      <BoardSurface
        ydoc={doc}
        provider={null}
        isSynced
        readOnly={false}
        label="Board"
        renderChrome={() => null}
      />
    );
    await settle();
    first.unmount();
    const page = readPages(doc)[0]!;
    doc.transact(() => updatePageStateById(doc, page.id, state), 'seed');
    const api: { current: BoardChromeApi | null } = { current: null };
    const view = render(
      <BoardSurface
        ydoc={doc}
        provider={null}
        isSynced
        readOnly={false}
        label="Board"
        renderChrome={(a) => <Probe api={a} into={api} />}
      />
    );
    await settle();
    const stateOf = () => readPages(doc)[0]!.state as Record<string, unknown>;
    return { doc, api, stateOf, unmount: view.unmount };
  }
  const nodeOf = (id: string) => {
    for (const stage of Konva.stages) {
      const found = stage.findOne(`#${id}`);
      if (found) return found;
    }
    return null;
  };
  const noteOf = (state: Record<string, unknown>, id: string) =>
    (state.stickyNotes as StickyNote[]).find((n) => n.id === id)!;

  /**
   * Presses on the section's empty area, drags it by (dx, dy) and lets go: a real Konva drag.
   *
   * A section carries what `elementPositions` lists inside it when the drag starts, and Konva
   * finds the pressed node on the layer's hit canvas, which it redraws on a later frame. So the
   * drag waits until every id in `carried` (what must move along) has a position and the press point hits the section;
   * pressing earlier lands on nothing (#262).
   */
  async function dragSection(dx: number, dy: number, carried: string[] = []) {
    const group = nodeOf('s1')!;
    const stage = group.getStage()!;
    const at = group.getAbsolutePosition();
    const from = { x: at.x + 550, y: at.y + 350 };
    await waitFor(() => {
      const positions = probedStore!.getState().elementPositions;
      for (const id of carried) expect(positions[id], id).toBeDefined();
      const hit = stage.getIntersection(from);
      expect(hit?.findAncestor('#s1') ?? null).toBe(group);
    }, WAIT);
    const fire = (target: EventTarget, type: string, p: { x: number; y: number }) =>
      act(() => {
        target.dispatchEvent(
          new MouseEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: p.x,
            clientY: p.y,
            buttons: 1,
          })
        );
      });
    await fire(stage.content, 'mousedown', from);
    await fire(window, 'mousemove', { x: from.x + 3, y: from.y + 3 });
    await fire(window, 'mousemove', { x: from.x + dx / 2, y: from.y + dy / 2 });
    await fire(window, 'mousemove', { x: from.x + dx, y: from.y + dy });
    await fire(window, 'mouseup', { x: from.x + dx, y: from.y + dy });
    await settle();
  }

  it('drags the elements inside along, in one undo step, and leaves the others', async () => {
    const { api, stateOf, unmount } = await mount({
      boardSections: [section()],
      stickyNotes: [note('in', 400, 400), note('out', 1200, 400)],
    });
    await waitFor(() => expect(nodeOf('in')).not.toBe(null), WAIT);
    await dragSection(100, 50, ['in']);
    expect(stateOf().boardSections).toEqual([section({ x: 600, y: 450 })]);
    expect(noteOf(stateOf(), 'in')).toMatchObject({ x: 500, y: 450 });
    expect(noteOf(stateOf(), 'out')).toMatchObject({ x: 1200, y: 400 });
    await waitFor(() => expect(api.current!.canUndo).toBe(true), WAIT);
    act(() => api.current!.undo());
    await settle();
    expect(stateOf().boardSections).toEqual([section()]);
    expect(noteOf(stateOf(), 'in')).toMatchObject({ x: 400, y: 400 });
    expect(noteOf(stateOf(), 'out')).toMatchObject({ x: 1200, y: 400 });
    expect(api.current!.canUndo).toBe(false);
    unmount();
  }, 60_000);

  it('leaves a locked element and an overlapping one where they are', async () => {
    const { stateOf, unmount } = await mount({
      boardSections: [section()],
      stickyNotes: [note('in', 400, 400), note('locked', 500, 300), note('overlap', 800, 400)],
      lockedLayerIds: ['locked'],
    });
    await waitFor(() => expect(nodeOf('locked')).not.toBe(null), WAIT);
    await dragSection(100, 50, ['in', 'locked', 'overlap']);
    expect(stateOf().boardSections).toEqual([section({ x: 600, y: 450 })]);
    expect(noteOf(stateOf(), 'in')).toMatchObject({ x: 500, y: 450 });
    expect(noteOf(stateOf(), 'locked')).toMatchObject({ x: 500, y: 300 });
    expect(noteOf(stateOf(), 'overlap')).toMatchObject({ x: 800, y: 400 });
    unmount();
  }, 60_000);

  it('does not carry another section', async () => {
    const { stateOf, unmount } = await mount({
      boardSections: [section(), section({ id: 's2', x: 400, y: 400, width: 200, height: 200 })],
    });
    await waitFor(() => expect(nodeOf('s2')).not.toBe(null), WAIT);
    await waitFor(() => expect(nodeOf('s1')).not.toBe(null), WAIT);
    await dragSection(100, 50, ['s2']);
    const sections = stateOf().boardSections as BoardSection[];
    expect(sections.find((s) => s.id === 's1')).toMatchObject({ x: 600, y: 450 });
    expect(sections.find((s) => s.id === 's2')).toMatchObject({ x: 400, y: 400 });
    unmount();
  }, 60_000);

  it('a shape carried by a section moves by exactly its delta and does not snap', async () => {
    const shape: ShapeInstance = { ...createShape('rect', 400, 400, '#6b7280'), id: 'shape-in' };
    // The shape is centred; a note outside whose left edge is 3 units off the shape's moved left edge: it would snap.
    const { stateOf, unmount } = await mount({
      boardSections: [section()],
      shapeInstances: [shape],
      stickyNotes: [note('ref', shape.x - shape.width / 2 + 100 + 3 + 50, 1200)],
    });
    await waitFor(() => expect(nodeOf('s1')).not.toBe(null), WAIT);
    const lines: number[] = [];
    const stop = probedStore!.subscribe((st) => lines.push(st.snapLines.length));
    await dragSection(100, 50, ['shape-in']);
    stop();
    const moved = (stateOf().shapeInstances as ShapeInstance[])[0]!;
    expect(moved.x).toBe(shape.x + 100);
    expect(moved.y).toBe(shape.y + 50);
    expect(Math.max(0, ...lines)).toBe(0);
    unmount();
  }, 60_000);

  it('adds a section at the back, above the sections already there', async () => {
    const { api, stateOf, unmount } = await mount({
      boardSections: [section()],
      stickyNotes: [note('in', 400, 400)],
      layerOrder: ['s1', 'in'],
    });
    act(() => api.current!.setActiveTool('section'));
    const el = document.querySelector('[data-testid="board-surface"]') as HTMLElement;
    const Ctor = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
    const press = (type: string) => {
      const ev = new Ctor(type, { bubbles: true, cancelable: true, clientX: 50, clientY: 50 });
      if (!('pointerId' in ev)) Object.defineProperty(ev, 'pointerId', { value: 1 });
      act(() => {
        el.dispatchEvent(ev);
      });
    };
    press('pointerdown');
    press('pointerup');
    await settle();
    const sections = stateOf().boardSections as BoardSection[];
    expect(sections).toHaveLength(2);
    const added = sections.find((s) => s.id !== 's1')!;
    expect(stateOf().layerOrder).toEqual(['s1', added.id, 'in']);
    unmount();
  }, 60_000);

  it('draws the section as a node found by its id', async () => {
    const { unmount } = await mount({ boardSections: [section()] });
    await waitFor(() => expect(nodeOf('s1')).not.toBe(null), WAIT);
    unmount();
  }, 60_000);
});

describe('a section stays behind on every insert', () => {
  const orderOf = async (state: Record<string, unknown>) => {
    const config = await loadCanvasConfig('whiteboard');
    return buildSortedRenderList(
      buildCanvasItems(config as never, state as never),
      (state.layerOrder as string[] | undefined) ?? []
    ).map((item) => item.id);
  };
  const base = (over: Record<string, unknown> = {}) =>
    ({
      boardSections: [section(), section({ id: 's2', x: 400, y: 400, width: 200, height: 200 })],
      stickyNotes: [note('a', 400, 400), note('b', 900, 900)],
      layerOrder: ['s1', 's2', 'a', 'b'],
      ...over,
    }) as Record<string, unknown>;

  it('a duplicate goes above the sections already there and below the elements', async () => {
    const state = base();
    const result = duplicateElementInState(state, 's1', {})!;
    const order = await orderOf(result.state as Record<string, unknown>);
    expect(order.slice(0, 3).sort()).toEqual(['s1', 's2', result.newId].sort());
    expect(order.slice(3)).toEqual(['a', 'b']);
  });

  it('a paste goes above the sections already there and below the elements', async () => {
    for (const layerOrder of [['s1', 's2', 'a', 'b'], undefined]) {
      const state = base({ layerOrder });
      const { state: next, newId } = insertInstance(
        state,
        { type: 'boardSection', data: section() } as never,
        { offset: { x: 24, y: 24 } as never }
      );
      const order = await orderOf(next as Record<string, unknown>);
      expect(order.indexOf(newId)).toBe(2);
      expect(order.slice(3).sort()).toEqual(['a', 'b']);
    }
  });

  it('an inserted section keeps the same place when no order is stored yet', async () => {
    const state = base({ layerOrder: undefined });
    const order = await orderOf({
      ...state,
      boardSections: [...(state.boardSections as BoardSection[]), section({ id: 's3' })],
    });
    expect(order.slice(0, 3)).toEqual(['s1', 's2', 's3']);
  });
});

describe('a section dropped by an action', () => {
  it('lands behind non-sections, above the sections already there', async () => {
    const config = await loadCanvasConfig('whiteboard');
    const prev = {
      ...(config.createInitialState({}) as Record<string, unknown>),
      boardSections: [section()],
      stickyNotes: [note('a', 400, 400)],
      layerOrder: ['s1', 'a'],
    };
    const next = { ...prev, boardSections: [...prev.boardSections, section({ id: 's2' })] };
    const { withInsertsOnTop } = await import('../../utils/canvasLayerManager.js');
    expect(
      (
        withInsertsOnTop(config as never, prev as never, next as never) as never as {
          layerOrder: string[];
        }
      ).layerOrder
    ).toEqual(['s1', 's2', 'a']);
  });
});
