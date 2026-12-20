// SPDX-License-Identifier: AGPL-3.0-only
/**
 * „Größe ändern“ on the document: `meta.format` is an additive key every peer follows, and a resize
 * in place writes it together with the resized pages in ONE undo step, checked before the first
 * write so a state the codec rejects leaves the document as it was.
 */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';

import {
  linkedDocs,
  v4Doc,
  PAGE_ID,
  SHAPES,
  shape,
  pageState,
} from './__tests__/elementStorageKit.js';
import { observeDocumentFormat, readDocumentFormat, setDocumentFormat } from './documentFormat.js';
import { serializeDeck } from './pagesDoc.js';
import { useDocumentFormat } from './useDocumentFormat.js';
import { usePageManager } from '../hooks/usePageManager.js';

const STATE = { headline: 'Eins', [SHAPES]: [shape('s1', 100)] };
const pages = [{ id: PAGE_ID, configId: 'fixture-poster', state: STATE }];

function open(doc: Y.Doc, hostFormat = 'post-portrait') {
  return renderHook(() =>
    usePageManager({
      initialConfigId: 'fixture-poster',
      formatId: hostFormat,
      initialProps: {},
      collaborative: { ydoc: doc, isSynced: true, isLocalLoaded: true, canWrite: true },
    })
  );
}

describe('meta.format', () => {
  it('is absent on a fresh document and read as null', () => {
    expect(readDocumentFormat(v4Doc(pages))).toBeNull();
  });

  it('syncs to a peer, which observes it live', async () => {
    const { a, b, flush } = linkedDocs((id) => v4Doc(pages, id));
    const seen: (string | null)[] = [];
    const stop = observeDocumentFormat(b, (id) => seen.push(id));
    const peer = renderHook(() => useDocumentFormat(b));
    expect(peer.result.current).toBeNull();

    act(() => a.transact(() => setDocumentFormat(a, 'slide-16-9')));
    await flush();
    expect(readDocumentFormat(b)).toBe('slide-16-9');
    expect(seen).toEqual(['slide-16-9']);
    expect(peer.result.current).toBe('slide-16-9');
    stop();
  });

  it('is not written twice for the same id', () => {
    const doc = v4Doc(pages);
    setDocumentFormat(doc, 'slide-16-9');
    let updates = 0;
    doc.on('update', () => updates++);
    setDocumentFormat(doc, 'slide-16-9');
    expect(updates).toBe(0);
  });

  it('ignores a value that is no id', () => {
    const doc = v4Doc(pages);
    doc.getMap('meta').set('format', 42);
    expect(readDocumentFormat(doc)).toBeNull();
  });
});

