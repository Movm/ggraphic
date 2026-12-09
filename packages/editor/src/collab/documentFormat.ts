// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The document's own format: `meta.format` in the Y.Doc, a canvas format id. Absent, the format the
 * host opens the document with applies, as before. Present, it wins and every peer follows it live,
 * so a resize shows up for collaborators. Additive: no document version, a client that does not know
 * the key ignores it (DOCUMENT_VERSIONING.md, "Document format").
 */
import type * as Y from 'yjs';

import { YDOC_KEYS } from './ydocKeys.js';

const metaOf = (doc: Y.Doc): Y.Map<unknown> => doc.getMap<unknown>(YDOC_KEYS.meta);

/** The format id the document carries, or `null` when it has none (or something that is no id). */
export function readDocumentFormat(doc: Y.Doc): string | null {
  const value = metaOf(doc).get(YDOC_KEYS.format);
  return typeof value === 'string' && value !== '' ? value : null;
}

/**
 * Writes the document's format. Inside the caller's transaction when there is one, so it can be one
 * undo step with other writes; a no-op when the document already carries it.
 */
export function setDocumentFormat(doc: Y.Doc, formatId: string): void {
  if (readDocumentFormat(doc) === formatId) return;
  metaOf(doc).set(YDOC_KEYS.format, formatId);
}

/** Calls `listener` whenever the document's format changes, local or remote, until the returned stop. */
export function observeDocumentFormat(doc: Y.Doc, listener: (formatId: string | null) => void) {
  const meta = metaOf(doc);
  const onMeta = (event: Y.YMapEvent<unknown>) => {
    if (event.keysChanged.has(YDOC_KEYS.format)) listener(readDocumentFormat(doc));
  };
  meta.observe(onMeta);
  return () => meta.unobserve(onMeta);
}
