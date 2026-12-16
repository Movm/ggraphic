// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Undo on a board is per client: the chrome's undo steps back this client's own edits and leaves
 * another client's alone, even inside one list (`stickyNotes`). The board's history is the canvas
 * history (`useCanvasHistorySetup`) rebased on remote state, not a `Y.UndoManager`; this holds it
 * to that over two synced Y.Docs and a mounted `BoardSurface`.
 */
import { act, render, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import Konva from 'konva';
import * as Y from 'yjs';

import { BoardSurface, type BoardChromeApi } from './BoardSurface.js';
import { registerStickyNoteKind, type StickyNote } from './kinds/stickyNote.js';
import { BOARD_SELECT_TOOL_ID, registerBoardTool } from './tools.js';
import { registerWhiteboardConfig } from './whiteboardConfig.js';
import { readPages, updatePageStateById } from '../collab/pagesDoc.js';
import { useCanvasStore } from '../stores/CanvasStoreProvider.js';
import { installNapiStageBridge } from '../testing/napiStageBridge.js';
import { openTextEditor } from '../utils/textEditorOpeners.js';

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
  registerWhiteboardConfig();
}, 120_000);
afterAll(() => restoreBridge());

registerBoardTool({
  id: BOARD_SELECT_TOOL_ID,
  label: () => 'Select',
  icon: () => null,
  shortcut: 'v',
  cursor: 'default',
  writes: false,
});
/** Edits the text of note `n1` on a press: this client's own change. */
registerBoardTool({
  id: 'edit-n1',
  label: () => 'Edit',
  icon: () => null,
  shortcut: null,
  cursor: 'default',
  writes: true,
  onPointerDown: (_e, ctx) => ctx.updateElement('n1', { text: 'A edit' }),
});

/** Adds a sticky note on a press: this client's own insert, one undo step. */
let addedId: string | null = null;
registerBoardTool({
  id: 'add-note',
  label: () => 'Add',
  icon: () => null,
  shortcut: null,
  cursor: 'default',
  writes: true,
  onPointerDown: (_e, ctx) => {
    addedId = ctx.addElement('stickyNote', {
      x: 400,
      y: 100,
      width: 200,
      height: 200,
      color: 'yellow',
      text: '',
    });
  },
});

const note = (id: string): StickyNote => ({
  id,
  x: 100,
  y: 100,
  width: 200,
  height: 200,
  color: 'yellow',
  text: id,
});

const settle = () => act(async () => {});
const pageOf = (doc: Y.Doc) => readPages(doc)[0]!;
const textOf = (doc: Y.Doc, id: string) =>
  (pageOf(doc).state.stickyNotes as StickyNote[]).find((n) => n.id === id)?.text;

let probedStore: ReturnType<typeof useCanvasStore> | null = null;

function Probe({ api, into }: { api: BoardChromeApi; into: { current: BoardChromeApi | null } }) {
  probedStore = useCanvasStore();
  useEffect(() => {
    into.current = api;
  });
  return null;
}

/** A board on `docA` and a bare peer `docB` that exchange every update. */
async function twoClients() {
  const docA = new Y.Doc();
  docA.clientID = 2;
  const first = render(
    <BoardSurface
      ydoc={docA}
      provider={null}
      isSynced
      readOnly={false}
      label="Board"
      renderChrome={() => null}
    />
  );
  await settle();
  first.unmount();
  const page = pageOf(docA);
  docA.transact(
    () => updatePageStateById(docA, page.id, { stickyNotes: [note('n1'), note('n2')] }),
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
      label="Board"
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
    act(() => {
      el.dispatchEvent(
        new (Ctor as typeof MouseEvent)('pointerup', { bubbles: true, clientX: 5, clientY: 5 })
      );
    });
  };
  const editFromB = (id: string, text: string) =>
    act(async () => {
      const notes = (pageOf(docB).state.stickyNotes as StickyNote[]).map((n) =>
        n.id === id ? { ...n, text } : n
      );
      docB.transact(() => updatePageStateById(docB, page.id, { stickyNotes: notes }), 'b-edit');
    });
  const deleteFromB = (id: string) =>
    act(async () => {
      const notes = (pageOf(docB).state.stickyNotes as StickyNote[]).filter((n) => n.id !== id);
      docB.transact(() => updatePageStateById(docB, page.id, { stickyNotes: notes }), 'b-delete');
    });
  return { docA, docB, api, press, editFromB, deleteFromB, unmount: view.unmount };
}

