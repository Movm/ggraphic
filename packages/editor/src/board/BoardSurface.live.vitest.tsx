// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `BoardSurface` presence and export over a local Y.Doc: the own cursor goes out in world
 * coordinates (also for a reader), the others' are drawn, and the chrome's export captures the
 * whole content without moving the camera.
 */
import { act, render, waitFor } from '@testing-library/react';
import Konva from 'konva';
import { useEffect } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';

import { BoardSurface, type BoardChromeApi } from './BoardSurface.js';
import { BOARD_SELECT_TOOL_ID, registerBoardTool, type BoardTool } from './tools.js';
import { registerWhiteboardConfig } from './whiteboardConfig.js';
import { installNapiStageBridge } from '../testing/napiStageBridge.js';
import { createShape } from '../utils/shapes.js';

import type { HocuspocusProvider } from '@hocuspocus/provider';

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
afterEach(() => {
  Konva.stages.slice().forEach((stage) => stage.destroy());
});

const select: BoardTool = {
  id: BOARD_SELECT_TOOL_ID,
  label: () => 'Select',
  icon: () => null,
  shortcut: 'v',
  cursor: 'default',
  writes: false,
};
const stamp: BoardTool = {
  id: 'stamp',
  label: () => 'Stamp',
  icon: () => null,
  shortcut: 's',
  cursor: 'crosshair',
  writes: true,
  onPointerDown(e, ctx) {
    const { id: _id, ...shape } = createShape('rect', e.world.x, e.world.y, '#ffffff');
    ctx.addElement('shape' as never, shape as never);
  },
};
/** Adds a photo; its `window.Image` load is the test's to release (`images`). */
const stampImage: BoardTool = {
  ...stamp,
  id: 'stamp-image',
  shortcut: 'i',
  onPointerDown(e, ctx) {
    ctx.addElement('user-image', {
      src: 'data:image/png;base64,AAAA',
      fileName: 'p.png',
      x: e.world.x,
      y: e.world.y,
      width: 100,
      height: 100,
      rotation: 0,
      scale: 1,
      opacity: 1,
    });
  },
};
registerBoardTool(select);
registerBoardTool(stamp);
registerBoardTool(stampImage);

/** `window.Image` whose loads either complete at once or wait to be released by the test. */
const images = { manual: false, held: [] as { onload: (() => void) | null }[] };
/** A canvas posing as the image: it is something Konva can draw, which the napi bridge accepts. */
function StubImage() {
  const canvas = document.createElement('canvas');
  canvas.width = 10;
  canvas.height = 10;
  canvas.getContext('2d'); // gives the napi bridge a bitmap to draw from
  const image = Object.assign(canvas, {
    crossOrigin: '',
    onload: null as (() => void) | null,
    onerror: null as (() => void) | null,
  });
  Object.defineProperty(image, 'src', {
    set() {
      if (images.manual) images.held.push(image);
      else queueMicrotask(() => image.onload?.());
    },
  });
  return image;
}
const RealImage = window.Image;
beforeAll(() => {
  window.Image = StubImage as unknown as typeof window.Image;
});
afterAll(() => {
  window.Image = RealImage;
});

function fakeProvider() {
  const states = new Map<number, Record<string, unknown>>([[1, {}]]);
  const listeners = new Set<() => void>();
  const awareness = {
    clientID: 1,
    getStates: () => states,
    on: (_: string, fn: () => void) => listeners.add(fn),
    off: (_: string, fn: () => void) => listeners.delete(fn),
    setLocalStateField: (key: string, value: unknown) => {
      states.set(1, { ...states.get(1), [key]: value });
      listeners.forEach((fn) => fn());
    },
  };
  return {
    provider: { awareness } as unknown as HocuspocusProvider,
    own: () => states.get(1)?.boardCursor,
    setRemote: (id: number, state: Record<string, unknown>) => {
      states.set(id, state);
      listeners.forEach((fn) => fn());
    },
  };
}

