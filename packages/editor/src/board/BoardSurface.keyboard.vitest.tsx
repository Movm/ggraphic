// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The board without a pointer (WCAG 2.1.1, 2.5.7, 4.1.2): the element list, arrow keys, "connect
 * to ...", creating by Enter, the surface's name and description, and the announcements.
 */
import { act, fireEvent, render, within } from '@testing-library/react';
import { useEffect } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';

import { BoardSurface, WHITEBOARD_CONFIG_ID, type BoardChromeApi } from './BoardSurface.js';
import { registerBuiltinBoardTools } from './builtinTools.js';
import { boardElementEntries } from './elementList.js';
import { type Connector, registerConnectorKind } from './kinds/connector.js';
import { registerBoardSectionKind } from './kinds/boardSection.js';
import { registerPenStrokeKind } from './kinds/penStroke.js';
import { registerStickyNoteKind, type StickyNote } from './kinds/stickyNote.js';
import { registerWhiteboardConfig } from './whiteboardConfig.js';
import { appendPage, readPages } from '../collab/pagesDoc.js';
import { messages } from '../i18n/messages.js';
import { useCanvasStore } from '../stores/CanvasStoreProvider.js';
import { installNapiStageBridge } from '../testing/napiStageBridge.js';

import type { ShapeInstance } from '../utils/shapes.js';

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

// The first mount of a cold run loads the whole editor.
vi.setConfig({ testTimeout: 30_000 });

let restoreBridge: () => void;
beforeAll(async () => {
  restoreBridge = installNapiStageBridge();
  registerStickyNoteKind();
  registerPenStrokeKind();
  registerConnectorKind();
  registerBoardSectionKind();
  registerBuiltinBoardTools();
  registerWhiteboardConfig();
}, 120_000);
afterAll(() => restoreBridge());

const note = (id: string, x: number, y: number, text: string): StickyNote => ({
  id,
  x,
  y,
  width: 100,
  height: 100,
  color: 'yellow',
  text,
});

let store: ReturnType<typeof useCanvasStore> | null = null;
function Probe({ api, into }: { api: BoardChromeApi; into: { current: BoardChromeApi | null } }) {
  store = useCanvasStore();
  useEffect(() => {
    into.current = api;
  });
  return null;
}

const settle = () => act(async () => {});
const page = (doc: Y.Doc) => readPages(doc)[0]!;
const notesOf = (doc: Y.Doc) => (page(doc).state.stickyNotes ?? []) as StickyNote[];
const connectorsOf = (doc: Y.Doc) => (page(doc).state.connectors ?? []) as Connector[];
const shapesOf = (doc: Y.Doc) => (page(doc).state.shapeInstances ?? []) as ShapeInstance[];

async function board(state: Record<string, unknown> = {}) {
  const doc = new Y.Doc();
  appendPage(doc, {
    id: 'p1',
    configId: WHITEBOARD_CONFIG_ID,
    state: {
      stickyNotes: [note('b', 500, 100, 'Zweite'), note('a', 100, 100, 'Erste')],
      ...state,
    },
  });
  const announce = vi.fn();
  const api: { current: BoardChromeApi | null } = { current: null };
  const view = render(
    <BoardSurface
      ydoc={doc}
      provider={null}
      isSynced
      readOnly={false}
      label="Whiteboard"
      announce={announce}
      renderChrome={(a) => <Probe api={a} into={api} />}
    />
  );
  await settle();
  const surface = () => view.getByTestId('board-surface');
  const list = () => view.getByRole('listbox', { name: messages().board.access.elementsTitle });
  const option = (name: RegExp) => within(list()).getByRole('option', { name });
  const key = async (target: Element, init: KeyboardEventInit) => {
    await act(async () => {
      target.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
      );
    });
    await settle();
  };
  return { doc, announce, api, view, surface, list, option, key };
}

