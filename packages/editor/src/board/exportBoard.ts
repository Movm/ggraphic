// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Board export: the content of a board as one PNG or one PDF page, whatever the person's camera
 * shows. The area is `contentBounds` of the document (not the viewport and not what was drawn),
 * grown by `padding`. Everything that reads the stage does so under the temporary export camera:
 * the camera group (`BOARD_CAMERA_NAME`) is moved to the camera `fitBounds` gives for that area,
 * the selection chrome and the dot grid are hidden (`withSelectionChromeHidden`), and the camera
 * is put back right after, also when the draw throws. The picture is transparent where nothing is
 * drawn.
 *
 * The PDF is vector and tagged (`exportPagesPdf`, mode `digital`: 1 pt to the world unit) when the
 * board's text family has a file that may be embedded (`BoardPdfOptions.fontFamily` and
 * `fontDeps`); otherwise it is the picture of the board on one page, as before. The picture is
 * also what the vector export falls back to. The raster islands of the vector PDF are drawn
 * later and asynchronously (`resolveScene`), so each of them sets the export camera again around
 * its own synchronous draw: the person may have moved the camera in between.
 *
 * The caller has to make sure everything is drawn: `BoardSurface` suspends its viewport culling
 * for the length of an export (`BoardChromeApi.exportPng` / `exportPdf`). An empty board has no
 * content bounds: both functions resolve `null` and capture nothing.
 */

import Konva from 'konva';

import { contentBounds, type DrawnBoxes } from './contentBounds.js';
import { fitBounds } from './camera.js';
import { fitPixelRatio } from '../export/scene/rasterLimit.js';
import {
  rasterizeStageElement,
  rasterizeStageNode,
  withSelectionChromeHidden,
} from '../utils/captureStage.js';
import { BOARD_DEFAULT_FONT_FAMILY } from './boardFont.js';

import type { FontSourceDeps } from '../export/fonts/fontFiles.js';

export { contentBounds };

/** The Konva node name of the group the camera is applied to. */
export const BOARD_CAMERA_NAME = 'board-camera';

export interface BoardExportOptions {
  /** The padding around the content, in px of the picture at pixel ratio 1 (world units). */
  padding: number;
  /** The boxes of elements the document cannot place, as `contentBounds` takes them. */
  drawn?: DrawnBoxes;
}

export interface BoardPngOptions extends BoardExportOptions {
  /** Device pixels per world unit; lowered for a board too large for one bitmap. */
  pixelRatio: number;
}

/** What the PDF needs besides the area: all optional, without them the PDF is the picture. */
export interface BoardPdfOptions extends BoardExportOptions {
  /** The language of the board's text (BCP 47, e.g. `de-DE`), written as the PDF's `/Lang`. */
  lang?: string;
  /** The title a PDF reader shows instead of the file name, e.g. the board's name. */
  title?: string;
  /**
   * The family the board's texts are drawn in (`BoardSurfaceProps.fontFamily`). The PDF is vector
   * only when `fontDeps` finds a file for it that may be embedded. Default `sans-serif`: none.
   */
  fontFamily?: string;
  /** Where the font files come from (the host's `exportFonts`, brand faces, `@font-face`). */
  fontDeps?: FontSourceDeps;
  /** The element labels of the structure tree, per element id (`boardElementLabel`). */
  labels?: ReadonlyMap<string, string>;
  /** The alt texts of pictures, per element id (`pictureAlt`); a picture without one is decoration. */
  alts?: ReadonlyMap<string, string>;
}

/** The area an export covers and the camera that shows exactly it. */
interface ExportArea {
  camera: Konva.Node;
  /** The size of the area in world units. */
  width: number;
  height: number;
  temporary: ReturnType<typeof fitBounds>;
}

function exportArea(
  stage: Konva.Stage,
  state: object,
  opts: BoardExportOptions
): ExportArea | null {
  const bounds = contentBounds(state, opts.drawn);
  if (!bounds) return null;
  const camera = stage.findOne(`.${BOARD_CAMERA_NAME}`);
  if (!camera) throw new Error('exportBoard: the board stage has no camera group');
  const width = bounds.width + 2 * opts.padding;
  const height = bounds.height + 2 * opts.padding;
  // A viewport of exactly the padded area: the camera is then at zoom 1 with the area at the origin.
  return { camera, width, height, temporary: fitBounds(bounds, { width, height }, opts.padding) };
}

/** Runs `draw` with the stage under the export camera, then puts the person's camera back. */
function withExportCamera<T>(stage: Konva.Stage, area: ExportArea, draw: () => T): T {
  const { camera, temporary } = area;
  const saved = {
    x: camera.getAttr('x'),
    y: camera.getAttr('y'),
    scaleX: camera.getAttr('scaleX'),
    scaleY: camera.getAttr('scaleY'),
  };
  camera.setAttrs({
    x: -temporary.x * temporary.zoom,
    y: -temporary.y * temporary.zoom,
    scaleX: temporary.zoom,
    scaleY: temporary.zoom,
  });
  try {
    return draw();
  } finally {
    camera.setAttrs(saved);
    stage.batchDraw();
  }
}

interface Capture {
  canvas: HTMLCanvasElement;
  /** The size of the picture in world units. */
  width: number;
  height: number;
}

