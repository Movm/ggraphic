// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
  base,
  bitmap,
  fill,
  item,
  rect,
  solid,
  svgImage,
  textOp,
} from '../scene/__fixtures__/exportSceneFixture.js';
import { emptyReport, type RecordedScene, type SceneItem, type SceneOp } from '../scene/types.js';
import { isWellFormedSvg } from './svgPicture.js';
import { createPptxSceneReader, createVectorizer } from './vectorizeElement.js';
import { writeSvg } from '../svg/writeSvg.js';

import type { PptxRasterRequest } from './types.js';
import type * as WriteSvgModule from '../svg/writeSvg.js';
import type { ResolveDeps } from '../scene/resolveScene.js';
import type { VectorExportDeps } from '../vectorExport.js';

// The real writer, except where a test makes it write something that is not an SVG.
vi.mock('../svg/writeSvg.js', async (importOriginal) => {
  const actual = await importOriginal<typeof WriteSvgModule>();
  return { ...actual, writeSvg: vi.fn(actual.writeSvg) };
});

const fontsourceDir = path.dirname(
  createRequire(import.meta.url).resolve('@fontsource/instrument-sans/package.json')
);
const latinBytes = new Uint8Array(
  readFileSync(path.join(fontsourceDir, 'files', 'instrument-sans-latin-400-normal.woff2'))
);

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const red = solid('#ff0000');

const request = (elementId: string): PptxRasterRequest => ({
  kind: 'raster',
  elementId,
  box: { x: 0, y: 0, width: 10, height: 10 },
  rotation: 30,
  reason: 'shape-path',
  boxExact: true,
});

const sceneOfItems = (...items: SceneItem[]): RecordedScene => ({
  width: 1000,
  height: 500,
  items,
  report: emptyReport(),
});

function setup(
  slides: (RecordedScene | null)[],
  over: Partial<VectorExportDeps> = {},
  canPreview: (svg: string) => Promise<boolean> = async () => true
) {
  const recordPage = vi.fn(
    async (index: number, _options: { transparent: boolean }) => slides[index] ?? null
  );
  const fetchBytes = vi.fn(async (_url: string) => latinBytes);
  const resolveDeps = (page: number): ResolveDeps => ({
    page,
    fetchBytes: async () => null,
    reencode: async () => null,
    rasterizeElement: async () => null,
    rasterizeNode: async () => null,
    rasterizeOps: async () => null,
    rasterPixelRatio: 2,
  });
  const deps: VectorExportDeps = {
    recordPage,
    resolveDeps,
    fontDeps: { brandFaces: [{ family: 'Instrument Sans', src: 'latin.woff2' }], fetchBytes },
    ...over,
  };
  const reader = createPptxSceneReader(deps, { canPreview });
  return {
    vectorize: createVectorizer(deps, { canPreview }),
    describe: reader.describe,
    reader,
    recordPage,
    fetchBytes,
  };
}

const raster: SceneOp = {
  ...base(),
  kind: 'raster',
  png: PNG,
  source: null,
  x: 0,
  y: 0,
  width: 5,
  height: 5,
  reason: 'filter',
};

const shadow = { hex: '#000000', alpha: 0.5, blur: 8, offsetX: 4, offsetY: 4 };

