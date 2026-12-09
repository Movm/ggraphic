// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Centralized Y.Doc key strings. A typo in any of these is a silent
 * data-loss bug — keep all references through this module so a rename
 * stays synchronized. A server that writes canvas Y.Docs imports them from
 * `@ggraphic/core/ydoc` instead of re-declaring the literals.
 */
export const YDOC_KEYS = {
  /** Current multi-page container: Y.Map<pageId, page Y.Map>. */
  pagesById: 'pagesById',
  /** Doc-level markers: seed watermark, one-shot migration flags. */
  meta: 'meta',
  /** Fractional order key on each page Y.Map (lexicographic sort). */
  pos: 'pos',
  /** Set in `meta` once pages were seeded (server-authoritative or client). */
  pagesSeeded: 'pagesSeeded',
  /** Set in `meta` after the legacy pages-array/root migration ran. */
  legacyMigrated: 'legacyMigrated',
  /** Set in `meta` after root formState was folded into the single page. */
  formStateFolded: 'formStateFolded',
  /**
   * Core document format version in `meta` (`@ggraphic/schema`
   * `CANVAS_DOCUMENT_VERSION`); absent = 1. Only ever raised.
   */
  schemaVersion: 'schemaVersion',
  /**
   * The document's format id in `meta` (a canvas format such as `post-portrait`); absent: the
   * format the host opens the document with. Additive, no version bump: a client that does not
   * know the key ignores it. Written by "Größe ändern" together with the resized pages, in one
   * transaction.
   */
  format: 'format',
  /** Prefix of a host kind's version in `meta`: `kindVersion:<stateKey>`; absent = 1. */
  kindVersionPrefix: 'kindVersion:',

  /**
   * Top-level Y.Map<clientID, counter> each deck replacement bumps under its
   * own client's key, so its page-level undo always reverts something.
   */
  deckReplaceMark: 'deckReplaceMark',

  /** Legacy multi-page container (Y.Array) — migrated into pagesById on open. */
  pages: 'pages',
  /** Legacy root form-state bucket — folded into pages[0].state on open. */
  formState: 'formState',
  legacyRoot: 'legacy_root',
  config: 'config',
  state: 'state',
  id: 'id',
  configId: 'configId',
  /**
   * Legacy watermark set inside `formState` by an authoritative server-side
   * seed (mint-on-open) so the client never seeds template defaults over it.
   */
  seeded: '_seeded',
} as const;

export type YDocKey = (typeof YDOC_KEYS)[keyof typeof YDOC_KEYS];
