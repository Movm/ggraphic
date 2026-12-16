// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A page as an image, without an editor: for a gallery of templates or the thumbnail of a
 * stored design. Importing it touches no browser global, so a server-rendered page can import
 * it; the preview itself is drawn only in the browser.
 */
import { lazy, Suspense, useSyncExternalStore } from 'react';

import { getCanvasFormatOrDefault } from '../formats/index.js';

import { type GgraphicPreviewProps } from './types.js';

const EmbeddedPreview = lazy(() => import('./EmbeddedPreview.js'));

const subscribeNever = () => () => {};

/** What shows until the image is there: an empty box of the page's shape, so a list does not jump. */
function PreviewBox({ formatId, className, style }: GgraphicPreviewProps) {
  const { width, height } = getCanvasFormatOrDefault(formatId);
  return (
    <div
      className={className}
      style={{ aspectRatio: `${width} / ${height}`, width: '100%', ...style }}
      aria-hidden="true"
    />
  );
}

export function GgraphicPreview(props: GgraphicPreviewProps) {
  const inBrowser = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false
  );
  if (!inBrowser) return <PreviewBox {...props} />;
  return (
    <Suspense fallback={<PreviewBox {...props} />}>
      <EmbeddedPreview {...props} />
    </Suspense>
  );
}