describe('createVectorizer', () => {
  it('answers with the element alone, cropped to its bounds, and the box it covers', async () => {
    const { vectorize } = setup([
      sceneOfItems(
        item('other', null, fill(rect(0, 0, 900, 400), red)),
        item(
          'icon',
          'Icon',
          fill(rect(0, 0, 40, 30), solid('#00a050'), { matrix: [1, 0, 0, 1, 100, 200] })
        )
      ),
    ]);

    const answer = await vectorize(request('icon'), 0);

    expect(answer?.box).toEqual({ x: 100, y: 200, width: 40, height: 30 });
    expect(answer?.svg).toContain('viewBox="0 0 40 30"');
    expect(answer?.svg).toContain('data-element-id="icon"');
    expect(answer?.svg).toContain('#00a050');
    expect(answer?.svg).not.toContain('other');
    // The path starts at the crop's origin, not at its place on the page.
    expect(answer?.svg).toContain('M0 0L40 0L40 30L0 30Z');
    expect(answer?.svg).not.toContain('transform=');
  });

  it('draws the same element the same way wherever it sits', async () => {
    const at = (id: string, x: number, y: number) =>
      item(id, null, fill(rect(0, 0, 30, 30), red, { matrix: [1, 0, 0, 1, x, y] }));
    const { vectorize } = setup([sceneOfItems(at('one', 15, 15), at('two', 405, 305))]);

    const one = await vectorize(request('one'), 0);
    const two = await vectorize(request('two'), 0);

    expect(one?.box).toEqual({ x: 15, y: 15, width: 30, height: 30 });
    expect(two?.box).toEqual({ x: 405, y: 305, width: 30, height: 30 });
    const bare = (svg: string | undefined, id: string) =>
      svg?.replaceAll(`el-${id}`, 'el').replaceAll(`data-element-id="${id}"`, '');
    expect(bare(two?.svg, 'two')).toBe(bare(one?.svg, 'one'));
  });

  it('keeps a rotated element where the recording put it: the box is the rotated ink', async () => {
    const turned = fill(rect(0, 0, 100, 10), red, {
      matrix: [0, 1, -1, 0, 200, 100], // a quarter turn about (200, 100)
    });
    const { vectorize } = setup([sceneOfItems(item('bar', null, turned))]);

    const answer = await vectorize(request('bar'), 0);

    expect(answer?.box).toEqual({ x: 190, y: 100, width: 10, height: 100 });
  });

  it('records and resolves a slide once, however many elements ask, and only when asked', async () => {
    const slide = sceneOfItems(
      item('a', null, fill(rect(0, 0, 10, 10), red)),
      item('b', null, fill(rect(20, 0, 10, 10), red))
    );
    const { vectorize, recordPage } = setup([slide, slide]);

    expect(recordPage).not.toHaveBeenCalled();
    await Promise.all([vectorize(request('a'), 1), vectorize(request('b'), 1)]);
    await vectorize(request('a'), 1);

    expect(recordPage).toHaveBeenCalledTimes(1);
    expect(recordPage).toHaveBeenCalledWith(1, { transparent: false });
  });

  it('answers null for an element with a raster op, since that is not all vector', async () => {
    const grouped: SceneOp = { ...base(), kind: 'group', ops: [raster] };
    const { vectorize } = setup([
      sceneOfItems(
        item('photo', null, fill(rect(0, 0, 10, 10), red), raster),
        item('nested', null, grouped)
      ),
    ]);

    expect(await vectorize(request('photo'), 0)).toBeNull();
    expect(await vectorize(request('nested'), 0)).toBeNull();
  });

  it('answers null for an element the recording does not have, or no recording', async () => {
    const { vectorize } = setup([sceneOfItems(item('a', null, fill(rect(0, 0, 9, 9), red))), null]);

    expect(await vectorize(request('missing'), 0)).toBeNull();
    expect(await vectorize(request('a'), 1)).toBeNull();
  });

  it('answers null for an element that draws nothing', async () => {
    const { vectorize } = setup([sceneOfItems(item('empty', null))]);

    expect(await vectorize(request('empty'), 0)).toBeNull();
  });

  it('answers null, and does not throw, when the page cannot be recorded', async () => {
    const { vectorize } = setup([], {
      recordPage: async () => {
        throw new Error('stage gone');
      },
    });

    expect(await vectorize(request('a'), 0)).toBeNull();
  });

  it('draws text as outlines in the face the element uses, so no viewer needs the font', async () => {
    const { vectorize, fetchBytes } = setup([
      sceneOfItems(
        item(
          'label',
          null,
          textOp('Hi', {
            font: { family: 'Instrument Sans', weight: 400, style: 'normal', size: 40 },
          })
        )
      ),
    ]);

    const answer = await vectorize(request('label'), 0);

    expect(answer?.svg).toContain('<path');
    expect(answer?.svg).not.toContain('<text');
    expect(fetchBytes).toHaveBeenCalledTimes(1);
  });

  it('answers null rather than editable text when no font file covers the text', async () => {
    const { vectorize } = setup(
      [
        sceneOfItems(
          item(
            'label',
            null,
            textOp('Hi', {
              font: { family: 'Nobody Has This', weight: 400, style: 'normal', size: 40 },
            })
          )
        ),
      ],
      { fontDeps: {} }
    );

    expect(await vectorize(request('label'), 0)).toBeNull();
  });

  it('answers null for a picture whose own text a viewer would set in a font of its own', async () => {
    const chart = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><text x="1" y="10">Jan</text></svg>`;
    const { vectorize } = setup([sceneOfItems(item('chart', null, svgImage(chart)))]);

    expect(await vectorize(request('chart'), 0)).toBeNull();
  });

  it('keeps pictures: an svg icon is inlined and a bitmap embedded', async () => {
    const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><path d="M0 0h24v24H0z" fill="#00a050"/></svg>`;
    const frame: SceneOp = {
      ...base(),
      kind: 'image',
      image: bitmap(PNG, 8, 8),
      sx: 0,
      sy: 0,
      sw: 8,
      sh: 8,
      dx: 50,
      dy: 60,
      dw: 80,
      dh: 80,
    };
    const { vectorize } = setup([
      sceneOfItems(item('icon', null, svgImage(icon)), item('frame', null, frame)),
    ]);

    const viaSvg = await vectorize(request('icon'), 0);
    const viaBitmap = await vectorize(request('frame'), 0);

    expect(viaSvg?.svg).toContain('<svg x=');
    expect(viaSvg?.box).toEqual({ x: 10, y: 20, width: 48, height: 48 });
    expect(viaBitmap?.svg).toContain('data:image/png;base64,');
    expect(viaBitmap?.box).toEqual({ x: 50, y: 60, width: 80, height: 80 });
  });

  it('sizes the picture at twice the page px, so its png preview is as sharp as the raster was', async () => {
    const { vectorize } = setup([sceneOfItems(item('a', null, fill(rect(5, 5, 40, 30), red)))]);

    const answer = await vectorize(request('a'), 0);

    expect(answer?.svg).toMatch(/^<svg [^>]*viewBox="0 0 40 30" width="80" height="60"[ >]/);
  });

  it('answers null for an element with a shadow, which the PNG has baked in', async () => {
    const square = fill(rect(0, 0, 10, 10), red);
    const grouped: SceneOp = { ...base(), kind: 'group', ops: [{ ...square, shadow }] };
    const { vectorize } = setup([
      sceneOfItems(
        item('own', null, { ...square, shadow }),
        item('nested', null, grouped),
        item('plain', null, square)
      ),
    ]);

    expect(await vectorize(request('own'), 0)).toBeNull();
    expect(await vectorize(request('nested'), 0)).toBeNull();
    expect(await vectorize(request('plain'), 0)).not.toBeNull();
  });

  it('answers null for an element the resolver lost a picture of, not an SVG missing a part', async () => {
    const unreadable = {
      ...base(),
      kind: 'image',
      image: {
        kind: 'element',
        element: { src: 'https://cdn.example/x.png', naturalWidth: 8, naturalHeight: 8 },
        width: 8,
        height: 8,
      },
      sx: 0,
      sy: 0,
      sw: 8,
      sh: 8,
      dx: 0,
      dy: 0,
      dw: 40,
      dh: 40,
    } as unknown as SceneOp;
    const { vectorize } = setup([
      sceneOfItems(
        item('frame', null, fill(rect(0, 0, 50, 50), red), unreadable),
        item('other', null, fill(rect(0, 0, 50, 50), red))
      ),
    ]);

    expect(await vectorize(request('frame'), 0)).toBeNull();
    expect(await vectorize(request('other'), 0)).not.toBeNull();
  });

  it('answers null when what the writer made is not an svg document', async () => {
    const { vectorize } = setup([sceneOfItems(item('bad', null, fill(rect(0, 0, 10, 10), red)))]);
    vi.mocked(writeSvg).mockReturnValueOnce(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10" height="10"><g></svg>'
    );

    expect(await vectorize(request('bad'), 0)).toBeNull();
  });

  it('answers null when the browser cannot make a preview of the svg, and asks it about the sized svg', async () => {
    const canPreview = vi.fn(async (_svg: string) => false);
    const { vectorize } = setup(
      [sceneOfItems(item('a', null, fill(rect(0, 0, 10, 10), red)))],
      {},
      canPreview
    );

    expect(await vectorize(request('a'), 0)).toBeNull();
    expect(canPreview).toHaveBeenCalledTimes(1);
    expect(canPreview.mock.calls[0]![0]).toMatch(/^<svg [^>]*width="20" height="20"[ >]/);
  });

  it('keeps a preview within what a canvas can hold, however large the element', async () => {
    const wide = sceneOfItems(item('wide', null, fill(rect(0, 0, 6000, 100), red)));
    const { vectorize } = setup([wide]);

    const answer = await vectorize(request('wide'), 0);

    // 2x would be 12000 px wide; the side is capped at 8192.
    expect(answer?.svg).toMatch(/viewBox="0 0 6000 100" width="8192" height="136\.533"/);
  });

  it('lets go of earlier slides once a later one is asked for', async () => {
    const slide = sceneOfItems(item('a', null, fill(rect(0, 0, 10, 10), red)));
    const { vectorize, recordPage } = setup([slide, slide]);

    await vectorize(request('a'), 0);
    await vectorize(request('a'), 0);
    await vectorize(request('a'), 1);
    expect(recordPage).toHaveBeenCalledTimes(2);

    // Slide 0 was dropped when slide 1 came: asking again records it again.
    await vectorize(request('a'), 0);
    expect(recordPage).toHaveBeenCalledTimes(3);
  });
});