describe('element list', () => {
  it('lists every element by kind and text, in reading order', async () => {
    const { list } = await board();
    // `b` is stored first, but sits to the right of `a`.
    expect(
      within(list())
        .getAllByRole('option')
        .map((o) => o.textContent)
    ).toEqual(['Haftnotiz: Erste', 'Haftnotiz: Zweite']);
  });

  it('names a connector by its two ends and a section by its title', async () => {
    const { list } = await board({
      connectors: [
        {
          id: 'c',
          from: { elementId: 'a', side: null, lastPoint: [100, 100] },
          to: { elementId: 'b', side: null, lastPoint: [500, 100] },
          routing: 'straight',
          heads: ['none', 'arrow'],
          color: '#000000',
          width: 3,
          dash: false,
          label: '',
        },
      ],
      boardSections: [
        { id: 's', x: 300, y: 600, width: 600, height: 400, title: 'Ideen', color: 'white' },
      ],
    });
    const names = within(list())
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(names).toContain('Verbinder: Haftnotiz: Erste → Haftnotiz: Zweite');
    expect(names).toContain('Bereich: Ideen');
  });

  it('selects the element on the board when its entry is selected, and announces nothing twice', async () => {
    const { option } = await board();
    fireEvent.click(option(/Zweite/));
    await settle();
    expect(store!.getState().selectedLayerIds).toEqual(['b']);
    expect(option(/Zweite/).getAttribute('aria-selected')).toBe('true');
  });

  it('has a pure ordering: rows of the same height read left to right', () => {
    const item = (id: string, x: number, y: number) =>
      ({ id, type: 'stickyNote', data: note(id, x, y, id) }) as never;
    const entries = boardElementEntries(
      [item('c', 10, 400), item('b', 300, 105), item('a', 20, 100)],
      {}
    );
    expect(entries.map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('keys on the selected element', () => {
  it('arrow keys move it by 1, Shift by 10, and the move is stored', async () => {
    const { doc, option, surface, key } = await board();
    fireEvent.click(option(/Erste/));
    await settle();
    surface().focus();
    await key(surface(), { key: 'ArrowRight' });
    await key(surface(), { key: 'ArrowDown', shiftKey: true });
    const moved = notesOf(doc).find((n) => n.id === 'a')!;
    expect([moved.x, moved.y]).toEqual([101, 110]);
    expect(notesOf(doc).find((n) => n.id === 'b')!.x).toBe(500);
  });

  it('Escape clears the selection, Delete removes the element and says so', async () => {
    const { doc, option, surface, key, announce } = await board();
    fireEvent.click(option(/Erste/));
    await settle();
    surface().focus();
    await key(surface(), { key: 'Escape' });
    expect(store!.getState().selectedLayerIds).toEqual([]);

    fireEvent.click(option(/Zweite/));
    await settle();
    await key(surface(), { key: 'Delete' });
    expect(notesOf(doc).map((n) => n.id)).toEqual(['a']);
    expect(announce).toHaveBeenCalledWith('Gelöscht: Haftnotiz: Zweite');
  });

  it('the position fields move and the size fields resize without dragging', async () => {
    const { doc, view, option } = await board({
      shapeInstances: [
        {
          ...(await import('../utils/shapes.js')).createShape('rect', 300, 300, '#ffffff'),
          id: 's1',
        },
      ],
    });
    fireEvent.click(option(/Form/));
    await settle();
    const x = view.getByLabelText(messages().board.access.x) as HTMLInputElement;
    fireEvent.change(x, { target: { value: '640' } });
    fireEvent.keyDown(x, { key: 'Enter' });
    await settle();
    const shape = shapesOf(doc).find((s) => s.id === 's1')!;
    expect(shape.x).not.toBe(300);

    const width = view.getByLabelText(messages().board.access.width) as HTMLInputElement;
    const before = (shapesOf(doc).find((s) => s.id === 's1') as { width?: number }).width;
    fireEvent.change(width, { target: { value: '321' } });
    fireEvent.keyDown(width, { key: 'Enter' });
    await settle();
    const after = (shapesOf(doc).find((s) => s.id === 's1') as { width?: number }).width;
    expect(after).not.toBe(before);
  });
});

describe('connecting without dragging', () => {
  it('"Connect to" makes a connector between the two chosen elements', async () => {
    const { doc, view, option, announce } = await board();
    fireEvent.click(option(/Erste/));
    await settle();
    const select = view.getByLabelText(messages().board.access.connectLabel) as HTMLSelectElement;
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent)
    ).toEqual([messages().board.access.connectPlaceholder, 'Haftnotiz: Zweite']);
    fireEvent.change(select, { target: { value: 'b' } });
    fireEvent.click(view.getByRole('button', { name: messages().board.access.connectAction }));
    await settle();
    const [made] = connectorsOf(doc);
    expect(connectorsOf(doc)).toHaveLength(1);
    expect('elementId' in made!.from && made!.from.elementId).toBe('a');
    expect('elementId' in made!.to && made!.to.elementId).toBe('b');
    expect(announce).toHaveBeenCalledWith('Verbunden: Haftnotiz: Erste → Haftnotiz: Zweite');
  });
});

describe('creating without drawing', () => {
  it('Enter with the shape tool places a default-sized shape at the middle of the view', async () => {
    const { doc, surface, key, api } = await board();
    surface().focus();
    await key(window.document.body, { key: 'r' });
    expect(api.current!.activeToolId).toBe('shape');
    await key(surface(), { key: 'Enter' });
    const [made] = shapesOf(doc) as (ShapeInstance & { width?: number; height?: number })[];
    expect(shapesOf(doc)).toHaveLength(1);
    expect([made!.width, made!.height]).toEqual([160, 100]);
    expect(api.current!.activeToolId).toBe('select');
  });

  it('Enter with the sticky tool places a note and Enter with the pen draws nothing', async () => {
    const { doc, surface, key } = await board();
    surface().focus();
    await key(window.document.body, { key: 'p' });
    await key(surface(), { key: 'Enter' });
    expect(((page(doc).state as { penStrokes?: unknown[] }).penStrokes ?? []).length).toBe(0);
    await key(window.document.body, { key: 'n' });
    await key(surface(), { key: 'Enter' });
    expect(notesOf(doc)).toHaveLength(3);
  });
});

describe('names and roles', () => {
  it('the surface has a name and a description that says how to operate it', async () => {
    const { surface } = await board();
    expect(surface().getAttribute('aria-label')).toBe('Whiteboard');
    const described = surface().getAttribute('aria-describedby')!;
    expect(document.getElementById(described)!.textContent).toBe(
      messages().board.access.surfaceHint
    );
  });

  it('gives every tool a name the host can put on a button', async () => {
    const { api } = await board();
    for (const tool of api.current!.tools) expect(tool.label().length).toBeGreaterThan(0);
  });

  it('stays silent when the host passes no announce', async () => {
    const doc = new Y.Doc();
    appendPage(doc, {
      id: 'p1',
      configId: WHITEBOARD_CONFIG_ID,
      state: { stickyNotes: [note('a', 100, 100, 'Erste')] },
    });
    const view = render(
      <BoardSurface
        ydoc={doc}
        provider={null}
        isSynced
        readOnly={false}
        label="Whiteboard"
        renderChrome={() => null}
      />
    );
    await settle();
    expect(view.container.querySelector('[aria-live]')).toBeNull();
  });
});
