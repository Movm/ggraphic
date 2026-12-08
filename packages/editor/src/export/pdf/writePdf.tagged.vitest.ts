// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-only
// The pragma above gives this one file the DOM `svgToScene` parses with; the lane is `node`.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { createCanvas } from '@napi-rs/canvas';
import { PDFArray, PDFDict, PDFName, PDFNumber, PDFRef, PDFString } from 'pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';

import { resolveFontFiles, type FontFileSet } from '../fonts/fontFiles.js';
import {
  base,
  bitmap,
  fill,
  FIXTURE_FACE,
  item,
  rect,
  sceneOf,
  solid,
  textOp,
} from '../scene/__fixtures__/exportSceneFixture.js';
import { inspectPdf } from './__fixtures__/inspectPdf.js';
import { napiRasterize } from './__fixtures__/napiRasterize.js';
import { writePdf, type WritePdfOptions } from './writePdf.js';

import type { ExportScene, SceneOp } from '../scene/types.js';

const fontsourceDir = path.dirname(
  createRequire(import.meta.url).resolve('@fontsource/instrument-sans/package.json')
);
const FACE_KEY = 'Instrument Sans|400|normal';
let fonts: ReadonlyMap<string, FontFileSet>;
let png: Uint8Array;

beforeAll(async () => {
  const bytes = new Uint8Array(
    readFileSync(path.join(fontsourceDir, 'files', 'instrument-sans-latin-400-normal.woff2'))
  );
  const set = await resolveFontFiles(FIXTURE_FACE, {
    brandFaces: [{ family: FIXTURE_FACE.family, src: 'latin.woff2' }],
    fetchBytes: async () => bytes,
  });
  fonts = new Map([[FACE_KEY, set]]);
  const canvas = createCanvas(4, 4);
  canvas.getContext('2d').fillRect(0, 0, 4, 4);
  png = new Uint8Array(await canvas.encode('png'));
});

const text = (value: string, y = 100) => textOp(value, { y });

const image = (): SceneOp => ({
  ...base({ matrix: [1, 0, 0, 1, 200, 20] }),
  kind: 'image',
  image: bitmap(png, 4, 4),
  sx: 0,
  sy: 0,
  sw: 4,
  sh: 4,
  dx: 0,
  dy: 0,
  dw: 80,
  dh: 40,
});

async function write(pages: ExportScene | ExportScene[], over: Partial<WritePdfOptions> = {}) {
  const raster = napiRasterize();
  const result = await writePdf(Array.isArray(pages) ? pages : [pages], {
    mode: 'digital',
    fonts,
    rasterize: raster.rasterize,
    rasterPixelRatio: 2,
    ...over,
  });
  return { ...result, pdf: await inspectPdf(result.bytes) };
}

