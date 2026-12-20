// SPDX-License-Identifier: AGPL-3.0-only
import {
  liftDocumentState,
  liftSalt,
  mayWriteStructured,
  transactDeterministically,
} from '@ggraphic/core/ydoc';
import {} from '@ggraphic/core/internal/ydoc/internal';
import { documentMigrations, type DocumentRefusal } from '@ggraphic/schema';
import { useEffect, useMemo, useRef, useState } from 'react';
import { v4 as uuid } from 'uuid';
import * as Y from 'yjs';

import {
  migrateYDocument,
  readYDocRefusal,
  stampYDocument,
  type YDocMigration,
} from './documentVersion.js';
import { readDocumentFormat, setDocumentFormat } from './documentFormat.js';
import {
  appendPage,
  assertDeckWritable,
  duplicatePageById,
  editorStateKeyClasses,
  foldLegacyFormStateIntoFirstPage,
  getMetaMap,
  getPagesMap,
  insertPageAt,
  isUnseeded,
  migrateLegacyDoc,
  movePageById,
  readPages,
  removePageById,
  replaceDeck,
  restorePageStateKeys,
  sameStateValue,
  seedPageId,
  seedPagesIfEmpty,
  setPageConfigById,
  updatePageStateById,
  type PageDef,
  type PageView,
  type ReplaceDeckOps,
} from './pagesDoc.js';
import { plainFallbackReporter } from './stateWriteWarnings.js';
import { YDOC_KEYS } from './ydocKeys.js';
import { type HistoryStamps, nextHistoryStamp } from '../utils/historyStamp.js';

import { useCanvasEditorServices } from '../CanvasEditorProvider.js';

import type { CanvasCarouselService } from '../hostServices.js';

// Structural page ops (add/remove/duplicate/move/convert) — tracked by the
// page UndoManager.
const LOCAL_ORIGIN = Symbol('canvas-editor-pages-local');
// Per-keystroke template-field dual-writes — deliberately NOT tracked: they
// would flood the page-op undo stack with thousands of discrete entries.
const STATE_ORIGIN = Symbol('canvas-editor-pages-state');
// Seeding + legacy migration — not tracked either: the first Ctrl+Z in a
// fresh editor must not "undo the seed" and blank the document.
const SETUP_ORIGIN = Symbol('canvas-editor-pages-setup');

// Re-applies a replaced deck's page states after its undo/redo — untracked,
// but unlike STATE_ORIGIN not skipped by the mounted canvases.
const RESTORE_ORIGIN = Symbol('canvas-editor-pages-restore');
const DECK_STATES = 'deckStates';
/** When the step was first taken; Undo and Redo carry it across (`utils/historyStamp`). */
const STEP_STAMP = 'stepStamp';

type StackEvent = { stackItem: { meta: Map<unknown, unknown> }; type: 'undo' | 'redo' };

/** A new stack item gets a stamp; one Undo or Redo creates keeps the original's (see onPopped). */
function stampStackItem(event: StackEvent): void {
  if (!event.stackItem.meta.has(STEP_STAMP))
    event.stackItem.meta.set(STEP_STAMP, nextHistoryStamp());
}

/** Undo/Redo pushed the item's mirror onto the other stack before popping it. */
function carryStepStamp(manager: Y.UndoManager, event: StackEvent): void {
  const stamp = event.stackItem.meta.get(STEP_STAMP);
  if (typeof stamp !== 'number') return;
  const mirror = event.type === 'undo' ? manager.redoStack : manager.undoStack;
  mirror[mirror.length - 1]?.meta.set(STEP_STAMP, stamp);
}

const stackStamp = (stack: readonly { meta: Map<unknown, unknown> }[]): number | null => {
  const stamp = stack[stack.length - 1]?.meta.get(STEP_STAMP);
  return typeof stamp === 'number' ? stamp : null;
};

/**
 * What a mounted canvas writes back for a page state it receives: its
 * template's createInitialState, restricted to the keys the canvas emits.
 * Null when the page's template is not loaded (nothing of it is mounted).
 */
export type NormalizeEcho = (
  configId: string,
  state: Record<string, unknown>
) => Record<string, unknown> | null;

type States = Map<string, Record<string, unknown>>;

interface DeckStates {
  before: States;
  after: States;
  /** The canvas echo of each state above — what every client writes back for it. */
  beforeEcho: States;
  afterEcho: States;
}

