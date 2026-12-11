// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the editor needs from its host for data it does not own: the media
 * library, image shares, image URLs, file delivery, the asset library, the
 * Unsplash search state, print (the imprint) and the carousel chrome.
 * Supplied through `CanvasEditorServices`; the host passes its own
 * implementations, including those for print and the carousel chrome. Services
 * only a host's own UI reads are declared by that host, by augmenting
 * `CanvasEditorHostServices` (and `CanvasPrintService`).
 *
 * The shapes are the structural subset the editor reads, so a host can hand in
 * its own hooks unchanged. The hook-valued services are React hooks: the
 * editor calls them unconditionally once per render, so a host must not swap
 * them in or out while an editor is mounted (a `useMemo`'d services object, as
 * `WebCanvasEditorProvider` builds, never does).
 *
 * Each `use…` helper below returns the host's implementation or the fallback
 * the editor runs on without it: an empty list, an upload that yields nothing,
 * no autosave, image URLs as they are, a plain browser download.
 */

import { useState, useSyncExternalStore, type ComponentType } from 'react';
import { type Doc } from 'yjs';

import { useCanvasEditorServices } from './CanvasEditorProvider.js';
import { messages } from './i18n/catalogue.js';
import { normalizeHex, sameColor } from './utils/colorParse.js';

import type { AdditionalText } from './configs/types.js';
import type { StockImage, UnsplashSearchResult } from '@ggraphic/schema';

// ── Media library ───────────────────────────────────────────────────────────

/** A library item, as far as the editor reads it; the host's items carry more. */
export interface CanvasMediaItem {
  id: string;
  shareToken: string;
  title: string | null;
  /** The full-resolution source when the host has no separate `mediaUrl`. */
  thumbnailUrl: string | null;
  mediaUrl?: string;
  altText: string | null;
  originalFilename: string | null;
}

/**
 * What the editor uploads as: `'upload'` shows in the Uploads tab,
 * `'canvas-element'` is a tool-generated image placed straight onto the canvas.
 */
export type CanvasUploadSource = 'upload' | 'canvas-element';

export interface CanvasMediaLibraryState {
  items: CanvasMediaItem[];
  isLoading: boolean;
  error: string | null;
  pagination: { hasMore: boolean };
  setFilters: (filters: { search: string }) => void;
  deleteItem: (id: string) => Promise<unknown>;
  loadMore: () => Promise<void>;
}

/**
 * Ein Upload-Ergebnis trägt immer einen Link: entweder ein `shareToken` (Hosts mit Freigabe-Link)
 * oder eine direkte Bild-`url`, die zur Platzierungsquelle (`mediaUrl`) wird.
 */
export type CanvasMediaUploadResult =
  | { id: string; shareToken: string; url?: string }
  | { id: string; url: string; shareToken?: string };

export interface CanvasMediaUploadState {
  upload: (
    file: File,
    options: { uploadSource: CanvasUploadSource }
  ) => Promise<CanvasMediaUploadResult | null>;
  isUploading: boolean;
  progress: number;
  error: string | null;
}

export interface CanvasMediaThumbProps {
  /** One of the host's own `items`, so its thumb may read what it put there. */
  item: CanvasMediaItem;
  alt: string;
  sizes?: string;
}

export interface CanvasMediaLibraryService {
  /** Hook: the viewer's images, newest first. */
  useMediaLibrary: (options: {
    initialFilters: { type: 'image'; sort: 'newest' };
  }) => CanvasMediaLibraryState;
  /** Hook: uploads into the library. */
  useMediaUpload: () => CanvasMediaUploadState;
  /** The responsive image of a library item. */
  MediaThumb: ComponentType<CanvasMediaThumbProps>;
}

const NO_ITEMS: CanvasMediaItem[] = [];
const NO_LIBRARY: CanvasMediaLibraryState = {
  items: NO_ITEMS,
  isLoading: false,
  error: null,
  pagination: { hasMore: false },
  setFilters: () => {},
  deleteItem: () => Promise.resolve(),
  loadMore: () => Promise.resolve(),
};
const NO_UPLOAD: CanvasMediaUploadState = {
  upload: () => Promise.resolve(null),
  isUploading: false,
  progress: 0,
  error: null,
};

