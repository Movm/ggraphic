// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { buildPptxModel } from './buildPptxModel.js';
import { pptxUnits } from './pptxUnits.js';
import { textRuns } from './writeText.js';
import { PACK_B } from '../../testing/documentBrandPacks.js';
import { shadeGradient } from '../../utils/shade.js';

import type { CanvasFormat } from '../../formats/index.js';
import type { PptxTextItem } from './types.js';
import type { ShapeInstance } from '../../utils/shapes.js';
import type { UserImageInstance } from '../../utils/userImageUtils.js';

const format = { width: 1080, height: 1350 } as unknown as CanvasFormat;

const shape = (extra: Partial<ShapeInstance> = {}): ShapeInstance => ({
  id: 's1',
  type: 'rect',
  x: 0,
  y: 700,
  width: 1080,
  height: 650,
  fill: '#005538',
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  opacity: 1,
  ...extra,
});

const items = (s: ShapeInstance) =>
  buildPptxModel([{ shapeInstances: [s] }], format).slides[0]!.items;

describe('buildPptxModel shade shapes', () => {
  it('exports a shade shape exactly like a shape with the equivalent fillGradient', () => {
    const shaded = items(shape({ shade: 'bottom' }));
    const gradient = items(shape({ fillGradient: shadeGradient('#005538', 'bottom') }));
    expect(shaded).toEqual(gradient);
    expect(shaded[0]).toMatchObject({ kind: 'raster', reason: 'shape-styled' });
  });

  it('a shape without shade is unchanged', () => {
    expect(items(shape())[0]).toMatchObject({ kind: 'shape', shape: 'rect', fill: '#005538' });
  });
});

describe('buildPptxModel duotone images', () => {
  const photo = (extra: Partial<UserImageInstance> = {}): UserImageInstance => ({
    id: 'p1',
    src: 'data:image/png;base64,AAAA',
    fileName: 'p.png',
    x: 0,
    y: 0,
    width: 400,
    height: 300,
    rotation: 0,
    scale: 1,
    opacity: 1,
    ...extra,
  });
  const photoItems = (p: UserImageInstance) =>
    buildPptxModel([{ userImageInstances: [p] }], format).slides[0]!.items;

  it('a duotone image becomes a raster request, not a native picture', () => {
    expect(photoItems(photo({ duotoneLow: '#112233', duotoneHigh: '#ddeeff' }))[0]).toMatchObject({
      kind: 'raster',
      reason: 'image-adjusted',
    });
  });

  it('emits nothing for an image slot without a source', () => {
    expect(photoItems(photo({ src: '' }))).toEqual([]);
  });

  it('an image with one or no duotone colour stays a native picture', () => {
    expect(photoItems(photo())[0]).toMatchObject({ kind: 'image' });
    expect(photoItems(photo({ duotoneLow: '#112233' }))[0]).toMatchObject({ kind: 'image' });
    expect(photoItems(photo({ duotoneLow: null, duotoneHigh: null }))[0]).toMatchObject({
      kind: 'image',
    });
  });
});

describe('buildPptxModel notch', () => {
  it('rasterises a notched shape instead of exporting it un-notched', () => {
    expect(items(shape({ notch: 0.05 }))[0]).toMatchObject({
      kind: 'raster',
      reason: 'shape-styled',
    });
  });

  it('rasterises a notched image', () => {
    const image = {
      id: 'i1',
      src: 'https://assets.test/p.jpg',
      fileName: '',
      x: 0,
      y: 0,
      width: 600,
      height: 400,
      scale: 1,
      rotation: 0,
      opacity: 1,
      notch: 0.05,
    } as UserImageInstance;
    const out = buildPptxModel([{ userImageInstances: [image] }], format).slides[0]!.items;
    expect(out[0]).toMatchObject({ kind: 'raster' });
  });
});

describe('buildPptxModel glow', () => {
  it('rasterises a glow shape: pptx has no radial fade to alpha', () => {
    expect(items(shape({ type: 'ellipse', glow: true }))[0]).toMatchObject({
      kind: 'raster',
      reason: 'shape-styled',
    });
  });
});