function snapshotStates(doc: Y.Doc, normalize: NormalizeEcho | null) {
  const states: States = new Map();
  const echoes: States = new Map();
  for (const v of readPages(doc)) {
    const state = JSON.parse(JSON.stringify(v.state)) as Record<string, unknown>;
    states.set(v.id, state);
    let echo: Record<string, unknown> | null = null;
    try {
      echo = normalize?.(v.configId, state) ?? null;
    } catch (err) {
      // Runs after the replacement committed: without an echo the undo only restores exact states.
      console.warn('[useYjsPages] canvas echo failed for page', v.id, err);
    }
    if (echo) echoes.set(v.id, echo);
  }
  return { states, echoes };
}

/**
 * Yjs undo only reverts the items its own transaction wrote. Every mounted
 * canvas — on this client and on each collaborator's — echoes a replaced page
 * right back, and those newer items survive the undo. So a deck replacement
 * keeps the states it changed, and its undo/redo writes them back key by key
 * where the live value still is the opposite snapshot or its canvas echo. Any
 * other value is a real edit, whoever made it and whenever: it is kept.
 */
function restoreDeckStates(
  doc: Y.Doc,
  manager: Y.UndoManager,
  event: { stackItem: { meta: Map<unknown, unknown> }; type: 'undo' | 'redo' }
): void {
  const states = event.stackItem.meta.get(DECK_STATES) as DeckStates | undefined;
  if (!states) return;
  // The opposite stack's new item carries them on, for redo after undo and back.
  const mirror = event.type === 'undo' ? manager.redoStack : manager.undoStack;
  mirror[mirror.length - 1]?.meta.set(DECK_STATES, states);
  const [target, other, otherEcho] =
    event.type === 'undo'
      ? [states.before, states.after, states.afterEcho]
      : [states.after, states.before, states.beforeEcho];
  const live = new Set(readPages(doc).map((v) => v.id));
  doc.transact(() => {
    for (const [id, state] of target) {
      if (!live.has(id)) continue;
      const expected = other.get(id) ?? {};
      const echo = otherEcho.get(id);
      const keys = new Set([...Object.keys(state), ...Object.keys(expected)]);
      restorePageStateKeys(
        doc,
        id,
        state,
        keys,
        (key, value) =>
          sameStateValue(value, expected[key]) ||
          (echo !== undefined && Object.hasOwn(echo, key) && sameStateValue(value, echo[key]))
      );
    }
  }, RESTORE_ORIGIN);
}

/**
 * Origin of this client's own page-state dual-writes. Exported so
 * useYjsPageStateSync can skip them — without the filter every local
 * keystroke (dual-written into the page state map by CanvasEditor) would
 * round-trip back into component state and rebuild it mid-typing.
 * Structural ops (LOCAL_ORIGIN) are NOT skipped: the carousel chrome they
 * rewrite (the host's `carousel.refreshChrome`) must reach the mounted canvases.
 */
export const PAGES_STATE_ORIGIN: unknown = STATE_ORIGIN;

export type YjsPageView = PageView;

export interface SeedPageDef extends Omit<PageDef, 'id'> {
  /**
   * Stable page id. Provide it when the caller's world already references
   * pages by id (chat deck patches address `initial_state.pages[i].id`);
   * omitted ids fall back to deterministic `seed-<index>` so racing seeds
   * still converge.
   */
  id?: string;
}

export interface YjsPagesApi {
  pages: PageView[];
  isSeeded: boolean;
  /** Seed a fresh page list. No-op if pages already populated or watermarked. */
  seedIfEmpty: (defs: SeedPageDef[]) => void;
  addPage: (def: PageDef) => void;
  insertPage: (index: number, def: PageDef) => void;
  /** Deep-clone a page (state + config) right after the source; returns the new id. */
  duplicatePage: (sourceId: string) => string | null;
  removePage: (id: string) => void;
  movePage: (id: string, direction: 'up' | 'down') => void;
  /** Patch fields on a page's `state` Y.Map. */
  updatePageState: (id: string, partial: Record<string, unknown>) => void;
  /** Convert a page to another template in place (keeps id, pos). */
  setPageConfig: (id: string, configId: string, newState: Record<string, unknown>) => void;
  /** Apply updates/inserts/removes as ONE undo step; updated pages get their whole state replaced. Returns inserted page ids. */
  replaceDeck: (ops: ReplaceDeckOps) => string[];
  /** Undo the last LOCAL page operation (add/remove/duplicate/move). */
  undoPageOp: () => void;
  /** Redo the most recently undone page operation. */
  redoPageOp: () => void;
  /**
   * Verwerfen of the newest `replaceDeck`: undoes back to before it (page ops
   * made since go with it) and drops the redo stack, so Redo cannot bring the
   * discarded deck back.
   */
  discardReplaceDeck: () => void;
  canUndoPageOp: boolean;
  canRedoPageOp: boolean;
  /** Stamps of the page ops Undo/Redo would reach, read at call time. */
  pageOpStamps: () => HistoryStamps;
  /**
   * Set when this build must not write the doc: it carries a newer document
   * version (or a malformed stamp). Every mutator above is then a no-op and
   * nothing is seeded or lifted; show `pages` read-only.
   */
  schemaRefusal: DocumentRefusal | null;
  /**
   * True when nothing may be written: the doc is refused (`schemaRefusal`), or
   * the client may not write it (`canWrite: false`). Every mutator is a no-op.
   */
  readOnly: boolean;
}

