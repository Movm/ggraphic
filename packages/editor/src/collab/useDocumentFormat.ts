// SPDX-License-Identifier: AGPL-3.0-only
import { useCallback, useSyncExternalStore } from 'react';

import { observeDocumentFormat, readDocumentFormat } from './documentFormat.js';

import type * as Y from 'yjs';

/** The format id the document carries (`meta.format`), live; `null` when it has none. */
export function useDocumentFormat(doc: Y.Doc | null): string | null {
  const subscribe = useCallback(
    (onChange: () => void) => (doc ? observeDocumentFormat(doc, onChange) : () => {}),
    [doc]
  );
  return useSyncExternalStore(subscribe, () => (doc ? readDocumentFormat(doc) : null));
}