const useNoMediaLibrary: CanvasMediaLibraryService['useMediaLibrary'] = () => NO_LIBRARY;
const useNoMediaUpload: CanvasMediaLibraryService['useMediaUpload'] = () => NO_UPLOAD;
/** Never rendered in practice: without a library there are no items to show. */
const NoMediaThumb: ComponentType<CanvasMediaThumbProps> = () => null;

export function mediaLibraryOrFallback(
  service: CanvasMediaLibraryService | undefined
): CanvasMediaLibraryService {
  return (
    service ?? {
      useMediaLibrary: useNoMediaLibrary,
      useMediaUpload: useNoMediaUpload,
      MediaThumb: NoMediaThumb,
    }
  );
}

// ── Image shares (autosave, publish) ────────────────────────────────────────

export interface CanvasCreateImageShareParams {
  imageData: string;
  title?: string;
  imageType?: string;
  contentOrigin?: 'ki' | 'sharepic';
  metadata?: Record<string, unknown>;
  originalImage?: string;
  status?: 'draft';
}

export interface CanvasUpdateImageShareParams {
  shareToken: string;
  imageBase64: string;
  title?: string;
  metadata?: Record<string, unknown>;
  originalImage?: string;
}

export interface CanvasImageShareService {
  createImageShare: (params: CanvasCreateImageShareParams) => Promise<{ shareToken: string }>;
  updateImageShare: (params: CanvasUpdateImageShareParams) => Promise<{ shareToken: string }>;
  /** Promotes an autosaved draft before the user shares it. */
  publishShare: (shareToken: string) => Promise<unknown>;
}

// ── Image URLs (working-size variants, originals, placement) ────────────────

/**
 * Where the editor loads a stored image from. A host that keeps a smaller
 * variant of its images names it here; the editor draws that variant while an
 * element is narrow enough for it and the original once it is wider.
 */
export interface CanvasImageUrlService {
  /** Width of the host's variant in px; it is export-quality up to half of it. */
  previewWidth: number;
  /** The variant of a stored image, or the URL unchanged when there is none. */
  previewUrl: (url: string) => string;
  /** Where the original bytes of a stored image are fetched from. */
  originalUrl: (url: string) => string;
  /** The URL a media-library item is placed onto the canvas from. */
  placementUrl: (
    item: Pick<CanvasMediaItem, 'mediaUrl' | 'shareToken' | 'thumbnailUrl'>
  ) => string | null;
}

/** No host: every image is drawn and fetched from the URL it has. */
export const plainImageUrls: CanvasImageUrlService = {
  previewWidth: 0,
  previewUrl: (url) => url,
  originalUrl: (url) => url,
  placementUrl: (item) => item.mediaUrl || item.thumbnailUrl,
};

// ── File delivery (download, share sheet) ───────────────────────────────────

export type CanvasShareRoute = 'web-share' | 'native-host' | null;

export interface CanvasFileDeliveryService {
  downloadDataUrl: (dataUrl: string, filename: string) => void | Promise<void>;
  downloadBlob: (blob: Blob, filename: string) => Promise<void>;
  /** How this page can open a share sheet, or `null` when it cannot. */
  pickShareRoute: () => CanvasShareRoute;
  /** Only called when `pickShareRoute()` answered `'native-host'`. */
  shareDataUrlViaNativeHost: (
    dataUrl: string,
    filename: string,
    options?: { title?: string; text?: string }
  ) => void;
  /** Leads the name of every exported file (`<prefix>-<type>-…`); default `ggraphic`. */
  filenamePrefix?: string;
  /** Title of the native share sheet for an exported image; default `ggraphic`. */
  shareTitle?: string;
}