const noChrome: CanvasCarouselService['refreshChrome'] = () => {};

const noop = () => {};
const noStamps = (): HistoryStamps => ({ undo: null, redo: null });

/**
 * The API of a doc this client must not write: its pages, and nothing that
 * changes them. `schemaRefusal` says why when the build refuses the doc; it is
 * null for a client that may not write (`canWrite: false`).
 */
function readOnlyApi(pages: PageView[], schemaRefusal: DocumentRefusal | null): YjsPagesApi {
  return {
    pages,
    // Seeded as far as the page manager is concerned: it must not seed over it.
    isSeeded: true,
    seedIfEmpty: noop,
    addPage: noop,
    insertPage: noop,
    duplicatePage: () => null,
    removePage: noop,
    movePage: noop,
    updatePageState: noop,
    setPageConfig: noop,
    replaceDeck: () => [],
    undoPageOp: noop,
    redoPageOp: noop,
    discardReplaceDeck: noop,
    canUndoPageOp: false,
    canRedoPageOp: false,
    pageOpStamps: noStamps,
    schemaRefusal,
    readOnly: true,
  };
}

/**
 * Brings a writable doc to this build's version: the version steps (`migrateYDocument`, which
 * raises the stamp), then, when `lift`, the version 4 lift of every classed key that still holds
 * plain JSON. One transaction, so a peer receives the stamp and the first structured values in
 * one update (rule 2 of "Version 4" in DOCUMENT_VERSIONING.md). The lift is triggered by the
 * stamp or by the data: it also runs over plain data an old writer left under a version 4
 * stamp. An empty, unseeded doc is left alone; its seed stamps it.
 *
 * With `lift`, the transaction runs under the deterministic lift identity
 * (`transactDeterministically`): every write in it is a pure function of the document state, so
 * two clients settling the same state write identical structs, Yjs keeps one copy, and what each
 * then edits lands in the same structures. Without `lift` it runs under this client's own id, as
 * before element storage.
 */
function settleDocument(doc: Y.Doc, lift: boolean): YDocMigration {
  if (isUnseeded(doc)) return { status: 'current' };
  const settle = (): YDocMigration => {
    const outcome = migrateYDocument(doc);
    if (outcome.status === 'invalid' || outcome.status === 'newer') return outcome;
    // Rule 1: structure only under a stamp of 4 or above, which the step above has just written.
    if (lift && mayWriteStructured(doc)) {
      liftDocumentState(doc, editorStateKeyClasses(), {
        onPlainFallback: plainFallbackReporter(doc),
      });
    }
    return outcome;
  };
  if (!lift) return doc.transact(settle, SETUP_ORIGIN);
  const salt = liftSalt(
    {
      schemaVersion: documentMigrations.coreVersion,
      kindVersions: documentMigrations.kindVersions(),
    },
    editorStateKeyClasses()
  );
  return transactDeterministically(doc, salt, settle, SETUP_ORIGIN);
}

const shallowEqualState = (a: Record<string, unknown>, b: Record<string, unknown>): boolean => {
  const keysA = Object.keys(a);
  if (keysA.length !== Object.keys(b).length) return false;
  for (const k of keysA) {
    if (a[k] !== b[k]) return false;
  }
  return true;
};

