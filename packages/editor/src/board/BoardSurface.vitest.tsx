// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `BoardSurface` over a local Y.Doc: seeding, read-only, tool switching, tool writes and the
 * camera gestures (`useBoardCamera`, which only exists inside a surface).
 */
import { act, render, waitFor } from '@testing-library/react';
import Konva from 'konva';
import { useEffect } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';

import {
  BOARD_SOFT_LIMIT,
  BoardSurface,
  WHITEBOARD_CONFIG_ID,
  type BoardChromeApi,
} from './BoardSurface.js';
import { BOARD_SELECT_TOOL_ID, registerBoardTool, type BoardTool } from './tools.js';
import { preloadRichText } from '../components/CanvasTextOverlay.js';
import { registerBuiltinBoardTools } from './builtinTools.js';
import { appendPage, readPages } from '../collab/pagesDoc.js';
import { useCanvasStore } from '../stores/CanvasStoreProvider.js';
import { registerWhiteboardConfig } from './whiteboardConfig.js';
import { createShape } from '../utils/shapes.js';
import { installNapiStageBridge } from '../testing/napiStageBridge.js';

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
  registerWhiteboardConfig();
}, 120_000);
afterAll(() => restoreBridge());

const downs: string[] = [];
const select: BoardTool = {
  id: BOARD_SELECT_TOOL_ID,
  label: () => 'Select',
  icon: () => null,
  shortcut: 'v',
  cursor: 'default',
  writes: false,
};
const hand: BoardTool = { ...select, id: 'hand', label: () => 'Hand', shortcut: 'h' };
const stamp: BoardTool = {
  id: 'stamp',
  label: () => 'Stamp',
  icon: () => null,
  shortcut: 's',
  cursor: 'crosshair',
  writes: true,
  onPointerDown(e, ctx) {
    downs.push(`${e.world.x},${e.world.y}`);
    const { id: _id, ...shape } = createShape('rect', e.world.x, e.world.y, '#ffffff');
    ctx.addElement('shape' as never, shape as never);
  },
};
registerBoardTool(select);
registerBoardTool(hand);
registerBoardTool(stamp);

let probedStore: ReturnType<typeof useCanvasStore> | null = null;
const positionsOf = () => probedStore!.getState().elementPositions;

function Probe({ api, into }: { api: BoardChromeApi; into: { current: BoardChromeApi | null } }) {
  probedStore = useCanvasStore();
  useEffect(() => {
    into.current = api;
  });
  return null;
}

function mount(
  ydoc: Y.Doc,
  opts: { readOnly?: boolean; isSynced?: boolean } = {}
): { api: { current: BoardChromeApi | null }; surface: () => HTMLElement; unmount: () => void } {
  const api: { current: BoardChromeApi | null } = { current: null };
  const ui = (isSynced: boolean) => (
    <BoardSurface
      ydoc={ydoc}
      provider={null}
      readOnly={opts.readOnly ?? false}
      isSynced={isSynced}
      label="Whiteboard"
      renderChrome={(a) => <Probe api={a} into={api} />}
    />
  );
  const view = render(ui(opts.isSynced ?? true));
  return {
    api,
    surface: () => view.getByTestId('board-surface'),
    unmount: view.unmount,
  };
}

const pointer = (el: Element, type: string, init: MouseEventInit & { pointerId?: number } = {}) => {
  const { pointerId = 1, ...rest } = init;
  const Ctor = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
  const ev = new Ctor(type, { bubbles: true, cancelable: true, ...rest });
  if (!('pointerId' in ev)) Object.defineProperty(ev, 'pointerId', { value: pointerId });
  act(() => {
    el.dispatchEvent(ev);
  });
};

const settle = () => act(async () => {});

describe('BoardSurface seeding', () => {
  it('seeds exactly one whiteboard page into an empty doc once synced', async () => {
    const ydoc = new Y.Doc();
    mount(ydoc);
    await settle();

    const pages = readPages(ydoc);
    expect(pages).toHaveLength(1);
    expect(pages[0]!.configId).toBe(WHITEBOARD_CONFIG_ID);
  });

  it('does not write before the provider has synced, and seeds after', async () => {
    const ydoc = new Y.Doc();
    const spy = vi.fn();
    ydoc.on('update', spy);
    const view = mount(ydoc, { isSynced: false });
    await settle();
    expect(spy).not.toHaveBeenCalled();
    expect(readPages(ydoc)).toHaveLength(0);
    view.unmount();

    mount(ydoc, { isSynced: true });
    await settle();
    expect(readPages(ydoc)).toHaveLength(1);
  });

  it('leaves a doc that already has its page alone', async () => {
    const ydoc = new Y.Doc();
    mount(ydoc).unmount();
    await settle();
    const first = readPages(ydoc)[0]!.id;

    mount(ydoc);
    await settle();
    const pages = readPages(ydoc);
    expect(pages).toHaveLength(1);
    expect(pages[0]!.id).toBe(first);
  });
});

