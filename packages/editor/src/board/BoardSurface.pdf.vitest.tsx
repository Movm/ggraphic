// SPDX-License-Identifier: AGPL-3.0-only
/**
 * #277: the board's PDF through the vector, tagged writer. A board with two sticky notes and a
 * section, drawn in a family the host has a file for, comes out with a structure tree, `/Lang`,
 * `/Title` and the texts as text; without a file for the family it is the picture of the board, as
 * before.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { GlobalFonts } from '@napi-rs/canvas';
import { act, render, waitFor } from '@testing-library/react';
import Konva from 'konva';
import { PDFDict, PDFName } from 'pdf-lib';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';

import { BoardSurface, WHITEBOARD_CONFIG_ID, type BoardChromeApi } from './BoardSurface.js';
import { registerBoardSectionKind } from './kinds/boardSection.js';
import { registerStickyNoteKind } from './kinds/stickyNote.js';
import { registerWhiteboardConfig } from './whiteboardConfig.js';
import { appendPage } from '../collab/pagesDoc.js';
import { extractText, inspectPdf } from '../export/pdf/__fixtures__/inspectPdf.js';
import { installNapiStageBridge } from '../testing/napiStageBridge.js';

import type * as BrowserDeps from '../export/scene/browserDeps.js';
import type { CanvasExportFontService } from '../hostServices.js';

// The islands (a note's shadow) are replayed on napi, as in the writer tests.
vi.mock('../export/scene/browserDeps.js', async (importOriginal) => {
  const actual = await importOriginal<typeof BrowserDeps>();
  const { napiRasterize } = await import('../export/pdf/__fixtures__/napiRasterize.js');
  return { ...actual, rasterizeOps: napiRasterize().rasterize };
});

Object.defineProperty(document, 'fonts', {
  configurable: true,
  value: { check: () => true, load: async () => [], ready: Promise.resolve(), add() {} },
});

const fontsourceDir = path.dirname(
  createRequire(import.meta.url).resolve('@fontsource/instrument-sans/package.json')
);
const fontBytes = new Uint8Array(
  readFileSync(path.join(fontsourceDir, 'files', 'instrument-sans-latin-400-normal.woff2'))
);
const FAMILY = 'Instrument Sans';
const exportFonts: CanvasExportFontService = {
  load: async (face) => (face.family === FAMILY ? fontBytes : null),
};

let restoreBridge: () => void;
beforeAll(() => {
  restoreBridge = installNapiStageBridge();
  // The stage measures the text in the face the PDF embeds, as a browser that loaded it does.
  GlobalFonts.register(Buffer.from(fontBytes), FAMILY);
  registerStickyNoteKind();
  registerBoardSectionKind();
  registerWhiteboardConfig();
}, 120_000);
afterAll(() => restoreBridge());
afterEach(() => {
  Konva.stages.slice().forEach((stage) => stage.destroy());
});

const state = {
  boardSections: [
    {
      id: 's1',
      x: 400,
      y: 300,
      width: 800,
      height: 500,
      title: 'Ideen sammeln',
      color: 'blue',
    },
  ],
  stickyNotes: [
    { id: 'n1', x: 200, y: 300, width: 200, height: 200, text: 'Radwege', color: 'yellow' },
    { id: 'n2', x: 550, y: 300, width: 200, height: 200, text: 'Solardach', color: 'green' },
  ],
};

async function mountBoard(props: { fontFamily?: string; exportFonts?: CanvasExportFontService }) {
  const ydoc = new Y.Doc();
  appendPage(ydoc, { id: 'p-pdf', configId: WHITEBOARD_CONFIG_ID, state });
  const api: { current: BoardChromeApi | null } = { current: null };
  render(
    <BoardSurface
      ydoc={ydoc}
      provider={null}
      readOnly={false}
      isSynced
      label="Whiteboard"
      renderChrome={(a: BoardChromeApi) => {
        api.current = a;
        return null;
      }}
      {...props}
    />
  );
  await waitFor(() => expect(api.current?.canExport).toBe(true), { timeout: 10_000 });
  return api;
}

async function exportPdf(api: { current: BoardChromeApi | null }) {
  const blob = await act(async () =>
    api.current!.exportPdf({ padding: 10, lang: 'de-DE', title: 'Klausur 2027' })
  );
  if (!blob) throw new Error('no pdf');
  return new Uint8Array(await blob.arrayBuffer());
}

describe('BoardChromeApi.exportPdf', () => {
  it('writes a tagged vector PDF with the texts as text when the font can be embedded', async () => {
    const warn = vi.spyOn(console, 'warn');
    try {
      const api = await mountBoard({ fontFamily: FAMILY, exportFonts });
      const bytes = await exportPdf(api);
      // `exportPagesPdf` says when it writes the raster PDF instead.
      expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('[exportPagesPdf]'));

      const pdf = await inspectPdf(bytes);
      const { catalog } = pdf.doc;
      expect(catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict)).toBeInstanceOf(PDFDict);
      expect(catalog.get(PDFName.of('Lang'))?.toString()).toBe('(de-DE)');
      expect(pdf.doc.getTitle()).toBe('Klausur 2027');
      const text = (await extractText(bytes)).join(' ');
      expect(text).toContain('Radwege');
      expect(text).toContain('Solardach');
      expect(text).toContain('Ideen sammeln');
      // The page is the padded content area, 1 pt to the world unit.
      const [page] = pdf.doc.getPages();
      expect(page!.getWidth()).toBeCloseTo(820, 0);
      expect(page!.getHeight()).toBeCloseTo(520, 0);
    } finally {
      warn.mockRestore();
    }
  });

  it('leaves the camera where the person had it', async () => {
    const api = await mountBoard({ fontFamily: FAMILY, exportFonts });
    const camera = Konva.stages[0]!.findOne('.board-camera')!;
    const before = { x: camera.x(), y: camera.y(), scale: camera.scaleX() };
    await exportPdf(api);
    expect({ x: camera.x(), y: camera.y(), scale: camera.scaleX() }).toEqual(before);
  });

  it('writes the picture of the board when the font has no file', async () => {
    const api = await mountBoard({});
    const pdf = await inspectPdf(await exportPdf(api));
    expect(pdf.doc.catalog.get(PDFName.of('StructTreeRoot'))).toBeUndefined();
    expect(pdf.pictures()).toHaveLength(1);
    expect(await extractText(await exportPdf(api))).toEqual([]);
  });

  it('writes the picture when the named family cannot be found', async () => {
    const api = await mountBoard({ fontFamily: 'Nowhere Sans', exportFonts });
    const pdf = await inspectPdf(await exportPdf(api));
    expect(pdf.doc.catalog.get(PDFName.of('StructTreeRoot'))).toBeUndefined();
    expect(pdf.pictures()).toHaveLength(1);
  });
});