/**
 * Mirror a Y.Doc's `pagesById` map into React state and expose mutation
 * helpers that wrap each change in a `ydoc.transact` so it propagates to
 * remote peers. Migrates legacy docs (pages Y.Array, legacy_root) once.
 *
 * `canWrite` is whether this client may write the doc (the host's connection
 * scope, not the user's role in the UI):
 * - `true`: the open runs the legacy lifts, the version steps and the
 *   version 4 lift, and the mutators write.
 * - `false`: nothing is written, not even on open (no lift, no stamp, no
 *   seed); the pages stay live and every mutator is a no-op. A read-only
 *   share must pass it: a write its server drops would leave this client's
 *   own lift winning locally over everyone's edits.
 * - omitted: as before element storage, the open runs the legacy lifts and
 *   the version steps and the mutators write, but the open does not lift;
 *   a key becomes structured when this client writes it.
 */
export function useYjsPages(
  ydoc: Y.Doc | null,
  isSynced: boolean,
  normalizeEcho: NormalizeEcho | null = null,
  canWrite?: boolean
): YjsPagesApi | null {
  const [version, setVersion] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  // Keyed by doc, not by hook instance — collab providers can hand us a NEW
  // Y.Doc mid-session (reconnect), and skipping migration on the replacement
  // doc would let the default seed shadow a legacy deck.
  const migratedDocsRef = useRef(new WeakSet<Y.Doc>());
  // A lift that failed (a step broke the page set): the doc stays unwritten.
  const [failedLift, setFailedLift] = useState<{ doc: Y.Doc; refusal: DocumentRefusal } | null>(
    null
  );
  const undoManagerRef = useRef<Y.UndoManager | null>(null);
  // Identity cache: untouched pages keep their PageView (and state object)
  // identity across version bumps, so memo'd PageWrappers don't re-render
  // whenever ANY page changes.
  const viewsRef = useRef<PageView[]>([]);
  // The host keeps the carousel chrome true after page ops; without it they leave it as is.
  const refreshChrome = useCanvasEditorServices().carousel?.refreshChrome ?? noChrome;

  useEffect(() => {
    if (!ydoc || !isSynced) return undefined;
    const writable = canWrite !== false;
    const lift = canWrite === true;
    const pagesMap = getPagesMap(ydoc);
    const meta = getMetaMap(ydoc);

    // Brings the doc to this build's document version, or leaves it alone
    // when it is newer. Re-run when a version stamp changes remotely: a
    // stamp raced down by an older client is lifted again (the steps are
    // idempotent), a newer one turns this client read-only. Neither loops —
    // this client writes only while the stored version is below its own, or
    // a classed key still holds plain JSON. The version steps are triggered
    // by the stamp; the version 4 lift also by the data (`settleDocument`).
    let disposed = false;
    const reportFailed = (outcome: YDocMigration) => {
      if (outcome.status !== 'invalid' && outcome.status !== 'newer') return;
      console.error('[useYjsPages] document version not lifted:', outcome);
      setFailedLift({ doc: ydoc, refusal: outcome });
    };
    const settleVersion = () => {
      if (disposed || !writable || readYDocRefusal(ydoc)) return;
      reportFailed(settleDocument(ydoc, lift));
    };

    // A client that may not write runs no setup at all; it runs once it may.
    if (writable && !migratedDocsRef.current.has(ydoc)) {
      migratedDocsRef.current.add(ydoc);
      // A newer doc is not touched at all, not even by the legacy lift.
      if (!readYDocRefusal(ydoc)) {
        // The legacy lifts first, under this client's own id: they mint a
        // timestamped page id and iterate in replica order, so they cannot be
        // part of the deterministic transaction below. They write only into
        // documents from before version 1 or not yet folded. The stamp and the
        // version 4 lift then come in one transaction (rule 2).
        ydoc.transact(() => {
          migrateLegacyDoc(ydoc);
          foldLegacyFormStateIntoFirstPage(ydoc);
        }, SETUP_ORIGIN);
        reportFailed(settleDocument(ydoc, lift));
      }
    }

    const isVersionKey = (key: string) =>
      key === YDOC_KEYS.schemaVersion || key.startsWith(YDOC_KEYS.kindVersionPrefix);
    const onMeta = (event: Y.YMapEvent<unknown>) => {
      if (event.transaction.origin === SETUP_ORIGIN) return;
      if (![...event.keysChanged].some(isVersionKey)) return;
      // Re-render to pick up a refusal; lift outside the remote transaction.
      setVersion((v) => v + 1);
      queueMicrotask(settleVersion);
    };
    meta.observe(onMeta);

    // Re-derive on every change — local AND remote. The writer hooks below
    // mutate the Y.Doc only; they don't keep a separate React mirror, so
    // skipping local-origin events would leave React showing stale data.
    const onChange = () => {
      setVersion((v) => v + 1);
    };
    pagesMap.observeDeep(onChange);

    // Undo manager scoped to LOCAL_ORIGIN — only structural page ops are
    // tracked (state dual-writes use STATE_ORIGIN, seeds SETUP_ORIGIN, layer
    // edits in yjsBinding.ts their own symbol). captureTimeout=0 ensures
    // each page op is a discrete undo step.
    // `meta` is in scope for the document format a resize writes beside the pages; everything
    // else that writes it (seed, version stamps, lifts) runs under an untracked origin.
    const undoManager = new Y.UndoManager(
      [pagesMap, meta, ydoc.getMap(YDOC_KEYS.deckReplaceMark)],
      { trackedOrigins: new Set([LOCAL_ORIGIN]), captureTimeout: 0 }
    );
    undoManagerRef.current = undoManager;
    const onUndoChange = () => setHistoryVersion((v) => v + 1);
    const onPopped = (event: Parameters<typeof restoreDeckStates>[2]) => {
      carryStepStamp(undoManager, event);
      restoreDeckStates(ydoc, undoManager, event);
    };
    undoManager.on('stack-item-added', stampStackItem);
    undoManager.on('stack-item-added', onUndoChange);
    undoManager.on('stack-item-popped', onPopped);
    undoManager.on('stack-item-popped', onUndoChange);
    undoManager.on('stack-cleared', onUndoChange);

    setVersion((v) => v + 1);
    return () => {
      disposed = true;
      meta.unobserve(onMeta);
      pagesMap.unobserveDeep(onChange);
      undoManager.off('stack-item-added', stampStackItem);
      undoManager.off('stack-item-added', onUndoChange);
      undoManager.off('stack-item-popped', onPopped);
      undoManager.off('stack-item-popped', onUndoChange);
      undoManager.off('stack-cleared', onUndoChange);
      undoManager.destroy();
      undoManagerRef.current = null;
    };
  }, [ydoc, isSynced, canWrite]);

  return useMemo<YjsPagesApi | null>(() => {
    if (!ydoc || !isSynced) return null;

    // A pure read, so the first synced render already refuses — before any
    // effect could seed or write.
    const schemaRefusal =
      readYDocRefusal(ydoc) ?? (failedLift?.doc === ydoc ? failedLift.refusal : null);
    if (schemaRefusal) return readOnlyApi(readPages(ydoc), schemaRefusal);

    const fresh = readPages(ydoc);
    const prev = viewsRef.current;
    const prevById = new Map(prev.map((v) => [v.id, v]));
    let unchanged = fresh.length === prev.length;
    const stable = fresh.map((view, i) => {
      const cached = prevById.get(view.id);
      if (
        cached &&
        cached.yMap === view.yMap &&
        cached.stateEpoch === view.stateEpoch &&
        cached.configId === view.configId &&
        cached.pos === view.pos &&
        shallowEqualState(cached.state, view.state)
      ) {
        if (prev[i] !== cached) unchanged = false;
        return cached;
      }
      unchanged = false;
      return view;
    });
    const pages = unchanged ? prev : stable;
    viewsRef.current = pages;
    // Live pages, nothing that writes: the canvases stay bound and follow remote edits.
    if (canWrite === false) return readOnlyApi(pages, null);

    const seedIfEmpty: YjsPagesApi['seedIfEmpty'] = (defs) => {
      ydoc.transact(() => {
        if (!isUnseeded(ydoc)) return;
        // Stamp first: the seed builds its pages structured only under a
        // version 4 stamp, and stamp and pages reach peers in one update.
        stampYDocument(ydoc);
        seedPagesIfEmpty(
          ydoc,
          defs.map((def, index) => ({ ...def, id: def.id ?? seedPageId(index) }))
        );
        // Fold NOW, in the same transaction — deferring to a later open
        // would overwrite page edits made in between (see pagesDoc).
        foldLegacyFormStateIntoFirstPage(ydoc);
      }, SETUP_ORIGIN);
    };

    const addPage: YjsPagesApi['addPage'] = (def) => {
      ydoc.transact(() => {
        appendPage(ydoc, def);
        refreshChrome(ydoc);
      }, LOCAL_ORIGIN);
    };

    const insertPage: YjsPagesApi['insertPage'] = (index, def) => {
      ydoc.transact(() => {
        insertPageAt(ydoc, index, def);
        refreshChrome(ydoc);
      }, LOCAL_ORIGIN);
    };

    const duplicatePage: YjsPagesApi['duplicatePage'] = (sourceId) => {
      const newId = uuid();
      let ok = false;
      ydoc.transact(() => {
        ok = duplicatePageById(ydoc, sourceId, newId);
        refreshChrome(ydoc);
      }, LOCAL_ORIGIN);
      return ok ? newId : null;
    };

    const removePage: YjsPagesApi['removePage'] = (id) => {
      ydoc.transact(() => {
        removePageById(ydoc, id);
        refreshChrome(ydoc);
      }, LOCAL_ORIGIN);
    };

    const movePage: YjsPagesApi['movePage'] = (id, direction) => {
      ydoc.transact(() => {
        movePageById(ydoc, id, direction);
        refreshChrome(ydoc);
      }, LOCAL_ORIGIN);
    };

    const updatePageState: YjsPagesApi['updatePageState'] = (id, partial) => {
      ydoc.transact(() => {
        updatePageStateById(ydoc, id, partial);
      }, STATE_ORIGIN);
    };

    const setPageConfig: YjsPagesApi['setPageConfig'] = (id, configId, newState) => {
      ydoc.transact(() => {
        setPageConfigById(ydoc, id, configId, newState);
      }, LOCAL_ORIGIN);
    };

    const replaceDeckOp: YjsPagesApi['replaceDeck'] = (ops) => {
      let ids: string[] = [];
      const before = snapshotStates(ydoc, normalizeEcho);
      const manager = undoManagerRef.current;
      const depth = manager?.undoStack.length ?? 0;
      if (
        ops.format !== undefined &&
        ops.previousFormat !== undefined &&
        readDocumentFormat(ydoc) === null
      ) {
        assertDeckWritable(ydoc, ops);
        ydoc.transact(() => setDocumentFormat(ydoc, ops.previousFormat!), SETUP_ORIGIN);
      }
      ydoc.transact(() => {
        ids = replaceDeck(ydoc, ops, LOCAL_ORIGIN);
        refreshChrome(ydoc);
        // Yjs undo pops nothing when every item it would revert was overwritten
        // since (the canvas echo does exactly that), and silently undoes the
        // next older step instead. A key only this client writes always reverts.
        const mark = ydoc.getMap<number>(YDOC_KEYS.deckReplaceMark);
        const key = String(ydoc.clientID);
        mark.set(key, (mark.get(key) ?? 0) + 1);
      }, LOCAL_ORIGIN);
      const after = snapshotStates(ydoc, normalizeEcho);
      const changed = (id: string) =>
        JSON.stringify(before.states.get(id)) !== JSON.stringify(after.states.get(id));
      const keep = (states: States) => new Map([...states].filter(([id]) => changed(id)));
      if (manager && manager.undoStack.length > depth) {
        const states: DeckStates = {
          before: keep(before.states),
          after: keep(after.states),
          beforeEcho: keep(before.echoes),
          afterEcho: keep(after.echoes),
        };
        manager.undoStack[manager.undoStack.length - 1]!.meta.set(DECK_STATES, states);
      }
      return ids;
    };

    const discardReplaceDeck = () => {
      const manager = undoManagerRef.current;
      if (!manager) return;
      let at = manager.undoStack.length - 1;
      while (at >= 0 && !manager.undoStack[at]!.meta.has(DECK_STATES)) at--;
      if (at < 0) return;
      while (manager.undoStack.length > at) manager.undo();
      manager.clear(false, true);
    };

    const undoManager = undoManagerRef.current;
    return {
      pages,
      isSeeded: pages.length > 0,
      seedIfEmpty,
      addPage,
      insertPage,
      duplicatePage,
      removePage,
      movePage,
      updatePageState,
      setPageConfig,
      replaceDeck: replaceDeckOp,
      undoPageOp: () => undoManager?.undo(),
      redoPageOp: () => undoManager?.redo(),
      discardReplaceDeck,
      canUndoPageOp: (undoManager?.undoStack.length ?? 0) > 0,
      canRedoPageOp: (undoManager?.redoStack.length ?? 0) > 0,
      pageOpStamps: () => {
        const manager = undoManagerRef.current;
        return manager
          ? { undo: stackStamp(manager.undoStack), redo: stackStamp(manager.redoStack) }
          : noStamps();
      },
      schemaRefusal: null,
      readOnly: false,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version/historyVersion invalidate the derived view
  }, [ydoc, isSynced, version, historyVersion, normalizeEcho, refreshChrome, failedLift, canWrite]);
}