describe('BoardSurface tools', () => {
  it('switches the active tool by shortcut', async () => {
    const ydoc = new Y.Doc();
    const { api } = mount(ydoc);
    await settle();
    expect(api.current!.activeToolId).toBe(BOARD_SELECT_TOOL_ID);

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true }));
    });
    expect(api.current!.activeToolId).toBe('hand');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true }));
    });
    expect(api.current!.activeToolId).toBe(BOARD_SELECT_TOOL_ID);
  });

  it('lets a write tool add an element that reaches the document', async () => {
    const ydoc = new Y.Doc();
    const { api, surface } = mount(ydoc);
    await settle();
    act(() => api.current!.setActiveTool('stamp'));

    pointer(surface(), 'pointerdown', { clientX: 30, clientY: 40 });
    await settle();

    await waitFor(() => {
      const state = readPages(ydoc)[0]!.state as { shapeInstances?: unknown[] };
      expect(state.shapeInstances).toHaveLength(1);
    });
  });

  it('offers a reader only the tools that do not write, and a write tool cannot change the doc', async () => {
    const ydoc = new Y.Doc();
    mount(ydoc).unmount();
    await settle();

    const { api, surface } = mount(ydoc, { readOnly: true });
    await settle();
    expect(api.current!.tools.every((t) => !t.writes)).toBe(true);
    expect(api.current!.tools.map((t) => t.id)).toContain('hand');

    // Neither the shortcut nor setActiveTool arms a write tool for a reader ...
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }));
    });
    act(() => api.current!.setActiveTool('stamp'));
    expect(api.current!.activeToolId).not.toBe('stamp');

    // ... and a press is not a write either.
    downs.length = 0;
    const spy = vi.fn();
    ydoc.on('update', spy);
    pointer(surface(), 'pointerdown', { clientX: 10, clientY: 10 });
    pointer(surface(), 'pointerup', { clientX: 10, clientY: 10 });
    await settle();
    expect(downs).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it('exposes the board as a labelled, focusable application', async () => {
    const { surface } = mount(new Y.Doc());
    await settle();
    expect(surface().getAttribute('role')).toBe('application');
    expect(surface().getAttribute('aria-label')).toBe('Whiteboard');
    expect(surface().tabIndex).toBe(0);
  });

  it('captures the pointer on press and still delivers the release', async () => {
    downs.length = 0;
    const ups: string[] = [];
    registerBoardTool({
      ...stamp,
      id: 'capture',
      shortcut: null,
      writes: false,
      onPointerDown: () => {},
      onPointerUp: () => void ups.push('up'),
    });
    const { api, surface } = mount(new Y.Doc());
    await settle();
    act(() => api.current!.setActiveTool('capture'));
    const capture = vi.fn();
    const release = vi.fn();
    Object.assign(surface(), {
      setPointerCapture: capture,
      releasePointerCapture: release,
      hasPointerCapture: () => true,
    });

    pointer(surface(), 'pointerdown', { clientX: 5, clientY: 5 });
    pointer(surface(), 'pointerup', { clientX: 900, clientY: 900 });

    expect(capture).toHaveBeenCalledTimes(1);
    expect(ups).toEqual(['up']);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('does not treat Space typed in an input as a pan', async () => {
    const ups: string[] = [];
    registerBoardTool({
      ...stamp,
      id: 'typed',
      shortcut: null,
      writes: false,
      onPointerDown: () => void ups.push('down'),
    });
    const { api, surface } = mount(new Y.Doc());
    await settle();
    act(() => api.current!.setActiveTool('typed'));
    const input = document.createElement('input');
    document.body.appendChild(input);
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    });
    pointer(surface(), 'pointerdown', { clientX: 5, clientY: 5 });
    expect(ups).toEqual(['down']);
    input.remove();
  });

  it('maps a known element to its screen rect under the camera', async () => {
    const ydoc = new Y.Doc();
    const { api, surface } = mount(ydoc);
    await settle();
    act(() => api.current!.setActiveTool('stamp'));
    pointer(surface(), 'pointerdown', { clientX: 0, clientY: 0 });
    await settle();
    const id = await waitFor(() => {
      const ids = Object.keys(positionsOf());
      expect(ids.length).toBeGreaterThan(0);
      return ids[0]!;
    });
    const box = positionsOf()[id]!;
    act(() => api.current!.zoomTo(2));
    const cam = api.current!.camera;
    const rect = api.current!.elementScreenRect(id)!;
    expect(cam.zoom).toBe(2);
    expect(rect.x).toBeCloseTo((box.x - cam.x) * 2);
    expect(rect.y).toBeCloseTo((box.y - cam.y) * 2);
    expect(rect.width).toBeCloseTo(box.width * 2);
    expect(rect.height).toBeCloseTo(box.height * 2);
  });

  it('reports no screen rect for an unknown element', async () => {
    const { api } = mount(new Y.Doc());
    await settle();
    expect(api.current!.elementScreenRect('nope')).toBeNull();
  });
});