function Probe({ api, into }: { api: BoardChromeApi; into: { current: BoardChromeApi | null } }) {
  useEffect(() => {
    into.current = api;
  });
  return null;
}

function mount(
  provider: HocuspocusProvider | null,
  opts: { readOnly?: boolean; ydoc?: Y.Doc } = {}
) {
  const api: { current: BoardChromeApi | null } = { current: null };
  const view = render(
    <BoardSurface
      ydoc={opts.ydoc ?? new Y.Doc()}
      provider={provider}
      readOnly={opts.readOnly ?? false}
      isSynced
      label="Whiteboard"
      renderChrome={(a) => <Probe api={a} into={api} />}
    />
  );
  return { api, view };
}

const pointer = (el: Element, type: string, init: MouseEventInit = {}) => {
  const Ctor = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
  const ev = new Ctor(type, { bubbles: true, cancelable: true, ...init });
  if (!('pointerId' in ev)) Object.defineProperty(ev, 'pointerId', { value: 1 });
  act(() => {
    el.dispatchEvent(ev);
  });
};
const settle = () => act(async () => {});
const surface = (view: ReturnType<typeof render>) => view.getByTestId('board-surface');

describe('BoardSurface cursors', () => {
  it('publishes the pointer in world coordinates and clears it on leave', async () => {
    const { provider, own } = fakeProvider();
    const { api, view } = mount(provider);
    await settle();
    const cam = api.current!.camera;

    pointer(surface(view), 'pointermove', { clientX: 40, clientY: 60 });
    expect(own()).toEqual({ x: cam.x + 40 / cam.zoom, y: cam.y + 60 / cam.zoom });
    pointer(surface(view), 'pointerout');
    expect(own()).toBeNull();
  });

  it('publishes for a reader too, and writes nothing to the document', async () => {
    const { provider, own } = fakeProvider();
    const ydoc = new Y.Doc();
    mount(null, { ydoc }).view.unmount();
    await settle();
    const { view } = mount(provider, { readOnly: true, ydoc });
    await settle();
    const spy = vi.fn();
    ydoc.on('update', spy);
    pointer(surface(view), 'pointermove', { clientX: 10, clientY: 20 });
    expect(own()).toMatchObject({ x: expect.any(Number), y: expect.any(Number) });
    expect(spy).not.toHaveBeenCalled();
  });

  it('draws a remote cursor in view and an edge indicator for one out of view', async () => {
    const { provider, setRemote } = fakeProvider();
    const { view } = mount(provider);
    await settle();
    act(() =>
      setRemote(2, { user: { name: 'Ada', color: '#ff0000' }, boardCursor: { x: 100, y: 100 } })
    );
    const inView = view.getByTestId('remote-cursor-2');
    expect(inView).toHaveTextContent('Ada');

    act(() =>
      setRemote(2, { user: { name: 'Ada', color: '#ff0000' }, boardCursor: { x: 90000, y: 100 } })
    );
    expect(view.queryByTestId('remote-cursor-2')).toBeNull();
    expect(view.getByTestId('remote-cursor-edge-2')).toHaveTextContent('Ada');

    act(() => setRemote(2, { user: { name: 'Ada' }, boardCursor: null }));
    expect(view.queryByTestId('remote-cursor-edge-2')).toBeNull();
  });

  it('never takes a pointer event', async () => {
    const { provider } = fakeProvider();
    const { view } = mount(provider);
    await settle();
    expect(view.getByTestId('remote-cursors')).toHaveStyle({ pointerEvents: 'none' });
  });
});