describe('buildPptxModel per-corner radius', () => {
  it('rasterises a rounded-rect whose corners differ: roundRect rounds all four alike', () => {
    expect(items(shape({ type: 'rounded-rect', cornerRadius: [40, 0, 0, 0] }))[0]).toMatchObject({
      kind: 'raster',
      reason: 'shape-styled',
    });
  });

  it('keeps a rounded-rect with one radius native', () => {
    expect(items(shape({ type: 'rounded-rect', cornerRadius: 12 }))[0]).toMatchObject({
      kind: 'shape',
      rectRadius: 12,
    });
  });
});

describe('buildPptxModel texture', () => {
  it.each([
    ['grain', { grain: 0.3 }],
    ['dots', { pattern: 'dots' as const }],
    ['stripes', { pattern: 'stripes' as const }],
  ])('rasterises a rect with %s', (_name, extra) => {
    expect(items(shape(extra))[0]).toMatchObject({ kind: 'raster', reason: 'shape-styled' });
  });

  it('leaves a rect with grain 0 native', () => {
    expect(items(shape({ grain: 0 }))[0]).toMatchObject({ kind: 'shape' });
  });
});

describe('buildPptxModel text devices', () => {
  const text = (extra: Record<string, unknown> = {}) => ({
    id: 't1',
    text: '5',
    type: 'body',
    x: 0,
    y: 0,
    width: 600,
    fontSize: 100,
    fontFamily: 'Raleway',
    fill: '#005538',
    ...extra,
  });
  const slides = (pages: Record<string, unknown>[]) =>
    buildPptxModel(pages as never, format).slides;
  const firstText = (slide: { items: unknown[] }) => slide.items[0] as PptxTextItem;
  const words = (item: PptxTextItem) => item.paragraphs.flatMap((p) => p.runs.map((r) => r.text));

  it('writes a struck-through text with a strike on every run', () => {
    const units = pptxUnits(1080);
    const [slide] = slides([
      { additionalTexts: [text({ text: 'Ein ==Mythos==', strikethrough: true })] },
    ]);
    const runs = textRuns(firstText(slide!), units);
    expect(runs.length).toBeGreaterThan(1);
    for (const run of runs) expect(run.options?.strike).toBe('sngStrike');
  });

  it('writes no strike without it', () => {
    const [slide] = slides([{ additionalTexts: [text()] }]);
    expect(textRuns(firstText(slide!), pptxUnits(1080))[0]!.options?.strike).toBeUndefined();
  });

  it('writes the number of its slide for a page counter', () => {
    const page = { additionalTexts: [text({ counter: 'page' })] };
    const deck = slides([page, page, page]);
    expect(deck.map((slide) => words(firstText(slide)).join(''))).toEqual(['1', '2', '3']);
  });
});

describe('buildPptxModel shape devices', () => {
  const at = (extra: Partial<ShapeInstance>) => items(shape({ x: 500, y: 400, ...extra }))[0]!;

  it('rasterises a ring with an arc, its box unchanged', () => {
    expect(at({ type: 'ring', width: 200, height: 200, arc: 0.5, ringWidth: 20 })).toMatchObject({
      kind: 'raster',
      box: { x: 400, y: 300, width: 200, height: 200 },
    });
  });

  it('rasterises a rounded rect with a tail, the raster box holding the tail', () => {
    const item = at({
      type: 'rounded-rect',
      width: 200,
      height: 100,
      tailSide: 'bottom',
      tailSize: 40,
    });
    expect(item).toMatchObject({
      kind: 'raster',
      reason: 'shape-styled',
      box: { x: 400, y: 350, width: 200, height: 140 },
    });
  });

  it('keeps a rounded rect without a tail a native shape', () => {
    expect(at({ type: 'rounded-rect', width: 200, height: 100 })).toMatchObject({
      kind: 'shape',
      shape: 'roundRect',
    });
  });

  it('puts a top or left tail above or left of the box', () => {
    expect(
      at({ type: 'rounded-rect', width: 200, height: 100, tailSide: 'top', tailSize: 40 })
    ).toMatchObject({ box: { x: 400, y: 310, width: 200, height: 140 } });
    expect(
      at({ type: 'rounded-rect', width: 200, height: 100, tailSide: 'left', tailSize: 40 })
    ).toMatchObject({ box: { x: 360, y: 350, width: 240, height: 100 } });
  });

  it('widens the raster box of a bent arrow to hold the curve', () => {
    const flat = at({ type: 'line-arrow', width: 200, height: 0, strokeWidth: 6 });
    const bent = at({ type: 'line-arrow', width: 200, height: 0, strokeWidth: 6, bend: 0.25 });
    expect(flat).toMatchObject({ kind: 'raster', box: { height: 0 } });
    expect((bent as { box: { y: number; height: number } }).box.y).toBeLessThan(400);
    expect((bent as { box: { y: number; height: number } }).box.height).toBeGreaterThan(50);
  });
});