describe('BoardSurface camera', () => {
  it('pans on a plain wheel', async () => {
    const { api, surface } = mount(new Y.Doc());
    await settle();
    const before = api.current!.camera;

    act(() => {
      surface().dispatchEvent(
        new WheelEvent('wheel', { deltaX: 0, deltaY: 100, bubbles: true, cancelable: true })
      );
    });

    const after = api.current!.camera;
    expect(after.zoom).toBe(before.zoom);
    expect(after.y).toBeCloseTo(before.y + 100 / before.zoom);
  });

  it('zooms on ctrl+wheel and keeps the world point under the pointer', async () => {
    const { api, surface } = mount(new Y.Doc());
    await settle();
    const rect = surface().getBoundingClientRect();
    const at = { x: 200, y: 120 };
    const worldUnder = (c: BoardChromeApi['camera']) => ({
      x: c.x + at.x / c.zoom,
      y: c.y + at.y / c.zoom,
    });
    const before = api.current!.camera;
    const anchor = worldUnder(before);

    act(() => {
      surface().dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: -100,
          ctrlKey: true,
          clientX: rect.left + at.x,
          clientY: rect.top + at.y,
          bubbles: true,
          cancelable: true,
        })
      );
    });

    const after = api.current!.camera;
    expect(after.zoom).toBeGreaterThan(before.zoom);
    expect(worldUnder(after).x).toBeCloseTo(anchor.x);
    expect(worldUnder(after).y).toBeCloseTo(anchor.y);
  });

  it('pans on a drag while space is held, and not without it', async () => {
    const { api, surface } = mount(new Y.Doc());
    await settle();
    const start = api.current!.camera;

    pointer(surface(), 'pointerdown', { clientX: 50, clientY: 50 });
    pointer(surface(), 'pointermove', { clientX: 90, clientY: 80 });
    pointer(surface(), 'pointerup', { clientX: 90, clientY: 80 });
    expect(api.current!.camera).toEqual(start);

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    });
    pointer(surface(), 'pointerdown', { clientX: 50, clientY: 50 });
    pointer(surface(), 'pointermove', { clientX: 90, clientY: 80 });
    pointer(surface(), 'pointerup', { clientX: 90, clientY: 80 });
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true }));
    });

    const after = api.current!.camera;
    expect(after.x).toBeCloseTo(start.x - 40 / start.zoom);
    expect(after.y).toBeCloseTo(start.y - 30 / start.zoom);
  });
});

