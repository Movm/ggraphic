// SPDX-License-Identifier: AGPL-3.0-only
import { createCanvas } from '@napi-rs/canvas';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it, vi } from 'vitest';

import { BOARD_CAMERA_NAME, exportBoardPdf, exportBoardPng } from './exportBoard.js';

import type Konva from 'konva';

const shape = (id: string, x: number, y: number) => ({
  id,
  type: 'rect',
  x,
  y,
  width: 100,
  height: 50,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
});

interface FakeNode {
  attrs: Record<string, number>;
  hidden: boolean;
  visible(): boolean;
  hide(): void;
  show(): void;
  setAttrs(a: Record<string, number>): void;
  getAttr(k: string): number;
}

function node(attrs: Record<string, number> = {}): FakeNode {
  return {
    attrs: { ...attrs },
    hidden: false,
    visible() {
      return !this.hidden;
    },
    hide() {
      this.hidden = true;
    },
    show() {
      this.hidden = false;
    },
    setAttrs(a) {
      Object.assign(this.attrs, a);
    },
    getAttr(k) {
      return this.attrs[k]!;
    },
  };
}

/** A stage that records the camera and the chrome state at the moment of the capture. */
function fakeStage() {
  const camera = node({ x: -7, y: -9, scaleX: 3, scaleY: 3 });
  const transformer = node();
  const seen: { camera: Record<string, number>; chromeHidden: boolean; config: unknown }[] = [];
  const stage = {
    findOne: (selector: string) => (selector === `.${BOARD_CAMERA_NAME}` ? camera : undefined),
    find: (selector: string) => (selector === 'Transformer' ? [transformer] : []),
    draw: vi.fn(),
    batchDraw: vi.fn(),
    toCanvas(config: { width: number; height: number; pixelRatio: number }) {
      seen.push({ camera: { ...camera.attrs }, chromeHidden: transformer.hidden, config });
      const canvas = createCanvas(
        Math.ceil(config.width * config.pixelRatio),
        Math.ceil(config.height * config.pixelRatio)
      );
      // jsdom-free: the napi canvas has toBuffer, the export reads toBlob.
      return Object.assign(canvas, {
        toBlob: (cb: (b: Blob | null) => void) =>
          cb(new Blob([new Uint8Array(canvas.toBuffer('image/png'))], { type: 'image/png' })),
      });
    },
  };
  return { stage: stage as unknown as Konva.Stage, camera, transformer, seen };
}

const state = { shapeInstances: [shape('a', 0, 0), shape('b', 1000, 500)] };
// Content bounds: x -50..1050, y -25..525 (shapes are centred) = 1100 x 550.

describe('exportBoardPng', () => {
  it('captures the content bounds with padding, at zoom 1, whatever the camera was', async () => {
    const { stage, seen } = fakeStage();
    const blob = await exportBoardPng(stage, state, { pixelRatio: 2, padding: 20 });
    expect(blob?.type).toBe('image/png');
    expect(seen).toHaveLength(1);
    expect(seen[0]!.config).toMatchObject({ x: 0, y: 0, width: 1140, height: 590, pixelRatio: 2 });
    // The temporary camera puts the padded content box at the stage origin.
    expect(seen[0]!.camera).toEqual({ x: 70, y: 45, scaleX: 1, scaleY: 1 });
  });

  it('hides the selection chrome during the capture and restores camera and chrome after', async () => {
    const { stage, camera, transformer, seen } = fakeStage();
    await exportBoardPng(stage, state, { pixelRatio: 1, padding: 0 });
    expect(seen[0]!.chromeHidden).toBe(true);
    expect(transformer.hidden).toBe(false);
    expect(camera.attrs).toEqual({ x: -7, y: -9, scaleX: 3, scaleY: 3 });
  });

  it('restores the camera when the capture throws', async () => {
    const { stage, camera } = fakeStage();
    (stage as unknown as { toCanvas: () => never }).toCanvas = () => {
      throw new Error('tainted');
    };
    await expect(exportBoardPng(stage, state, { pixelRatio: 1, padding: 0 })).rejects.toThrow(
      'tainted'
    );
    expect(camera.attrs).toEqual({ x: -7, y: -9, scaleX: 3, scaleY: 3 });
  });

  it('lowers the pixel ratio for a board too large for one bitmap', async () => {
    const { stage, seen } = fakeStage();
    const huge = { shapeInstances: [shape('a', 0, 0), shape('b', 20000, 10000)] };
    await exportBoardPng(stage, huge, { pixelRatio: 4, padding: 0 });
    expect(seen[0]!.config).toMatchObject({ pixelRatio: expect.any(Number) });
    expect((seen[0]!.config as { pixelRatio: number }).pixelRatio).toBeLessThan(4);
  });

  it('resolves null for an empty board and captures nothing', async () => {
    const { stage, seen } = fakeStage();
    expect(await exportBoardPng(stage, {}, { pixelRatio: 2, padding: 20 })).toBeNull();
    expect(seen).toHaveLength(0);
  });
});

describe('exportBoardPdf', () => {
  it('is one page the size of the padded content in pt', async () => {
    const { stage } = fakeStage();
    const blob = await exportBoardPdf(stage, state, { padding: 20 });
    expect(blob?.type).toBe('application/pdf');
    const doc = await PDFDocument.load(new Uint8Array(await blob!.arrayBuffer()));
    expect(doc.getPageCount()).toBe(1);
    const page = doc.getPage(0).getSize();
    expect(page.width).toBeCloseTo(1140, 3);
    expect(page.height).toBeCloseTo(590, 3);
  });

  it('resolves null for an empty board', async () => {
    const { stage } = fakeStage();
    expect(await exportBoardPdf(stage, {}, { padding: 20 })).toBeNull();
  });
});