describe('resize in place', () => {
  it('lays every page out for the new format and sets it, a peer follows', async () => {
    const { a, b, flush } = linkedDocs((id) => v4Doc(pages, id));
    const manager = open(a);
    expect(manager.result.current.formatId).toBe('post-portrait');

    let applied = false;
    act(() => {
      applied = manager.result.current.resizeDesign!('slide-16-9');
    });
    expect(applied).toBe(true);
    await flush();
    // 1080 × 1350 → 1920 × 1080: factor 0.8, content centred (offset 528).
    expect(pageState(a)[SHAPES]).toMatchObject([{ id: 's1', x: 528 + 80, y: 80, width: 160 }]);
    expect(readDocumentFormat(b)).toBe('slide-16-9');
    expect(pageState(b)[SHAPES]).toMatchObject([{ id: 's1', x: 608 }]);
    // The hook hands the pages the document's format, not the host's.
    expect(manager.result.current.formatId).toBe('slide-16-9');
  });

  it('is one undo step: pages and format come back together, and redo repeats both', () => {
    const doc = v4Doc(pages);
    const manager = open(doc);
    act(() => void manager.result.current.resizeDesign!('slide-16-9'));
    expect(readDocumentFormat(doc)).toBe('slide-16-9');

    act(() => manager.result.current.undoPageOp());
    // The format it had is stamped (outside the step), so undo brings it back rather than removing it.
    expect(readDocumentFormat(doc)).toBe('post-portrait');
    expect(pageState(doc)[SHAPES]).toMatchObject([{ id: 's1', x: 100, width: 200 }]);
    expect(manager.result.current.formatId).toBe('post-portrait');
    expect(manager.result.current.canUndoPageOp).toBe(false);

    act(() => manager.result.current.redoPageOp());
    expect(readDocumentFormat(doc)).toBe('slide-16-9');
    expect(pageState(doc)[SHAPES]).toMatchObject([{ id: 's1', x: 608 }]);
  });

  it('undo returns to the old format even when the host has stored the new one meanwhile', () => {
    const doc = v4Doc(pages);
    let hostFormat = 'post-portrait';
    const manager = renderHook(() =>
      usePageManager({
        initialConfigId: 'fixture-poster',
        formatId: hostFormat,
        initialProps: {},
        collaborative: { ydoc: doc, isSynced: true, isLocalLoaded: true, canWrite: true },
      })
    );
    act(() => void manager.result.current.resizeDesign!('slide-16-9'));
    // The host persisted the new format (persistFormat) and reopens with it.
    hostFormat = 'slide-16-9';
    manager.rerender();

    act(() => manager.result.current.undoPageOp());
    expect(pageState(doc)[SHAPES]).toMatchObject([{ id: 's1', x: 100, width: 200 }]);
    expect(manager.result.current.formatId).toBe('post-portrait');
  });

  it('keeps a format the document already carries as the one undo returns to', () => {
    const doc = v4Doc(pages);
    setDocumentFormat(doc, 'profile-square');
    const manager = open(doc);
    act(() => void manager.result.current.resizeDesign!('slide-16-9'));
    act(() => manager.result.current.undoPageOp());
    expect(readDocumentFormat(doc)).toBe('profile-square');
  });

  it('does nothing for the format the document already has, and throws for an unknown one', () => {
    const doc = v4Doc(pages);
    const manager = open(doc);
    expect(manager.result.current.resizeDesign!('post-portrait')).toBe(false);
    expect(() => manager.result.current.resizeDesign!('nope')).toThrow(/Unknown canvas format/);
    expect(readDocumentFormat(doc)).toBeNull();
  });

  it('a recomposed page replaces the generic result for its id', () => {
    const doc = v4Doc(pages);
    const manager = open(doc);
    act(() => {
      manager.result.current.resizeDesign!(
        'slide-16-9',
        new Map([[PAGE_ID, { headline: 'Neu', [SHAPES]: [shape('s1', 7)] }]])
      );
    });
    expect(pageState(doc)).toMatchObject({ headline: 'Neu', [SHAPES]: [{ x: 7 }] });
    expect(readDocumentFormat(doc)).toBe('slide-16-9');
  });

  it('a state the codec rejects changes nothing, the format included', () => {
    const doc = v4Doc(pages);
    const manager = open(doc);
    const before = JSON.stringify(serializeDeck(doc));
    const vector = Y.encodeStateVector(doc);
    expect(() =>
      act(() => {
        manager.result.current.resizeDesign!(
          'slide-16-9',
          new Map([[PAGE_ID, { [SHAPES]: [{ id: 's1', onClick: () => 1 }] }]])
        );
      })
    ).toThrow();
    expect(readDocumentFormat(doc)).toBeNull();
    expect(JSON.stringify(serializeDeck(doc))).toBe(before);
    expect(Y.encodeStateVector(doc)).toEqual(vector);
  });

  it('writes nothing for a client that may not write', () => {
    const doc = v4Doc(pages);
    const manager = renderHook(() =>
      usePageManager({
        initialConfigId: 'fixture-poster',
        initialProps: {},
        collaborative: { ydoc: doc, isSynced: true, isLocalLoaded: true, canWrite: false },
      })
    );
    expect(manager.result.current.resizeDesign).toBeNull();
  });
});