describe('BoardSurface with the built-in tools', () => {
  it('draws a shape by dragging, selects it and returns to the select tool', async () => {
    registerBuiltinBoardTools();
    const ydoc = new Y.Doc();
    const { api, surface } = mount(ydoc);
    await settle();
    act(() => api.current!.setActiveTool('shape'));

    pointer(surface(), 'pointerdown', { clientX: 0, clientY: 0 });
    pointer(surface(), 'pointermove', { clientX: 200, clientY: 100 });
    pointer(surface(), 'pointerup', { clientX: 200, clientY: 100 });
    await settle();

    await waitFor(() => {
      const state = readPages(ydoc)[0]!.state as { shapeInstances?: Record<string, unknown>[] };
      expect(state.shapeInstances).toHaveLength(1);
      expect(state.shapeInstances![0]).toMatchObject({
        type: 'rect',
        x: 100,
        y: 50,
        width: 200,
        height: 100,
      });
    });
    expect(api.current!.activeToolId).toBe(BOARD_SELECT_TOOL_ID);
    const [shape] = (readPages(ydoc)[0]!.state as { shapeInstances: { id: string }[] })
      .shapeInstances;
    expect(probedStore!.getState().selectedLayerIds).toEqual([shape!.id]);
  });

  it('adds a text with the text tool, selects it and returns to the select tool', async () => {
    registerBuiltinBoardTools();
    const ydoc = new Y.Doc();
    const { api, surface } = mount(ydoc);
    await settle();
    act(() => api.current!.setActiveTool('text'));

    pointer(surface(), 'pointerdown', { clientX: 40, clientY: 60 });
    pointer(surface(), 'pointerup', { clientX: 40, clientY: 60 });
    await settle();

    await waitFor(() => {
      const state = readPages(ydoc)[0]!.state as { additionalTexts?: Record<string, unknown>[] };
      expect(state.additionalTexts).toHaveLength(1);
      expect(state.additionalTexts![0]).toMatchObject({ x: 40, y: 60 });
    });
    expect(api.current!.activeToolId).toBe(BOARD_SELECT_TOOL_ID);
    expect(probedStore!.getState().selectedLayerIds).toHaveLength(1);
  });

  it('writes nothing when the pointer is cancelled mid-drag', async () => {
    registerBuiltinBoardTools();
    const ydoc = new Y.Doc();
    const { api, surface } = mount(ydoc);
    await settle();
    act(() => api.current!.setActiveTool('shape'));

    pointer(surface(), 'pointerdown', { clientX: 0, clientY: 0 });
    pointer(surface(), 'pointermove', { clientX: 200, clientY: 100 });
    pointer(surface(), 'pointercancel', { clientX: 200, clientY: 100 });
    await settle();

    const state = readPages(ydoc)[0]!.state as { shapeInstances?: unknown[] };
    expect(state.shapeInstances ?? []).toHaveLength(0);
    expect(api.current!.activeToolId).toBe('shape');
  });

  it('opens the text editor of a text the text tool added', async () => {
    registerBuiltinBoardTools();
    await preloadRichText();
    const { api, surface } = mount(new Y.Doc());
    await settle();
    act(() => api.current!.setActiveTool('text'));
    pointer(surface(), 'pointerdown', { clientX: 40, clientY: 60 });
    pointer(surface(), 'pointerup', { clientX: 40, clientY: 60 });
    await settle();

    await waitFor(() =>
      expect(document.querySelector('[contenteditable="true"], textarea')).not.toBeNull()
    );
  });

  it('pans with the hand tool and writes nothing', async () => {
    registerBuiltinBoardTools();
    const ydoc = new Y.Doc();
    const { api, surface } = mount(ydoc);
    await settle();
    const start = api.current!.camera;
    act(() => api.current!.setActiveTool('hand'));
    const spy = vi.fn();
    ydoc.on('update', spy);

    pointer(surface(), 'pointerdown', { clientX: 50, clientY: 50 });
    pointer(surface(), 'pointermove', { clientX: 90, clientY: 80 });
    pointer(surface(), 'pointerup', { clientX: 90, clientY: 80 });
    await settle();

    expect(api.current!.camera.x).toBeCloseTo(start.x - 40 / start.zoom);
    expect(api.current!.camera.y).toBeCloseTo(start.y - 30 / start.zoom);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('BoardSurface with a document that is not a whiteboard', () => {
  it('renders nothing for pages without the whiteboard config and never seeds', async () => {
    const ydoc = new Y.Doc();
    appendPage(ydoc, { id: 'p-other', configId: 'something-else', state: {} });
    const before = readPages(ydoc);
    const { surface } = mount(ydoc);
    await settle();

    expect(() => surface()).toThrow();
    const after = readPages(ydoc);
    expect(after).toHaveLength(1);
    expect(after[0]!.id).toBe(before[0]!.id);
  });
});

describe('BoardSurface at scale', () => {
  const bigBoard = (count: number) => {
    const ydoc = new Y.Doc();
    const shapeInstances = Array.from({ length: count }, (_, i) => ({
      ...createShape('rect', (i % 50) * 200 + 50, Math.floor(i / 50) * 200 + 50, '#ffffff'),
      id: `big-${i}`,
    }));
    appendPage(ydoc, { id: 'p-big', configId: WHITEBOARD_CONFIG_ID, state: { shapeInstances } });
    return ydoc;
  };

  it('reports the element count and a soft limit the host can compare it with', async () => {
    expect(BOARD_SOFT_LIMIT).toBe(2000);
    const { api } = mount(bigBoard(37));
    await settle();
    expect(api.current!.elementCount).toBe(37);
  });

  it('mounts only the items of the viewport from the first frame, from the document alone', async () => {
    // Count every item group ever created: a node that mounts once and is culled a frame later
    // (the drawn positions arriving) would pass a count taken after the board has settled.
    const RealGroup = Konva.Group;
    let created = 0;
    class CountingGroup extends RealGroup {
      constructor(config?: ConstructorParameters<typeof RealGroup>[0]) {
        super(config);
        if (config?.name === 'canvas-item') created += 1;
      }
    }
    Konva.Group = CountingGroup;
    try {
      const { api } = mount(bigBoard(2000));
      await settle();
      expect(api.current!.elementCount).toBe(2000);
    } finally {
      Konva.Group = RealGroup;
    }
    // An 800 x 600 viewport over a 200-unit grid meets a few dozen items, not the 2,000.
    expect(created).toBeGreaterThan(0);
    expect(created).toBeLessThan(100);
  });
});
