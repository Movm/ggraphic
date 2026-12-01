// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Two clients edit the sticky notes of one board at the same time, through the editor's own
 * page-state writer (`updatePageStateById`) on version 4 documents, so every note is a Yjs
 * structure per property. Edits of different notes, or of different properties of one note, all
 * survive; two edits of the same property leave exactly one value, the same on both.
 */
import { liftDocumentState } from '@ggraphic/core/ydoc';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';

import { registerStickyNoteKind, type StickyNote } from './kinds/stickyNote.js';
import { editorStateKeyClasses } from '../collab/pagesDoc.js';
import {
  getMetaMap,
  readPages,
  seedPagesIfEmpty,
  updatePageStateById,
} from '../collab/pagesDoc.js';
import { PAGES_STATE_ORIGIN } from '../collab/useYjsPages.js';
import { YDOC_KEYS } from '../collab/ydocKeys.js';

const PAGE = 'board-1';
const note = (id: string): StickyNote => ({
  id,
  x: 100,
  y: 100,
  width: 200,
  height: 200,
  color: 'yellow',
  text: id,
});

function boardDoc(): Y.Doc {
  registerStickyNoteKind();
  const doc = new Y.Doc();
  doc.clientID = 2;
  seedPagesIfEmpty(doc, [
    { id: PAGE, configId: 'whiteboard', state: { stickyNotes: [note('n1'), note('n2')] } },
  ]);
  doc.transact(() => {
    getMetaMap(doc).set(YDOC_KEYS.schemaVersion, 3);
    getMetaMap(doc).set(YDOC_KEYS.formStateFolded, true);
    liftDocumentState(doc, editorStateKeyClasses());
    getMetaMap(doc).set(YDOC_KEYS.schemaVersion, 4);
  });
  return doc;
}

const notesOf = (doc: Y.Doc) =>
  readPages(doc).find((p) => p.id === PAGE)!.state.stickyNotes as StickyNote[];
const byId = (doc: Y.Doc, id: string) => notesOf(doc).find((n) => n.id === id)!;

/** Edits `id` from `doc`'s own view of the list, as the canvas emits it. */
const edit = (doc: Y.Doc, id: string, patch: Partial<StickyNote>) =>
  doc.transact(
    () =>
      updatePageStateById(doc, PAGE, {
        stickyNotes: notesOf(doc).map((n) => (n.id === id ? { ...n, ...patch } : n)),
      }),
    PAGES_STATE_ORIGIN
  );

/** Two replicas that have not seen each other's edits until `sync()`. */
function pair() {
  const a = boardDoc();
  const b = new Y.Doc();
  b.clientID = 1;
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
  const sync = () => {
    const toB = Y.encodeStateAsUpdate(a, Y.encodeStateVector(b));
    const toA = Y.encodeStateAsUpdate(b, Y.encodeStateVector(a));
    Y.applyUpdate(b, toB);
    Y.applyUpdate(a, toA);
  };
  return { a, b, sync };
}

describe('sticky notes edited concurrently', () => {
  it('stores the list as structures (document version 4)', () => {
    const { a } = pair();
    const state = readPages(a)[0]!;
    const list = a.getMap<Y.Map<Y.Map<unknown>>>(YDOC_KEYS.pagesById).get(PAGE)!.get('state');
    expect((list as Y.Map<unknown>).get('stickyNotes')).toBeInstanceOf(Y.Map);
    expect(state.state.stickyNotes).toHaveLength(2);
  });

  it('keeps all three edits: text and x of one note, colour of another', () => {
    const { a, b, sync } = pair();
    edit(a, 'n1', { text: 'from A' });
    edit(b, 'n1', { x: 500 });
    edit(b, 'n2', { color: 'pink' });
    sync();
    for (const doc of [a, b]) {
      expect(byId(doc, 'n1').text).toBe('from A');
      expect(byId(doc, 'n1').x).toBe(500);
      expect(byId(doc, 'n2').color).toBe('pink');
    }
  });

  it('settles on exactly one text when both edit the same note', () => {
    const { a, b, sync } = pair();
    edit(a, 'n1', { text: 'from A' });
    edit(b, 'n1', { text: 'from B' });
    sync();
    const seen = byId(a, 'n1').text;
    expect(['from A', 'from B']).toContain(seen);
    expect(byId(b, 'n1').text).toBe(seen);
    expect(notesOf(a)).toEqual(notesOf(b));
  });

  it('keeps a note added by one side while the other edits another', () => {
    const { a, b, sync } = pair();
    updatePageStateById(a, PAGE, { stickyNotes: [...notesOf(a), note('n3')] });
    edit(b, 'n2', { text: 'edited' });
    sync();
    for (const doc of [a, b]) {
      expect(
        notesOf(doc)
          .map((n) => n.id)
          .sort()
      ).toEqual(['n1', 'n2', 'n3']);
      expect(byId(doc, 'n2').text).toBe('edited');
    }
  });
});