describe('svgPicture', () => {
  it('knows a well-formed svg from text that is not one', () => {
    expect(isWellFormedSvg('<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>')).toBe(true);
    expect(isWellFormedSvg('<svg xmlns="http://www.w3.org/2000/svg"><g></svg>')).toBe(false);
    expect(isWellFormedSvg('<html xmlns="http://www.w3.org/1999/xhtml"/>')).toBe(false);
    expect(isWellFormedSvg('')).toBe(false);
  });
});

describe('createPptxSceneReader describe (#269)', () => {
  it('reads out the lines of text an element draws, joined by a space, soft hyphens dropped', async () => {
    const { describe: describeOf } = setup([
      sceneOfItems(
        item('sticker', null, textOp('Mehr Bus\u00adlinien'), textOp('für alle', { y: 140 }))
      ),
    ]);
    expect(await describeOf(request('sticker'), 0)).toBe('Mehr Buslinien für alle');
  });

  it("gives a picture's alt text when it shows no words, and null for decoration", async () => {
    const { describe: describeOf } = setup([
      sceneOfItems(
        { ...item('photo', null, fill(rect(0, 0, 40, 30), red)), alt: 'Ein Park' },
        item('star', null, fill(rect(0, 0, 40, 30), red))
      ),
    ]);
    expect(await describeOf(request('photo'), 0)).toBe('Ein Park');
    expect(await describeOf(request('star'), 0)).toBeNull();
    expect(await describeOf(request('missing'), 0)).toBeNull();
  });

  it('records a slide once for describing and vectorizing its elements', async () => {
    const { reader, recordPage } = setup([
      sceneOfItems(item('a', null, textOp('Hallo')), item('b', null, fill(rect(0, 0, 4, 4), red))),
    ]);
    await reader.describe(request('a'), 0);
    await reader.vectorize(request('b'), 0);
    await reader.describe(request('b'), 0);
    expect(recordPage).toHaveBeenCalledTimes(1);
  });
});
