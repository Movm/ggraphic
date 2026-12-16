// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Template previews, drawn on demand in the brand.
 *
 * A tile asks for its preview once it scrolls into view (`useTemplatePreview`). The queue that
 * renders them one at a time, offscreen, through the editor's own canvas, and the cache live in
 * the editor package (`PreviewQueue`, shared with `GgraphicPreview`); this file is what is the
 * Studio's own: which page a catalogue entry places, the sample photos, the brand's fonts. The
 * result is cached by `previewKey`, which carries the brand's fingerprint: a changed brand asks
 * again, an unchanged one never does.
 */
import { type BrandPack, brandFingerprint, type SchemeId } from '@ggraphic/core';
import { activeBrand } from '@ggraphic/editor/brand';
import { loadCanvasConfig, type FullCanvasConfig } from '@ggraphic/editor/config';
import { cachedPreview, requestPreview, type PreviewJob } from '@ggraphic/editor/shell';
import { SAMPLE_PHOTOS } from '@ggraphic/templates-open/photos';
import { useCallback, useEffect, useState } from 'react';

import { prepareBrandPack } from '../../brandLoader';

import { formatSize } from '../document';

import { FREE_PAGE_CONFIG_ID } from './ids';
import { type CatalogEntry } from './catalog';
import { templatePageState } from './instantiate';
import { withSamplePhotos } from './samplePhotos';

export { cachedPreview, PreviewHost, requestPreview, resetPreviews } from '@ggraphic/editor/shell';

/** Width of a rendered preview in px; a gallery tile shows it at most this wide. */
const PREVIEW_WIDTH = 480;

export function previewKey(
  entry: CatalogEntry,
  schemeId: SchemeId,
  formatId: string,
  brand: BrandPack
): string {
  return `${entry.id}@${entry.version}|${schemeId}|${formatId}|${brandFingerprint(brand)}`;
}

/** The queue's job for `entry`: its page state is built while the job renders, so a throw ends only this job. */
export function previewJob(
  key: string,
  entry: CatalogEntry,
  schemeId: SchemeId,
  formatId: string,
  brand: BrandPack
): PreviewJob {
  return {
    key,
    formatId,
    width: PREVIEW_WIDTH,
    // The page config reads the active brand when it is built (its type face), so it is kept per brand.
    configKey: brandFingerprint(activeBrand()),
    // Boundary cast: the loader hands back the registry's config untyped.
    loadConfig: () => loadCanvasConfig(FREE_PAGE_CONFIG_ID) as Promise<FullCanvasConfig>,
    state: () => {
      const placed = templatePageState(entry, formatId, { schemeId, brand });
      // Sample photos fill empty slots in the preview only; this state is drawn and dropped.
      return placed && withSamplePhotos(placed, SAMPLE_PHOTOS, entry.id, formatSize(formatId));
    },
  };
}

/** The preview of `entry` in the active brand; it is requested once the element of `ref` is on screen. */
export function useTemplatePreview(
  entry: CatalogEntry,
  schemeId: SchemeId,
  formatId: string,
  brand: BrandPack = activeBrand()
): { ref: React.RefCallback<HTMLElement>; src: string | null } {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [rendered, setRendered] = useState<{ key: string; src: string } | null>(null);
  const key = previewKey(entry, schemeId, formatId, brand);
  const ref = useCallback((node: HTMLElement | null) => setElement(node), []);

  useEffect(() => {
    if (!element) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setVisible(true);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  useEffect(() => {
    if (!visible) return;
    // Fonts and logo sizes of this brand are ready before its page is drawn.
    let cancel = () => {};
    let live = true;
    void prepareBrandPack(brand).then(() => {
      if (!live) return;
      cancel = requestPreview(previewJob(key, entry, schemeId, formatId, brand), (src) => {
        if (src) setRendered({ key, src });
      });
    });
    return () => {
      live = false;
      cancel();
    };
  }, [visible, key, entry, schemeId, formatId, brand]);

  // A preview of another brand is never shown for this one.
  return { ref, src: rendered?.key === key ? rendered.src : cachedPreview(key) };
}
