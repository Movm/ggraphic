// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The demo's media library: uploaded images live in this tab as object URLs and are gone with it.
 * Without a library of its own the editor's upload yields nothing.
 */
import { useSyncExternalStore } from 'react';

import type { GgraphicEditorProps } from '@ggraphic/editor/embed';

type MediaLibrary = NonNullable<NonNullable<GgraphicEditorProps['services']>['mediaLibrary']>;
type Item = ReturnType<MediaLibrary['useMediaLibrary']>['items'][number];

let uploads: Item[] = [];
let search = '';
let shown: Item[] = uploads;
const listeners = new Set<() => void>();

function publish(): void {
  const query = search.trim().toLowerCase();
  shown = uploads.filter((item) => (item.originalFilename ?? '').toLowerCase().includes(query));
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setFilters(filters: { search: string }): void {
  search = filters.search;
  publish();
}

/** The object URL stays valid: the image may still be on a page, or come back with undo. */
function deleteItem(id: string): Promise<void> {
  uploads = uploads.filter((item) => item.id !== id);
  publish();
  return Promise.resolve();
}

const uploader: ReturnType<MediaLibrary['useMediaUpload']> = {
  upload(file, { uploadSource }) {
    const id = crypto.randomUUID();
    const url = URL.createObjectURL(file);
    if (uploadSource === 'upload') {
      uploads = [
        {
          id,
          shareToken: '',
          title: null,
          thumbnailUrl: url,
          mediaUrl: url,
          altText: null,
          originalFilename: file.name,
        },
        ...uploads,
      ];
      publish();
    }
    return Promise.resolve({ id, url });
  },
  isUploading: false,
  progress: 0,
  error: null,
};

export const mediaLibrary: MediaLibrary = {
  useMediaLibrary: () => ({
    items: useSyncExternalStore(subscribe, () => shown),
    isLoading: false,
    error: null,
    pagination: { hasMore: false },
    setFilters,
    deleteItem,
    loadMore: () => Promise.resolve(),
  }),
  useMediaUpload: () => uploader,
  MediaThumb: ({ item, alt }) => <img src={item.thumbnailUrl ?? ''} alt={alt} />,
};
