// SPDX-License-Identifier: AGPL-3.0-only
import { type BrandPack, type SchemeId } from '@ggraphic/core';
import { type QueryClient } from '@tanstack/react-query';
import { type CSSProperties, type Ref } from 'react';

import { type CanvasEditorServices } from '../CanvasEditorProvider.js';
import { type CanvasEditorExportApi } from '../components/CanvasEditor/types.js';
import { type MessageLocale } from '../i18n/messages.js';
import { type TemplatePack } from '../page/templatePack.js';

/** A design as the host stores it: its format and every page's config and state. */
export interface GgraphicDocument {
  formatId: string;
  pages: { configId: string; state: Record<string, unknown> }[];
}

export interface GgraphicEditorProps {
  /** The brand pack (`defineBrand`, or `defaultBrand` from `@ggraphic/brand-default`). */
  brand: BrandPack;
  /**
   * The templates a document's pages come from: `loadTemplatePack(files)`, which keeps the
   * parser out of the host's entry chunk, or a pack from `templatePackFromJson`.
   */
  templates: TemplatePack | Promise<TemplatePack>;
  /**
   * The design to open, read when the editor mounts (give it a new `key` to open another).
   * Absent: one page of the pack's first template, or a blank page, on the default format.
   */
  document?: GgraphicDocument;
  /** The whole design after every change; store it as it comes. */
  onChange?: (document: GgraphicDocument) => void;
  /** Host services (`CanvasEditorServices`); everything left out keeps the editor's default. */
  services?: CanvasEditorServices;
  /** The language of the editor's texts. Default `en`. */
  locale?: MessageLocale;
  /** The host's React Query client; the editor makes its own when absent. */
  queryClient?: QueryClient;
  /** The design's name, used for file names of downloads. */
  title?: string;
  /**
   * Filled once the editor has loaded in the browser, emptied when it unmounts: render pages as
   * PNG, export the deck as .pptx, read the pages. A callback ref tells the host when it is ready.
   */
  exportApiRef?: Ref<CanvasEditorExportApi>;
}

interface GgraphicPreviewBase extends Pick<GgraphicEditorProps, 'brand' | 'templates' | 'locale'> {
  /** The page's format (`canvasFormats()`); default: the editor's default format. */
  formatId?: string;
  /**
   * The colour scheme the template is drawn in (`SchemeId`, e.g. `primary`). Absent: the
   * template as the editor opens it.
   */
  schemeId?: SchemeId;
  /** Width of the rendered image in px; the image scales to the box it sits in. Default 480. */
  width?: number;
  /** The image's alternative text. Absent: the image is decorative. */
  alt?: string;
  className?: string;
  style?: CSSProperties;
}

/** A page of the host's own, as `GgraphicDocument` stores it. */
export type GgraphicPreviewPage = GgraphicDocument['pages'][number];

/** What `GgraphicPreview` draws: a template of the pack, or a page as a document stores it. */
export type GgraphicPreviewProps = GgraphicPreviewBase &
  (
    | {
        /** A template of `templates`, or `BLANK_PAGE_ID`. */
        templateId: string;
        page?: never;
      }
    | { templateId?: never; page: GgraphicPreviewPage }
  );
