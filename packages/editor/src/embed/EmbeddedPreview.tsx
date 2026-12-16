// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What `GgraphicPreview` renders in the browser: the registers filled from the props, then the
 * page drawn through the shared preview queue once it scrolls into view.
 */
import { brandFingerprint } from '@ggraphic/core';
import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  cachedPreview,
  PreviewHost,
  requestPreview,
  type PreviewJob,
} from '../components/PreviewQueue.js';
import { loadCanvasConfig } from '../configs/configLoader.js';
import { type FullCanvasConfig } from '../configs/types.js';
import { getCanvasFormatOrDefault } from '../formats/index.js';
import { placeTemplate } from '../page/instantiate.js';
import { aspectOfSize } from '../page/seeds.js';
import { type TemplatePack } from '../page/templatePack.js';

import { syncRegisters } from './registers.js';
import { type GgraphicPreviewProps } from './types.js';

const DEFAULT_WIDTH = 480;

/** The packs by identity, so a key tells two packs with one template id apart. */
const packIds = new WeakMap<TemplatePack, number>();
let lastPackId = 0;
function packId(pack: TemplatePack): number {
  let id = packIds.get(pack);
  if (id === undefined) {
    lastPackId += 1;
    id = lastPackId;
    packIds.set(pack, id);
  }
  return id;
}

/** A short hash of a page's state, for the cache key. */
function hashOf(value: unknown): string {
  const text = JSON.stringify(value) ?? '';
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${text.length}.${hash.toString(36)}`;
}

export default function EmbeddedPreview({
  brand,
  templates,
  locale = 'en',
  templateId,
  page,
  formatId,
  schemeId,
  width = DEFAULT_WIDTH,
  alt,
  className,
  style,
}: GgraphicPreviewProps) {
  // A pending pack suspends here, inside `GgraphicPreview`'s Suspense boundary.
  const pack = templates instanceof Promise ? use(templates) : templates;
  syncRegisters(brand, locale, pack);

  const format = getCanvasFormatOrDefault(formatId);
  const configId = page?.configId ?? templateId!;
  const pageState = page?.state;
  // A host passes a fresh page object every render: the page is told apart by what it holds.
  const pageHash = pageState ? hashOf(pageState) : '';
  const pageStateRef = useRef(pageState);
  pageStateRef.current = pageState;

  const job = useMemo<PreviewJob>(() => {
    const fingerprint = brandFingerprint(brand);
    const configKey = `${packId(pack)}|${configId}|${format.id}|${fingerprint}`;
    return {
      key: `${configKey}|${schemeId ?? ''}|${width}|${pageHash}`,
      formatId: format.id,
      width,
      configKey,
      loadConfig: () => loadCanvasConfig(configId, format.id) as Promise<FullCanvasConfig>,
      state: () => {
        if (pageHash) return pageStateRef.current ?? {};
        // The template as the editor opens it, or in a colour scheme of the host's choice.
        const template = schemeId ? pack.templateOf(configId) : null;
        if (!template) return {};
        return placeTemplate(
          template,
          { width: format.width, height: format.height },
          aspectOfSize(format.width, format.height),
          schemeId,
          brand
        );
      },
    };
  }, [brand, pack, configId, format, schemeId, width, pageHash]);

  const [element, setElement] = useState<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [rendered, setRendered] = useState<{ key: string; src: string } | null>(null);
  const ref = useCallback((node: HTMLElement | null) => setElement(node), []);

  useEffect(() => {
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') return setVisible(true);
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setVisible(true);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  useEffect(() => {
    if (!visible) return;
    return requestPreview(job, (src) => {
      if (src)
        setRendered((was) =>
          was?.key === job.key && was.src === src ? was : { key: job.key, src }
        );
    });
  }, [visible, job]);

  // A preview of another page is never shown for this one.
  const src = rendered?.key === job.key ? rendered.src : cachedPreview(job.key);
  return (
    <div
      ref={ref}
      className={className}
      style={{ aspectRatio: `${format.width} / ${format.height}`, width: '100%', ...style }}
    >
      <PreviewHost />
      {src ? (
        <img
          src={src}
          alt={alt ?? ''}
          style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }}
        />
      ) : null}
    </div>
  );
}