describe('tagged PDF', () => {
  const scene = () =>
    sceneOf(
      item('bg', null, fill(rect(0, 0, 400, 300), solid('#eeeeee'))),
      item('title', null, text('Titel', 60)),
      item('photo', null, image()),
      item('body', null, text('Fliesstext', 200))
    );

  it('marks the catalog, and writes language and display title only when given', async () => {
    const { pdf } = await write(scene(), { title: 'Plakat', lang: 'de-AT' });
    const catalog = pdf.doc.catalog;
    const marks = catalog.lookup(PDFName.of('MarkInfo'), PDFDict);
    expect(marks.get(PDFName.of('Marked'))?.toString()).toBe('true');
    expect(catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict)).toBeInstanceOf(PDFDict);
    expect(catalog.lookup(PDFName.of('Lang'), PDFString).decodeText()).toBe('de-AT');
    const prefs = catalog.lookup(PDFName.of('ViewerPreferences'), PDFDict);
    expect(prefs.get(PDFName.of('DisplayDocTitle'))?.toString()).toBe('true');

    const plain = (await write(scene())).pdf.doc.catalog;
    expect(plain.get(PDFName.of('Lang'))).toBeUndefined();
    expect(plain.get(PDFName.of('ViewerPreferences'))).toBeUndefined();
  });

  it('writes Document > Sect > P with the MCIDs of the page content, and a parent tree', async () => {
    const { pdf } = await write(scene());
    const root = pdf.doc.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict);
    const document = root.lookup(PDFName.of('K'), PDFDict);
    expect(pdf.name(document, 'S')).toBe('Document');
    const sections = document.lookup(PDFName.of('K'), PDFArray);
    expect(sections.size()).toBe(1);
    const section = sections.lookup(0, PDFDict);
    expect(pdf.name(section, 'S')).toBe('Sect');

    const kids = section.lookup(PDFName.of('K'), PDFArray);
    const paragraphs = Array.from({ length: kids.size() }, (_, at) => kids.lookup(at, PDFDict));
    expect(paragraphs).toHaveLength(2);
    const page = pdf.doc.getPage(0);
    for (const paragraph of paragraphs) {
      expect(pdf.name(paragraph, 'S')).toBe('P');
      expect(paragraph.get(PDFName.of('Pg'))).toBe(page.ref);
    }
    const mcids = paragraphs.map((p) => pdf.number(p, 'K'));
    expect(mcids).toEqual([0, 1]);

    // The content stream carries the same ids, text inside, the rest in artifacts.
    const content = pdf.content(0);
    expect([...content.matchAll(/\/P << \/MCID (\d+) >> BDC/g)].map((m) => Number(m[1]))).toEqual([
      0, 1,
    ]);
    expect(content.match(/\bBDC\b|\bBMC\b/g)).toHaveLength(4); // 2 paragraphs + 2 artifacts
    expect(content.match(/\bEMC\b/g)).toHaveLength(4);
    const artifacts = [...content.matchAll(/\/Artifact BMC\n([\s\S]*?)\nEMC/g)].map((m) => m[1]!);
    expect(artifacts).toHaveLength(2);
    expect(artifacts[0]).toContain('\nf\n'); // the background fill
    expect(artifacts[1]).toMatch(/\/\w+ Do/); // the picture
    for (const marked of content.matchAll(/\/P << \/MCID \d+ >> BDC\n([\s\S]*?)\nEMC/g)) {
      expect(marked[1]).toContain('BT');
    }

    // Parent tree: the page's /StructParents -> array, MCID n -> the n-th /P.
    const key = page.node.lookup(PDFName.of('StructParents'), PDFNumber).asNumber();
    expect(key).toBe(0);
    expect(root.lookup(PDFName.of('ParentTreeNextKey'), PDFNumber).asNumber()).toBe(1);
    const nums = root
      .lookup(PDFName.of('ParentTree'), PDFDict)
      .lookup(PDFName.of('Nums'), PDFArray);
    expect(nums.lookup(0, PDFNumber).asNumber()).toBe(key);
    const mapped = nums.lookup(1, PDFArray);
    expect(mapped.size()).toBe(2);
    expect(mapped.get(0)).toBeInstanceOf(PDFRef);
    expect(mapped.lookup(0, PDFDict)).toBe(paragraphs[0]);
    expect(mapped.lookup(1, PDFDict)).toBe(paragraphs[1]);
    expect(page.node.lookup(PDFName.of('Tabs'), PDFName).decodeText()).toBe('S');
  });

  it('numbers the sections and the parent tree per page', async () => {
    const { pdf } = await write([scene(), sceneOf(item('t', null, text('Zwei')))]);
    const root = pdf.doc.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict);
    expect(root.lookup(PDFName.of('ParentTreeNextKey'), PDFNumber).asNumber()).toBe(2);
    const sections = root.lookup(PDFName.of('K'), PDFDict).lookup(PDFName.of('K'), PDFArray);
    expect(sections.size()).toBe(2);
    const second = pdf.doc.getPage(1).node.lookup(PDFName.of('StructParents'), PDFNumber);
    expect(second.asNumber()).toBe(1);
    // MCIDs restart on each page.
    expect(pdf.content(1)).toContain('/P << /MCID 0 >> BDC');
  });

  it('marks the crop marks as a pagination artifact, and keeps the scene inside its clip', async () => {
    const { pdf } = await write(scene(), {
      mode: 'print',
      print: { trimMm: { width: 100, height: 75 }, bleedMm: 3 },
    });
    const content = pdf.content(0);
    expect(content).toMatch(/^\/Artifact << \/Type \/Pagination >> BDC\nq\n/);
    const marks = content.split('\nEMC')[0]!;
    expect(marks).toContain(' l S');
    expect(content).toContain('/P << /MCID 0 >> BDC');
  });

  it('tags the text of a flat group and leaves a transparency group an artifact', async () => {
    const child = (value: string, y: number): SceneOp => text(value, y);
    const flat: SceneOp = { ...base(), kind: 'group', ops: [child('Eins', 50), child('Zwei', 90)] };
    const faded: SceneOp = {
      ...base({ alpha: 0.5 }),
      kind: 'group',
      ops: [child('Drei', 130), child('Vier', 170)],
    };
    const { pdf } = await write(sceneOf(item('flat', null, flat), item('faded', null, faded)));
    const content = pdf.content(0);
    expect(content.match(/\/P << \/MCID \d+ >> BDC/g)).toHaveLength(2);
    // The faded group is one form, drawn as an artifact.
    expect(content).toMatch(/\/Artifact BMC\nq\n[^]*?\/\w+ Do\nQ\nEMC/);
    const root = pdf.doc.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict);
    const section = root
      .lookup(PDFName.of('K'), PDFDict)
      .lookup(PDFName.of('K'), PDFArray)
      .lookup(0, PDFDict);
    // One /P for the item with two MCIDs.
    const kids = section.lookup(PDFName.of('K'), PDFArray);
    expect(kids.size()).toBe(1);
    expect(kids.lookup(0, PDFDict).lookup(PDFName.of('K'), PDFArray).size()).toBe(2);
  });

  it('a page without text has an empty section and an empty parent array', async () => {
    const { pdf } = await write(
      sceneOf(item('bg', null, fill(rect(0, 0, 9, 9), solid('#000000'))))
    );
    expect(pdf.content(0)).not.toContain('BDC');
    expect(pdf.content(0)).toContain('/Artifact BMC');
    const root = pdf.doc.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict);
    const section = root
      .lookup(PDFName.of('K'), PDFDict)
      .lookup(PDFName.of('K'), PDFArray)
      .lookup(0, PDFDict);
    expect(section.lookup(PDFName.of('K'), PDFArray).size()).toBe(0);
  });
});