function capture(
  stage: Konva.Stage,
  state: object,
  opts: BoardExportOptions,
  pixelRatio: number
): Capture | null {
  const area = exportArea(stage, state, opts);
  if (!area) return null;
  const { width, height, temporary } = area;
  return withExportCamera(stage, area, () => {
    const ratio = fitPixelRatio(width * temporary.zoom, height * temporary.zoom, pixelRatio);
    const canvas = withSelectionChromeHidden(stage, () =>
      stage.toCanvas({
        x: 0,
        y: 0,
        width: width * temporary.zoom,
        height: height * temporary.zoom,
        pixelRatio: ratio.pixelRatio,
      })
    );
    return { canvas, width, height };
  });
}

function toPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('exportBoard: the PNG encode failed'))),
      'image/png'
    );
  });
}

/** The board's content as a PNG; `null` for an empty board. Rejects if the stage cannot be read. */
export async function exportBoardPng(
  stage: Konva.Stage,
  state: object,
  opts: BoardPngOptions
): Promise<Blob | null> {
  const shot = capture(stage, state, opts, opts.pixelRatio);
  return shot ? toPngBlob(shot.canvas) : null;
}

/** The picture PDF: one page as large in pt as the padded area, the picture inside at 2×. */
async function rasterPdf(shot: Capture): Promise<Uint8Array> {
  const png = new Uint8Array(await (await toPngBlob(shot.canvas)).arrayBuffer());
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const image = await doc.embedPng(png);
  const page = doc.addPage([shot.width, shot.height]);
  page.drawImage(image, { x: 0, y: 0, width: shot.width, height: shot.height });
  return doc.save();
}

/**
 * Whether the board's text family has a file a PDF may embed. The generic default has none and
 * is not looked up.
 */
async function embeddableFamily(family: string, deps: FontSourceDeps): Promise<boolean> {
  if (family === BOARD_DEFAULT_FONT_FAMILY) return false;
  const { resolveFontFiles } = await import('../export/fonts/fontFiles.js');
  const set = await resolveFontFiles({ family, weight: 400, style: 'normal', size: 16 }, deps);
  return set.files.some((file) => file.embeddable === 'yes');
}

/**
 * The board's content as a PDF of one page, as large in pt as the padded area is in world units;
 * `null` for an empty board. Vector and tagged (`/Lang`, `/Title`, a structure tree, the texts
 * as text) when the text family can be embedded; otherwise, and whenever the vector PDF cannot be
 * made, the picture of the board (rendered at twice the size).
 */
export async function exportBoardPdf(
  stage: Konva.Stage,
  state: object,
  opts: BoardPdfOptions
): Promise<Blob | null> {
  const area = exportArea(stage, state, opts);
  if (!area) return null;
  const toBlob = (bytes: Uint8Array) => new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const fallback = async () => {
    const shot = capture(stage, state, opts, 2);
    if (!shot) throw new Error('exportBoard: the board has no content');
    return rasterPdf(shot);
  };

  const fontDeps: FontSourceDeps = { ...opts.fontDeps, cache: opts.fontDeps?.cache ?? new Map() };
  const family = opts.fontFamily ?? BOARD_DEFAULT_FONT_FAMILY;
  if (!opts.fontDeps || !(await embeddableFamily(family, fontDeps))) {
    return toBlob(await fallback());
  }

  const [{ exportPagesPdf }, { recordPageScene }, browser, { pngFromDataUrl }, { brandDefault }] =
    await Promise.all([
      import('../export/vectorExport.js'),
      import('../export/scene/recordPageScene.js'),
      import('../export/scene/browserDeps.js'),
      import('../export/scene/imageBytes.js'),
      import('@ggraphic/core'),
    ]);
  const { width, height } = area;
  const result = await exportPagesPdf(
    {
      mode: 'digital',
      format: {
        id: 'board',
        // Never shown: the format only sizes the page.
        label: '',
        description: '',
        group: 'board',
        category: 'digital',
        width,
        height,
        dpi: 72,
        iconKey: 'landscape',
        defaultExport: 'pdf',
        exportable: ['pdf'],
        print: null,
      },
      // A board has no brand: the neutral pack, with the board's family as the body font (what
      // an SVG's text without a family of its own is drawn in).
      brand: { ...brandDefault, fonts: { ...brandDefault.fonts, body: family } },
      filenameBase: 'board',
      pageCount: 1,
      ...(opts.lang && { lang: opts.lang }),
      ...(opts.title && { title: opts.title }),
    },
    {
      recordPage: async () =>
        withExportCamera(stage, area, () =>
          recordPageScene(stage, {
            page: 1,
            size: { width, height },
            ...(opts.labels && { labels: opts.labels }),
            ...(opts.alts && { alts: opts.alts }),
          })
        ),
      resolveDeps: () => ({
        page: 1,
        fetchBytes: browser.fetchImageBytes,
        reencode: browser.reencodeImage,
        rasterizeElement: async (elementId, pixelRatio) => {
          const drawn = withExportCamera(stage, area, () =>
            rasterizeStageElement(stage, elementId, pixelRatio)
          );
          const png = drawn ? pngFromDataUrl(drawn.dataUrl) : null;
          return drawn && png ? { png, box: drawn.box } : null;
        },
        rasterizeNode: async (nodeRef, pixelRatio) => {
          if (!(nodeRef instanceof Konva.Node)) return null;
          const drawn = withExportCamera(stage, area, () =>
            rasterizeStageNode(stage, nodeRef, pixelRatio)
          );
          return drawn ? pngFromDataUrl(drawn.dataUrl) : null;
        },
        rasterizeOps: browser.rasterizeOps,
        rasterPixelRatio: 2,
      }),
      fontDeps,
      rasterFallback: fallback,
    }
  );
  return result.blob;
}