describe('buildPptxModel brand', () => {
  it('gives a ++marker++ run the default box and ink of the document brand', () => {
    // A deck of another pack exports with its own brand: the page was drawn with it.
    const text = {
      id: 'b1',
      text: '++b++ ++{#FFFFFF}c++',
      type: 'body',
      x: 0,
      y: 0,
      width: 600,
      fontSize: 40,
      fontFamily: 'Raleway',
      fill: '#000000',
    };
    const [item] = buildPptxModel([{ additionalTexts: [text] }] as never, format, {
      brand: PACK_B,
    }).slides[0]!.items as PptxTextItem[];
    const [plain, , own] = item!.paragraphs[0]!.runs;
    expect(plain).toMatchObject({
      highlight: PACK_B.markers.swatches[0]!.color,
      color: PACK_B.markers.ink,
    });
    expect(own).toMatchObject({ highlight: '#FFFFFF', color: PACK_B.markers.ink });
  });
});

describe('buildPptxModel picture descriptions (#269)', () => {
  const page = (state: Record<string, unknown>, options = {}) =>
    buildPptxModel([state as never], format, options).slides[0]!.items;
  const gradient = {
    type: 'linear',
    angle: 90,
    stops: [
      { offset: 0, color: '#005538' },
      { offset: 1, color: '#8abd24' },
    ],
  };

  it('gives a gradient text drawn as a picture its words: lines by a space, no soft hyphens or markup', () => {
    const [item] = page({
      additionalTexts: [
        {
          id: 't1',
          text: 'Klima**schutz** für\nalle Ge\u00admein\u00adden',
          type: 'body',
          x: 0,
          y: 0,
          width: 600,
          fontSize: 100,
          fontFamily: 'Raleway',
          fill: '#005538',
          fillGradient: gradient,
        },
      ],
    });
    expect(item).toMatchObject({
      kind: 'raster',
      reason: 'text-gradient',
      alt: 'Klimaschutz für alle Gemeinden',
    });
  });

  const photo = (extra: Partial<UserImageInstance> = {}): UserImageInstance => ({
    id: 'p1',
    src: 'data:image/png;base64,AAAA',
    fileName: 'p.png',
    x: 0,
    y: 0,
    width: 400,
    height: 300,
    rotation: 0,
    scale: 1,
    opacity: 1,
    ...extra,
  });

  it('carries the alt text of an own picture, native or rastered, and none without', () => {
    expect(page({ userImageInstances: [photo({ alt: ' Ein Foto ' })] })[0]).toMatchObject({
      kind: 'image',
      alt: 'Ein Foto',
    });
    expect(
      page({ userImageInstances: [photo({ alt: 'Ein Foto', grayscale: true })] })[0]
    ).toMatchObject({ kind: 'raster', reason: 'image-adjusted', alt: 'Ein Foto' });
    expect(page({ userImageInstances: [photo({ alt: '  ' })] })[0]).not.toHaveProperty('alt');
    expect(page({ userImageInstances: [photo()] })[0]).not.toHaveProperty('alt');
  });

  it('carries the alt text the host gives for a template picture: the background photo', () => {
    const background = {
      backgroundMode: 'image',
      hasBackgroundImage: true,
      currentImageSrc: 'photo.png',
    };
    const alts = [new Map([['background-image', 'Ein Park']])];
    expect(page(background, { alts })[0]).toMatchObject({ kind: 'image', alt: 'Ein Park' });
    expect(page({ ...background, imageScale: 2 }, { alts })[0]).toMatchObject({
      kind: 'raster',
      reason: 'background-adjusted',
      alt: 'Ein Park',
    });
    expect(page(background)[0]).not.toHaveProperty('alt');
  });
});