describe('undo on a board is per client', () => {
  it('A edits note 1, B edits note 2, A undoes: only A’s edit reverts, B’s stays', async () => {
    const { docA, docB, api, press, editFromB, unmount } = await twoClients();
    act(() => api.current!.setActiveTool('edit-n1'));
    press();
    await waitFor(() => expect(api.current!.canUndo).toBe(true), { timeout: 3000 });
    expect(textOf(docA, 'n1')).toBe('A edit');

    await editFromB('n2', 'B edit');
    expect(textOf(docA, 'n2')).toBe('B edit');

    act(() => api.current!.undo());
    await settle();
    for (const doc of [docA, docB]) {
      expect(textOf(doc, 'n1')).toBe('n1');
      expect(textOf(doc, 'n2')).toBe('B edit');
    }

    act(() => api.current!.redo());
    await settle();
    for (const doc of [docA, docB]) {
      expect(textOf(doc, 'n1')).toBe('A edit');
      expect(textOf(doc, 'n2')).toBe('B edit');
    }
    unmount();
  }, 60_000);

  it('with only remote edits, A’s undo is a no-op', async () => {
    const { docA, docB, api, editFromB, unmount } = await twoClients();
    await editFromB('n2', 'B edit');
    await editFromB('n1', 'B edit 1');
    expect(api.current!.canUndo).toBe(false);

    act(() => api.current!.undo());
    await settle();
    for (const doc of [docA, docB]) {
      expect(textOf(doc, 'n1')).toBe('B edit 1');
      expect(textOf(doc, 'n2')).toBe('B edit');
    }
    unmount();
  }, 60_000);
});

describe('sticky notes on a mounted board', () => {
  it('draws each note as a node found by its id', async () => {
    const { unmount } = await twoClients();
    await waitFor(() => {
      const found = (id: string) => Konva.stages.some((stage) => stage.findOne(`#${id}`));
      expect(found('n1')).toBe(true);
      expect(found('n2')).toBe(true);
    });
    unmount();
  });
});

describe('a note removed while its text is open (#237)', () => {
  const field = () => document.querySelector('textarea');
  const nodeFound = (id: string) => Konva.stages.some((stage) => stage.findOne(`#${id}`));
  const openOn = async (id: string) => {
    await waitFor(() => expect(nodeFound(id)).toBe(true), { timeout: 5000 });
    act(() => {
      expect(openTextEditor(probedStore!, id)).toBe(true);
    });
    expect(field()).not.toBe(null);
    expect(document.activeElement).toBe(field());
  };

  it('undoing the insert closes the field, and typing afterwards writes nothing', async () => {
    const { docA, docB, api, press, unmount } = await twoClients();
    act(() => api.current!.setActiveTool('add-note'));
    press();
    await waitFor(() => expect(api.current!.canUndo).toBe(true), { timeout: 3000 });
    const id = addedId!;
    await openOn(id);

    const open = field()!;
    act(() => api.current!.undo());
    await settle();
    expect(field()).toBe(null);
    expect(open.isConnected).toBe(false);

    open.value = 'typed into a ghost';
    act(() => {
      open.dispatchEvent(new FocusEvent('blur'));
    });
    await settle();
    for (const doc of [docA, docB]) {
      expect((pageOf(doc).state.stickyNotes as StickyNote[]).map((n) => n.id)).toEqual([
        'n1',
        'n2',
      ]);
    }
    unmount();
  }, 60_000);

  it('a remote delete closes the field without writing to the gone note', async () => {
    const { docA, deleteFromB, unmount } = await twoClients();
    await openOn('n1');
    field()!.value = 'half typed';
    await deleteFromB('n1');
    await settle();
    expect(field()).toBe(null);
    expect((pageOf(docA).state.stickyNotes as StickyNote[]).map((n) => n.id)).toEqual(['n2']);
    unmount();
  }, 60_000);
});
