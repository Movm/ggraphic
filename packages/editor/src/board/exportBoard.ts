// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Board export: the content of a board as one PNG or one PDF page, whatever the person's camera
 * shows. The area is `contentBounds` of the document (not the viewport and not what was drawn),
 * grown by `padding`. The capture moves the camera group (`BOARD_CAMERA_NAME`) to the temporary
 * camera `fitBounds` gives for that area, hides the selection chrome and the dot grid
 * (`withSelectionChromeHidden`), renders the stage region, and puts the camera back, also when the
 * render throws. The picture is transparent where nothing is drawn.
 *
 * The caller has to make sure everything is drawn: `BoardSurface` suspends its viewport culling
 * for the length of an export (`BoardChromeApi.exportPng` / `exportPdf`). An empty board has no
 * content bounds: both functions resolve `null` and capture nothing.
 */

import { contentBounds, type DrawnBoxes } from './contentBounds.js';
import { fitBounds } from './camera.js';
import { fitPixelRatio } from '../export/scene/rasterLimit.js';
import { withSelectionChromeHidden } from '../utils/captureStage.js';

import type Konva from 'konva';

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
  const bounds = contentBounds(state, opts.drawn);
  if (!bounds) return null;
  const camera = stage.findOne(`.${BOARD_CAMERA_NAME}`);
  if (!camera) throw new Error('exportBoard: the board stage has no camera group');

  const width = bounds.width + 2 * opts.padding;
  const height = bounds.height + 2 * opts.padding;
  // A viewport of exactly the padded area: the camera is then at zoom 1 with the area at the origin.
  const temporary = fitBounds(bounds, { width, height }, opts.padding);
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
  } finally {
    camera.setAttrs(saved);
    stage.batchDraw();
  }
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

/**
 * The board's content as a PDF of one page, as large in pt as the padded area is in world units
 * (the picture inside is rendered at twice that); `null` for an empty board.
 */
export async function exportBoardPdf(
  stage: Konva.Stage,
  state: object,
  opts: BoardExportOptions
): Promise<Blob | null> {
  const shot = capture(stage, state, opts, 2);
  if (!shot) return null;
  const png = new Uint8Array(await (await toPngBlob(shot.canvas)).arrayBuffer());
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const image = await doc.embedPng(png);
  const page = doc.addPage([shot.width, shot.height]);
  page.drawImage(image, { x: 0, y: 0, width: shot.width, height: shot.height });
  return new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' });
}
