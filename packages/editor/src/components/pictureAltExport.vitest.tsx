// SPDX-License-Identifier: AGPL-3.0-only
/**
 * #258, end to end: a picture's alt text written through the editor's own door (the handler the
 * field „Bildbeschreibung“ calls) comes out of the vector PDF as a `/Figure` with that `/Alt`.
 * A template picture (`altKey`) and an own image (`UserImageInstance.alt`); the picture nobody
 * described stays an artifact.
 */
import { createCanvas } from '@napi-rs/canvas';
import { act, render } from '@testing-library/react';
import { PDFArray, PDFDict, PDFHexString, PDFName, PDFString } from 'pdf-lib';
import { createRef } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericCanvas, type GenericCanvasRef } from './GenericCanvas.js';
import { loadCanvasConfig } from '../configs/configLoader.js';
import { inspectPdf } from '../export/pdf/__fixtures__/inspectPdf.js';
import { napiRasterize } from '../export/pdf/__fixtures__/napiRasterize.js';
import { writePdf } from '../export/pdf/writePdf.js';
import { resolveScene } from '../export/scene/resolveScene.js';
import { floatingModuleFor } from '../hooks/useFloatingModuleState.js';
import { AutoSaveStoreProvider } from '../stores/AutoSaveStoreProvider.js';
import { installNapiStageBridge } from '../testing/napiStageBridge.js';

import '../testing/fixtureTemplates.js';

vi.mock('use-image', async () => {
  const { Image, createCanvas } = await import('@napi-rs/canvas');
  const bitmap = new Image();
  bitmap.src = createCanvas(4, 4).toBuffer('image/png');
  return { default: (url: string) => (url ? [bitmap, 'loaded'] : [undefined, 'loading']) };
});

Object.defineProperty(document, 'fonts', {
  configurable: true,
  value: { check: () => true, load: async () => [], ready: Promise.resolve(), add() {} },
});

let config: Awaited<ReturnType<typeof loadCanvasConfig>>;
let restoreBridge: () => void;
let png: Uint8Array;

beforeAll(async () => {
  restoreBridge = installNapiStageBridge();
  config = await loadCanvasConfig('fixture-poster');
  const canvas = createCanvas(4, 4);
  canvas.getContext('2d').fillRect(0, 0, 4, 4);
  png = new Uint8Array(await canvas.encode('png'));
}, 120_000);
afterAll(() => restoreBridge());

// Own images load through `window.Image`; a drawn napi canvas stands in for the photo.
beforeEach(() => {
  vi.spyOn(window, 'Image').mockImplementation(function () {
    const image = Object.assign(createCanvas(4, 4), {
      naturalWidth: 4,
      naturalHeight: 4,
      onload: null as (() => void) | null,
    });
    Object.defineProperty(image, 'src', { set: () => queueMicrotask(() => image.onload?.()) });
    return image as unknown as HTMLImageElement;
  });
});
afterEach(() => vi.mocked(window.Image).mockRestore());

const OWN = {
  id: 'u1',
  src: 'https://example.org/feld.jpg',
  x: 100,
  y: 100,
  width: 300,
  height: 200,
  fileName: 'feld.jpg',
  rotation: 0,
  scale: 1,
  opacity: 1,
};

async function mount() {
  const ref = createRef<GenericCanvasRef>();
  let live: Record<string, unknown> = {};
  render(
    <AutoSaveStoreProvider>
      <GenericCanvas
        config={config as never}
        initialProps={{
          currentImageSrc: 'https://example.org/wald.jpg',
          userImageInstances: [OWN],
        }}
        onExport={() => {}}
        onCancel={() => {}}
        callbacks={{}}
        forwardedRef={ref}
        onLiveState={(state) => {
          live = state;
        }}
      />
    </AutoSaveStoreProvider>
  );
  await act(async () => {});
  return { canvas: ref.current!, live: () => live };
}

describe('a described picture in the PDF export', () => {
  it('writes the alt text typed for a template picture and an own image as /Figure /Alt', async () => {
    const { canvas, live } = await mount();

    // The template picture offers the field because it names an altKey.
    expect(floatingModuleFor('background-image', config, live(), {})?.data).toMatchObject({
      altEditable: true,
      alt: '',
    });
    await act(async () => {
      canvas.handleImageAltChange!('background-image', 'Ein Wald im Nebel');
      canvas.handleImageAltChange!(OWN.id, 'Ein Feld (Sommer)');
    });
    expect(floatingModuleFor('background-image', config, live(), {})?.data.alt).toBe(
      'Ein Wald im Nebel'
    );

    const recorded = await canvas.recordScene({ page: 1 });
    if (!recorded) throw new Error('no scene');
    const raster = napiRasterize();
    const scene = await resolveScene(recorded, {
      page: 1,
      fetchBytes: async () => ({ bytes: png, mime: 'image/png' }),
      reencode: async () => null,
      rasterizeElement: async () => ({ png, box: { x: 0, y: 0, width: 4, height: 4 } }),
      rasterizeNode: async () => png,
      rasterizeOps: raster.rasterize,
      rasterPixelRatio: 2,
    });
    const { bytes } = await writePdf([scene], {
      mode: 'digital',
      fonts: new Map(),
      rasterize: raster.rasterize,
      rasterPixelRatio: 2,
    });

    const pdf = await inspectPdf(bytes);
    const root = pdf.doc.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict);
    const section = root
      .lookup(PDFName.of('K'), PDFDict)
      .lookup(PDFName.of('K'), PDFArray)
      .lookup(0, PDFDict);
    const kids = section.lookup(PDFName.of('K'), PDFArray);
    const figures = Array.from({ length: kids.size() }, (_, at) => kids.lookup(at, PDFDict))
      .filter((kid) => pdf.name(kid, 'S') === 'Figure')
      .map((figure) => {
        const alt = figure.get(PDFName.of('Alt'));
        return alt instanceof PDFHexString || alt instanceof PDFString ? alt.decodeText() : null;
      });
    expect(figures).toEqual(['Ein Wald im Nebel', 'Ein Feld (Sommer)']);
    // The ornament nobody described stays decoration.
    expect(pdf.content(0)).toMatch(/\/Artifact BMC/);
  });
});