function clickAnchor(href: string, filename: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** A plain browser: anchor downloads and the Web Share API, no native host. */
export const browserFileDelivery: CanvasFileDeliveryService = {
  downloadDataUrl: (dataUrl, filename) => clickAnchor(dataUrl, filename),
  downloadBlob: (blob, filename) => {
    const url = URL.createObjectURL(blob);
    clickAnchor(url, filename);
    // Revoked later: a download manager may read the URL after the click.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return Promise.resolve();
  },
  pickShareRoute: () =>
    typeof navigator !== 'undefined' && 'share' in navigator ? 'web-share' : null,
  shareDataUrlViaNativeHost: () => {
    throw new Error(messages().errors.noNativeShare);
  },
};

// ── Asset library (sticker and background galleries) ────────────────────────

export type CanvasAssetLibraryKind = 'sticker' | 'background';

/** The public shop, the viewer's own, the viewer's saved ones. */
export type CanvasAssetLibraryScope = 'shop' | 'mine' | 'saved';

/** An asset from the host's library, as far as the editor reads it; the host's items carry more. */
export interface CanvasAssetLibraryItem {
  id: string;
  title: string;
  src: string;
  thumbUrl: string | null;
}

export interface CanvasAssetLibraryFilter {
  kind: CanvasAssetLibraryKind;
  scope: CanvasAssetLibraryScope;
  q: string;
  sort: 'new';
}

export interface CanvasAssetLibraryState {
  items: CanvasAssetLibraryItem[];
  isLoading: boolean;
  isError: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
  refetch: () => Promise<unknown>;
}

/** Hook: one page-wise list of the host's library assets. */
export type UseCanvasAssetLibrary = (filter: CanvasAssetLibraryFilter) => CanvasAssetLibraryState;

const NO_ASSETS: CanvasAssetLibraryState = {
  items: [],
  isLoading: false,
  isError: false,
  hasNextPage: false,
  isFetchingNextPage: false,
  fetchNextPage: () => Promise.resolve(),
  refetch: () => Promise.resolve(),
};

export const useNoAssetLibrary: UseCanvasAssetLibrary = () => NO_ASSETS;

/** @deprecated Use `CanvasAssetLibraryKind`. Removed in the next alpha. */
export type CanvasStudioAssetKind = CanvasAssetLibraryKind;
/** @deprecated Use `CanvasAssetLibraryScope`. Removed in the next alpha. */
export type CanvasStudioAssetScope = CanvasAssetLibraryScope;
/** @deprecated Use `CanvasAssetLibraryItem`. Removed in the next alpha. */
export type CanvasStudioAssetItem = CanvasAssetLibraryItem;
/** @deprecated Use `CanvasAssetLibraryFilter`. Removed in the next alpha. */
export type CanvasStudioAssetsFilter = CanvasAssetLibraryFilter;
/** @deprecated Use `CanvasAssetLibraryState`. Removed in the next alpha. */
export type CanvasStudioAssetsState = CanvasAssetLibraryState;
/** @deprecated Use `UseCanvasAssetLibrary`. Removed in the next alpha. */
export type UseCanvasStudioAssets = UseCanvasAssetLibrary;
/** @deprecated Use `useNoAssetLibrary`. Removed in the next alpha. */
export const useNoStudioAssets = useNoAssetLibrary;

// ── Unsplash search state ───────────────────────────────────────────────────

export type UnsplashSearchFn = (
  query: string,
  page: number,
  perPage: number
) => Promise<UnsplashSearchResult>;

export interface CanvasUnsplashSearchState {
  searchResults: StockImage[];
  totalResults: number;
  isLoadingSearch: boolean;
  searchError: string | null;
  /** Set when the shared hourly Unsplash quota is used up. */
  limit: { retryAt: Date } | null;
  /** Searches left this hour, as last reported by Unsplash. */
  remaining: number | null;
  lastQuery: string;
  searchUnsplash: (query: string) => Promise<void>;
  loadMoreResults: () => Promise<void>;
}

/**
 * Hook: search state over `searchFn`. Host-supplied because the quota notice
 * depends on the error class the host's search function throws.
 */
export type UseCanvasUnsplashSearch = (searchFn: UnsplashSearchFn) => CanvasUnsplashSearchState;

/** Without a host: the query is remembered, results stay empty. */
export const useNoUnsplashSearch: UseCanvasUnsplashSearch = () => {
  const [lastQuery, setLastQuery] = useState('');
  return {
    searchResults: [],
    totalResults: 0,
    isLoadingSearch: false,
    searchError: null,
    limit: null,
    remaining: null,
    lastQuery,
    searchUnsplash: (query) => {
      setLastQuery(query.trim() ? query : '');
      return Promise.resolve();
    },
    loadMoreResults: () => Promise.resolve(),
  };
};

// ── Icon search (a host's catalogue beyond the bundled icon sets) ───────────

/** One search hit; the licence and author are the icon set's. */
export interface CanvasIconHit {
  prefix: string;
  name: string;
  setTitle: string;
  /** SPDX id, e.g. `MIT` or `CC-BY-4.0`. */
  licence: string;
  author: string;
}

/**
 * Searches a large icon catalogue through the host (so the host decides which
 * licences and sources are offered). When the host omits it, the Elements tab
 * searches the bundled icons only and shows nothing extra.
 */
export interface CanvasIconSearchService {
  search: (query: string, signal?: AbortSignal) => Promise<CanvasIconHit[]>;
  /** The icon as SVG markup; the editor stores a copy of it in the design. */
  svg: (prefix: string, name: string) => Promise<string>;
  /** A URL the browser can show the icon from, for the result grid. */
  previewUrl: (prefix: string, name: string) => string;
  /**
   * Asks the host to fetch the icons of a search again, in the same batches as the search itself
   * (a per-tile retry would be the request burst that got the host rate-limited). Answers how
   * many seconds to wait before another attempt, or null when the icons are ready.
   */
  refresh?: (query: string, signal?: AbortSignal) => Promise<{ retryAfterSeconds: number | null }>;
}

// ── Print (the imprint: V.i.S.d.P. / Impressum) ─────────────────────────────

/** The country form an imprint line is written in. */
export type CanvasImprintLocale = 'de-DE' | 'de-AT';

export interface CanvasImprintParts {
  /** Name (DE) or Medieninhaber (AT). */
  name: string;
  address: string;
}

export interface CanvasImprintLabels {
  name: string;
  namePlaceholder: string;
  hint: string;
}

/**
 * The legal line a printed poster carries, as one text element on the page.
 * The editor's export gate reads it back through these functions, so what
 * counts as filled in is decided by the host.
 */
export interface CanvasImprintService {
  /** Id of the text element that carries the line on a page. */
  elementId: string;
  /** Which country form a page's line is written in. */
  localeOf: (page: { configId: string } | null) => CanvasImprintLocale;
  line: (locale: CanvasImprintLocale, parts: CanvasImprintParts) => string;
  parse: (locale: CanvasImprintLocale, text: string) => CanvasImprintParts;
  /** A field counts once it is non-empty and not a placeholder. */
  isFilled: (value: string) => boolean;
  isComplete: (parts: CanvasImprintParts) => boolean;
  labels: Record<CanvasImprintLocale, CanvasImprintLabels>;
  /** The element at its standard position on a page of print format `formatId`, for re-adding a deleted line. */
  composeElement: (formatId: string, isAt: boolean, text: string) => AdditionalText;
}

/**
 * What the editor needs for print beyond the PDF export itself: the
 * imprint gate.
 *
 * Without it the editor treats every format as one without an imprint —
 * no warning or form in the download view, no imprint carried over when a
 * template replaces the design. The PDF export is unaffected.
 *
 * A host adds its own print members (a print template composer, say) by
 * augmenting this interface.
 */
export interface CanvasPrintService {
  imprint: CanvasImprintService;
  /** Shown in the download view next to the print PDF; omitted, there is no notice. */
  untestedNotice?: string;
}

/**
 * The font files behind the page's text, for the vector export (SVG outlines, PDF embedding).
 *
 * Without it the export reads the brand pack's font faces and the page's `@font-face` rules; a
 * host that serves fonts some other way (a font server with signed URLs, bundled files) hands
 * them over here, and they win over both.
 */
export interface CanvasExportFontService {
  /** The font file for one face, or null when the host has none. TTF, OTF, WOFF or WOFF2. */
  load: (face: {
    family: string;
    weight: number;
    style: 'normal' | 'italic';
  }) => Promise<Uint8Array | null>;
}

/** @deprecated Use `CanvasImprintLocale`. Removed in the next alpha. */
export type CanvasImpressumLocale = CanvasImprintLocale;
/** @deprecated Use `CanvasImprintLabels`. Removed in the next alpha. */
export type CanvasImpressumLabels = CanvasImprintLabels;
/** @deprecated Use `CanvasImprintService`. Removed in the next alpha. */
export type CanvasImpressumService = CanvasImprintService;
/** @deprecated Use `CanvasImprintParts`; its `anschrift` is now `address`. Removed in the next alpha. */
export type CanvasImpressumParts = CanvasImprintParts;

/**
 * Lets surfaces that hide the host's floating feedback launcher (the mobile
 * editor) offer „Feedback geben" in their own menu.
 */
export interface CanvasFeedbackService {
  /** True while a feedback form is registered; read on every render. */
  canRequest: () => boolean;
  request: () => void;
}

// ── Carousel chrome (page number, swipe arrow) ──────────────────────────────

/**
 * Keeps a deck's chrome true after a structural page op (add, insert,
 * duplicate, remove, move, replace the deck).
 *
 * Without it page ops leave every page's state as it is: a composed page
 * number or swipe arrow stays what it was.
 */
/** One page as the resize service sees it: id, template and canvas state. */
export interface CanvasResizePage {
  id: string;
  configId: string;
  state: Record<string, unknown>;
}

/**
 * Größe ändern (Resize). The editor lays a design out for another canvas size by itself
 * (`resizePageState`) and sets the document's format; what stays with the host is storage and
 * policy. Without this service the editor offers no Resize button.
 */
export interface CanvasResizeService {
  /**
   * „Kopieren & Größe ändern“: the host stores a copy of the design as `formatId`, with `pages` as
   * given (already laid out for it), and decides about title and navigation. `true` once the copy
   * exists; the open design is not changed.
   */
  copy(formatId: string, pages: readonly CanvasResizePage[]): Promise<boolean>;
  /**
   * After „Die Größe dieses Designs anpassen“: the host stores the document's new format (the page
   * states reach it through the document as usual). A rejection shows a notice; the resize stays.
   */
  persistFormat?(formatId: string): Promise<void>;
  /**
   * Better pages than the generic scaling for pages the host composes itself (a generated deck): the
   * given pages laid out for `formatId`, same ids, or `null` to keep the generic result. Used for
   * the copy and for the resize in place.
   */
  recompose?(
    pages: readonly CanvasResizePage[],
    formatId: string
  ): Promise<readonly CanvasResizePage[] | null>;
  /**
   * The host's rule for which targets a design may take (e.g. digital to print). `false`, or a
   * `reason` shown beside the greyed-out format, blocks it; without the hook every format of the
   * document's category is offered.
   */
  canResizeTo?(fromFormatId: string, toFormatId: string): boolean | { reason: string };
}

export interface CanvasCarouselService {
  /** Rewrites the chrome of the pages document; called inside the page op's transaction. */
  refreshChrome: (doc: Doc) => void;
  /**
   * The note under the PowerPoint download, per deck locale (which house
   * fonts the deck carries). Without it the download view shows no note.
   */
  pptxFontHint?: Readonly<Record<'de-DE' | 'de-AT', string>>;
}

// ── Recent colours ──────────────────────────────────────────────────────────

const MAX_RECENT_COLORS = 8;

export interface CanvasRecentColorsState {
  /** Newest first, `#RRGGBB`, no duplicates, at most 8. */
  colors: readonly string[];
  push: (color: string) => void;
}

export interface CanvasRecentColorsService {
  useRecentColors: () => CanvasRecentColorsState;
}

/**
 * `color` at the front of `list`: normalised, without a duplicate (case
 * ignored), cut to `max`. A value that is no colour leaves the list as it is.
 * Hosts that keep the list themselves use it too.
 */
export function pushRecentColor(
  list: readonly string[],
  color: string,
  max = MAX_RECENT_COLORS
): string[] {
  const hex = normalizeHex(color);
  if (!hex) return [...list];
  return [hex, ...list.filter((c) => !sameColor(c, hex))].slice(0, max);
}

let fallbackColors: readonly string[] = [];
const fallbackListeners = new Set<() => void>();

function pushFallbackColor(color: string): void {
  fallbackColors = pushRecentColor(fallbackColors, color);
  fallbackState = { colors: fallbackColors, push: pushFallbackColor };
  fallbackListeners.forEach((listener) => listener());
}

let fallbackState: CanvasRecentColorsState = { colors: fallbackColors, push: pushFallbackColor };

function subscribeFallback(listener: () => void): () => void {
  fallbackListeners.add(listener);
  return () => fallbackListeners.delete(listener);
}

const getFallbackState = () => fallbackState;

/** The session-only list used when the host brings no service. */
function useFallbackRecentColors(): CanvasRecentColorsState {
  return useSyncExternalStore(subscribeFallback, getFallbackState, getFallbackState);
}

/** The host's recent colours, or a list that lives until the page is closed. */
export function useRecentColors(): CanvasRecentColorsState {
  // The service is fixed for the lifetime of the provider, so the hook order is stable.
  const useImpl =
    useCanvasEditorServices().recentColors?.useRecentColors ?? useFallbackRecentColors;
  return useImpl();
}