describe('BoardSurface export', { timeout: 30_000 }, () => {
  it('is disabled and yields null for an empty board', async () => {
    const { api } = mount(null);
    await settle();
    expect(api.current!.canExport).toBe(false);
    expect(await api.current!.exportPng()).toBeNull();
    expect(await api.current!.exportPdf()).toBeNull();
  });

  it('exports all content, culled or not, and leaves camera and culling as they were', async () => {
    const { api, view } = mount(null);
    await settle();
    act(() => api.current!.setActiveTool('stamp'));
    pointer(surface(view), 'pointerdown', { clientX: 30, clientY: 40 });
    pointer(surface(view), 'pointerdown', { clientX: 4000, clientY: 3000 });
    await settle();
    await waitFor(() => expect(api.current!.canExport).toBe(true), { timeout: 10_000 });
    const before = api.current!.camera;

    const png = await act(async () => api.current!.exportPng({ pixelRatio: 1, padding: 10 }));
    expect(png?.type).toBe('image/png');
    const pdf = await act(async () => api.current!.exportPdf({ padding: 10 }));
    expect(pdf?.type).toBe('application/pdf');
    await settle();

    expect(api.current!.camera).toEqual(before);
    const group = Konva.stages[0]!.findOne('.board-camera')!;
    expect(group.x()).toBe(-before.x * before.zoom);
    expect(group.scaleX()).toBe(before.zoom);
  });

  it('waits for the image of an element that was culled before it captures', async () => {
    images.manual = false;
    const { api, view } = mount(null);
    await settle();
    act(() => api.current!.setActiveTool('stamp'));
    pointer(surface(view), 'pointerdown', { clientX: 30, clientY: 40 });
    act(() => api.current!.setActiveTool('stamp-image'));
    pointer(surface(view), 'pointerdown', { clientX: 4000, clientY: 3000 });
    await settle();
    await waitFor(() => expect(api.current!.canExport).toBe(true), { timeout: 10_000 });

    images.manual = true;
    images.held.length = 0;
    const events: string[] = [];
    const real = Konva.Stage.prototype.toCanvas;
    const spy = vi.spyOn(Konva.Stage.prototype, 'toCanvas').mockImplementation(function (
      this: Konva.Stage,
      ...args: Parameters<typeof real>
    ) {
      events.push('captured');
      return real.apply(this, args);
    });
    try {
      const done = api.current!.exportPng({ pixelRatio: 1, padding: 0 });
      // The culled photo mounts for the export and starts loading: that is the condition.
      await waitFor(() => expect(images.held.length).toBeGreaterThan(0), { timeout: 10_000 });
      expect(events).toEqual([]);
      events.push('released');
      await act(async () => {
        images.held.forEach((img) => img.onload?.());
      });
      expect((await done)?.type).toBe('image/png');
      expect(events).toEqual(['released', 'captured']);
    } finally {
      spy.mockRestore();
      images.manual = false;
    }
  });

  it('queues overlapping exports and survives an unmount mid-export', async () => {
    const { api, view } = mount(null);
    await settle();
    act(() => api.current!.setActiveTool('stamp'));
    pointer(surface(view), 'pointerdown', { clientX: 30, clientY: 40 });
    await settle();
    await waitFor(() => expect(api.current!.canExport).toBe(true), { timeout: 10_000 });

    const [png, pdf] = await act(async () =>
      Promise.all([api.current!.exportPng({ pixelRatio: 1 }), api.current!.exportPdf()])
    );
    expect(png?.type).toBe('image/png');
    expect(pdf?.type).toBe('application/pdf');

    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const pending = api.current!.exportPng({ pixelRatio: 1 });
      view.unmount();
      expect(await pending).toBeNull();
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });

  it('fits the camera around everything, including what is off screen', async () => {
    const { api, view } = mount(null);
    await settle();
    act(() => api.current!.setActiveTool('stamp'));
    pointer(surface(view), 'pointerdown', { clientX: 30, clientY: 40 });
    pointer(surface(view), 'pointerdown', { clientX: 4000, clientY: 3000 });
    await settle();
    await waitFor(() => expect(api.current!.canExport).toBe(true), { timeout: 10_000 });

    act(() => api.current!.fitContent());
    const cam = api.current!.camera;
    expect(cam.zoom).toBeLessThan(0.25);
    expect(cam.x).toBeLessThan(30);
    expect(cam.x + 800 / cam.zoom).toBeGreaterThan(4000);
  });
});
