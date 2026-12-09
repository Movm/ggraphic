// @vitest-environment jsdom
// SPDX-License-Identifier: AGPL-3.0-only
// The pragma above gives this one file the DOM `svgToScene` parses with; the lane is `node`.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { createCanvas } from '@napi-rs/canvas';
import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFString,
} from 'pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';

import { resolveFontFiles, type FontFileSet } from '../fonts/fontFiles.js';
import {
  base,
  bitmap,
  fill,
  FIXTURE_FACE,
  item,
  rect,
  GRADIENT_ICON,
  sceneOf,
  solid,
  svgImage,
  textOp,
} from '../scene/__fixtures__/exportSceneFixture.js';
import { inspectPdf } from './__fixtures__/inspectPdf.js';
import { napiRasterize } from './__fixtures__/napiRasterize.js';
import { resolveScene } from '../scene/resolveScene.js';
import { writePdf, type WritePdfOptions } from './writePdf.js';

import type { ExportScene, SceneItem, SceneOp } from '../scene/types.js';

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

  it('orders the structure by reading order, column by column, not by drawing order', async () => {
    const at = (value: string, x: number, y: number): SceneOp =>
      textOp(value, { ...base({ matrix: [1, 0, 0, 1, x, 0] }), y });
    // Drawn: the right column, then the left, the headline last. The lines of both columns are
    // level with each other, so reading by rows alone would read them across.
    const { pdf } = await write(
      sceneOf(
        item('bg', null, fill(rect(0, 0, 400, 300), solid('#eeeeee'))),
        item('right-1', null, at('Ba', 200, 150)),
        item('right-2', null, at('Bb', 200, 240)),
        item('left-1', null, at('Aa', 0, 150)),
        item('left-2', null, at('Ab', 0, 240)),
        item('headline', null, at('Kopfzeile', 0, 70))
      )
    );
    const root = pdf.doc.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict);
    const section = root
      .lookup(PDFName.of('K'), PDFDict)
      .lookup(PDFName.of('K'), PDFArray)
      .lookup(0, PDFDict);
    const kids = section.lookup(PDFName.of('K'), PDFArray);
    const paragraphs = Array.from({ length: kids.size() }, (_, i) => kids.lookup(i, PDFDict));
    // MCIDs follow the drawing (Ba 0, Bb 1, Aa 2, Ab 3, headline 4); the structure is read
    // headline, left column, right column.
    expect(paragraphs.map((p) => pdf.number(p, 'K'))).toEqual([4, 2, 3, 0, 1]);
    const content = pdf.content(0);
    expect([...content.matchAll(/\/P << \/MCID (\d+) >> BDC/g)].map((m) => Number(m[1]))).toEqual([
      0, 1, 2, 3, 4,
    ]);
    // The parent tree still maps each MCID to the element that holds it.
    const mapped = root
      .lookup(PDFName.of('ParentTree'), PDFDict)
      .lookup(PDFName.of('Nums'), PDFArray)
      .lookup(1, PDFArray);
    for (const paragraph of paragraphs) {
      expect(mapped.lookup(pdf.number(paragraph, 'K')!, PDFDict)).toBe(paragraph);
    }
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

  describe('text drawn as a picture', () => {
    // The ActualText of every `/Span << /ActualText <hex> >> BDC` in the content, decoded.
    const actualTexts = (content: string) =>
      [...content.matchAll(/\/Span << \/ActualText <([0-9A-Fa-f]+)> >> BDC\n([\s\S]*?)\nEMC/g)].map(
        (m) => ({ text: PDFHexString.of(m[1]!).decodeText(), body: m[2]! })
      );

    it('gives text whose font is unavailable its words back as /ActualText', async () => {
      const words = 'Radwege für (alle) \\ jetzt';
      const { pdf, report } = await write(sceneOf(item('h', null, text(words))), {
        fonts: new Map(),
        title: 'Plakat',
      });
      expect(report.rasterIslands).toEqual([
        { page: 1, elementId: 'h', reason: 'font-unavailable' },
      ]);
      const content = pdf.content(0);
      // The picture of the text, inside the paragraph, carries the text itself.
      const spans = actualTexts(content);
      expect(spans.map((span) => span.text)).toEqual([words]);
      expect(spans[0]!.body).toMatch(/\/\w+ Do/);
      // Nested in the paragraph's marked content, so the /P structure element owns the words.
      expect(content.indexOf('/P << /MCID 0 >> BDC')).toBeGreaterThanOrEqual(0);
      expect(content.indexOf('/P << /MCID 0 >> BDC')).toBeLessThan(content.indexOf('/ActualText'));
      expect(content).not.toContain('/Artifact');
    });

    // The /ActualText of each structure element of the first page, null where it has none.
    const structureTexts = (pdf: Awaited<ReturnType<typeof write>>['pdf']) => {
      const kids = pdf.doc.catalog
        .lookup(PDFName.of('StructTreeRoot'), PDFDict)
        .lookup(PDFName.of('K'), PDFDict)
        .lookup(PDFName.of('K'), PDFArray)
        .lookup(0, PDFDict)
        .lookup(PDFName.of('K'), PDFArray);
      return Array.from({ length: kids.size() }, (_, at) => {
        const value = kids.lookup(at, PDFDict).get(PDFName.of('ActualText'));
        return value instanceof PDFHexString ? value.decodeText() : (value ?? null);
      });
    };

    it('gives the paragraph all of its words as /ActualText, its lines a space apart', async () => {
      const lines: SceneOp = {
        ...base(),
        kind: 'group',
        ops: [text('Radwege für', 60), text('alle jet\u00adzt', 100)],
      };
      const { pdf } = await write(
        sceneOf(item('h', null, lines), item('body', null, text('Fliesstext', 200))),
        { fonts: new Map() }
      );
      expect(structureTexts(pdf)).toEqual(['Radwege für alle jetzt', 'Fliesstext']);
    });

    it('puts /ActualText on the missing run alone, next to the real text', async () => {
      const { pdf } = await write(
        sceneOf(item('m', null, text('AĀB')), item('ok', null, text('Klar', 200)))
      );
      const spans = actualTexts(pdf.content(0));
      expect(spans.map((span) => span.text)).toEqual(['Ā']);
      // The paragraph with the picture reads as a whole; one of real text needs no /ActualText.
      expect(structureTexts(pdf)).toEqual(['AĀB', null]);
    });

    it('gives text drawn as outlines its words back as /ActualText', async () => {
      const [file] = fonts.get(FACE_KEY)!.files;
      const outlined = { ...file!, embeddable: 'outlines-only' as const };
      const set = fonts.get(FACE_KEY)!;
      const { pdf } = await write(sceneOf(item('o', null, text('So'))), {
        fonts: new Map([[FACE_KEY, { ...set, files: [outlined], fileFor: () => outlined }]]),
      });
      const spans = actualTexts(pdf.content(0));
      expect(spans.map((span) => span.text)).toEqual(['So']);
      expect(spans[0]!.body).toMatch(/\nf$/m);
      expect(structureTexts(pdf)).toEqual(['So']);
    });

    it('writes no empty span when the picture cannot be made', async () => {
      const raster = napiRasterize({ returns: 'null' });
      const result = await writePdf([sceneOf(item('n', null, text('Hallo')))], {
        mode: 'digital',
        fonts: new Map(),
        rasterize: raster.rasterize,
        rasterPixelRatio: 2,
      });
      const pdf = await inspectPdf(result.bytes);
      expect(pdf.content(0)).not.toContain('/ActualText');
    });
  });

  describe('an element drawn from the stage because its picture cannot be read', () => {
    // What `resolveScene` makes of an element whose image it cannot read: the stage draws it.
    const fromStage = async (...items: SceneItem[]) =>
      resolveScene(sceneOf(...items), {
        page: 1,
        fetchBytes: async () => null,
        reencode: async () => null,
        rasterizeElement: async () => ({ png, box: { x: 10, y: 10, width: 200, height: 120 } }),
        rasterizeNode: async () => null,
        rasterizeOps: async () => null,
        rasterPixelRatio: 2,
      });
    const unreadable = (): SceneOp => ({
      ...(image() as Extract<SceneOp, { kind: 'image' }>),
      image: {
        kind: 'element',
        element: { src: 'https://cdn.example/x.png' } as unknown as CanvasImageSource,
        width: 4,
        height: 4,
      },
    });
    const kids = (pdf: Awaited<ReturnType<typeof write>>['pdf']) => {
      const array = pdf.doc.catalog
        .lookup(PDFName.of('StructTreeRoot'), PDFDict)
        .lookup(PDFName.of('K'), PDFDict)
        .lookup(PDFName.of('K'), PDFArray)
        .lookup(0, PDFDict)
        .lookup(PDFName.of('K'), PDFArray);
      return Array.from({ length: array.size() }, (_, at) => array.lookup(at, PDFDict));
    };
    const hexText = (dict: PDFDict, key: string) => {
      const value = dict.get(PDFName.of(key));
      return value instanceof PDFHexString ? value.decodeText() : null;
    };

    it('keeps the words of an element with text as a /P with /ActualText', async () => {
      const lines: SceneOp = {
        ...base(),
        kind: 'group',
        ops: [text('Radwege für', 60), text('alle jet\u00adzt', 100)],
      };
      const scene = await fromStage(item('card', null, unreadable(), lines));
      expect(scene.items[0]!.ops.map((op) => op.kind)).toEqual(['raster']);

      const { pdf } = await write(scene, { title: 'Plakat' });
      const [paragraph, ...rest] = kids(pdf);
      expect(rest).toEqual([]);
      expect(pdf.name(paragraph!, 'S')).toBe('P');
      expect(hexText(paragraph!, 'ActualText')).toBe('Radwege für alle jetzt');

      // The picture sits in the paragraph's marked content, in a span with the same words.
      const content = pdf.content(0);
      const marked = content.match(
        /\/P << \/MCID 0 >> BDC\n\/Span << \/ActualText <([0-9A-Fa-f]+)> >> BDC\n([\s\S]*?)\nEMC\nEMC/
      );
      expect(PDFHexString.of(marked![1]!).decodeText()).toBe('Radwege für alle jetzt');
      expect(marked![2]).toMatch(/\/\w+ Do/);
      expect(content).not.toContain('/Artifact');
    });

    it('leaves a picture without text an artifact', async () => {
      const scene = await fromStage(item('photo', null, unreadable()));
      const { pdf } = await write(scene);
      expect(kids(pdf)).toEqual([]);
      expect(pdf.content(0)).toMatch(/\/Artifact BMC\n[\s\S]*?\/\w+ Do[\s\S]*?\nEMC/);
      expect(pdf.content(0)).not.toContain('/ActualText');
    });

    it('makes a picture with alt text a /Figure with /Alt', async () => {
      const scene = await fromStage({ ...item('photo', null, unreadable()), alt: 'Rathaus' });
      const { pdf } = await write(scene);
      const [figure] = kids(pdf);
      expect(pdf.name(figure!, 'S')).toBe('Figure');
      expect(hexText(figure!, 'Alt')).toBe('Rathaus');
      expect(pdf.content(0)).not.toContain('/Artifact');
    });
  });

  describe('text inside an SVG picture', () => {
    // A chart-like picture: a title and a description no one sees, text that is hidden, a line
    // set in two runs, and two lines of one `<text>` placed by their own `x`/`y`.
    const CHART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><title>Titel</title><desc>Beschreibung</desc><rect width="24" height="24" fill="#cccccc"/><text x="2" y="8" font-size="4">Ja <tspan font-weight="700">62</tspan> %</text><text x="2" y="12" display="none">versteckt</text><g style="display:none"><text x="2" y="12">auch weg</text></g><text font-size="4"><tspan x="2" y="16">Zeile</tspan><tspan x="2" y="20">zwei</tspan></text></svg>`;
    const WORDS = 'Ja 62 % Zeile zwei';

    const kids = (pdf: Awaited<ReturnType<typeof write>>['pdf']) => {
      const array = pdf.doc.catalog
        .lookup(PDFName.of('StructTreeRoot'), PDFDict)
        .lookup(PDFName.of('K'), PDFDict)
        .lookup(PDFName.of('K'), PDFArray)
        .lookup(0, PDFDict)
        .lookup(PDFName.of('K'), PDFArray);
      return Array.from({ length: array.size() }, (_, at) => array.lookup(at, PDFDict));
    };
    const actualText = (dict: PDFDict) => {
      const value = dict.get(PDFName.of('ActualText'));
      return value instanceof PDFHexString ? value.decodeText() : null;
    };
    // The words of the span the picture is drawn in, right inside the paragraph's marked content.
    const spanText = (content: string) => {
      const marked = content.match(
        /\/P << \/MCID 0 >> BDC\n\/Span << \/ActualText <([0-9A-Fa-f]+)> >> BDC\n/
      );
      return marked ? PDFHexString.of(marked[1]!).decodeText() : null;
    };

    it('reads the visible text of an SVG drawn as shapes as a /P with /ActualText', async () => {
      const { pdf } = await write(sceneOf(item('chart', null, svgImage(CHART))));
      const [paragraph, ...rest] = kids(pdf);
      expect(rest).toEqual([]);
      expect(pdf.name(paragraph!, 'S')).toBe('P');
      expect(actualText(paragraph!)).toBe(WORDS);
      expect(spanText(pdf.content(0))).toBe(WORDS);
      expect(pdf.content(0)).not.toContain('/Artifact');
    });

    it('reads the text of an SVG the PDF can only draw as a picture', async () => {
      const filtered = CHART.replace(
        '<rect',
        '<filter id="f"><feGaussianBlur stdDeviation="1"/></filter><rect filter="url(#f)"'
      );
      const { pdf, report } = await write(sceneOf(item('chart', null, svgImage(filtered))));
      expect(report.rasterIslands).toEqual([
        { page: 1, elementId: 'chart', reason: 'svg-unsupported' },
      ]);
      const [paragraph] = kids(pdf);
      expect(actualText(paragraph!)).toBe(WORDS);
      expect(spanText(pdf.content(0))).toBe(WORDS);
    });

    it('leaves an SVG without text an artifact', async () => {
      const { pdf } = await write(sceneOf(item('icon', null, svgImage(GRADIENT_ICON))));
      expect(kids(pdf)).toEqual([]);
      expect(pdf.content(0)).not.toContain('/ActualText');
    });

    describe('a foreign SVG, which the stage draws', () => {
      const element = { src: 'https://cdn.example/chart.svg' } as unknown as CanvasImageSource;
      const foreign = (): SceneOp => ({
        ...(svgImage(CHART) as Extract<SceneOp, { kind: 'image' }>),
        image: { kind: 'element', element, width: 24, height: 24 },
      });
      const fromStage = async (...items: SceneItem[]) =>
        resolveScene(sceneOf(...items), {
          page: 1,
          fetchBytes: async () => ({
            bytes: new TextEncoder().encode(CHART),
            mime: 'image/svg+xml',
          }),
          reencode: async () => null,
          rasterizeElement: async () => ({ png, box: { x: 10, y: 20, width: 48, height: 48 } }),
          rasterizeNode: async () => null,
          rasterizeOps: async () => png,
          rasterPixelRatio: 2,
        });

      it('keeps the words of an element with a foreign SVG on its island', async () => {
        const scene = await fromStage(item('chart', null, foreign(), text('Quelle', 200)));
        expect(scene.items[0]!.ops).toEqual([
          expect.objectContaining({
            kind: 'raster',
            reason: 'svg-unsupported',
            text: ['Ja 62 %', 'Zeile zwei', 'Quelle'],
          }),
        ]);
        const { pdf } = await write(scene);
        const [paragraph] = kids(pdf);
        expect(actualText(paragraph!)).toBe(`${WORDS} Quelle`);
        expect(spanText(pdf.content(0))).toBe(`${WORDS} Quelle`);
      });

      it('keeps the words of a foreign SVG of an item without an id', async () => {
        const scene = await fromStage(item(null, null, foreign()));
        expect(scene.items[0]!.ops).toEqual([
          expect.objectContaining({
            kind: 'raster',
            reason: 'svg-unsupported',
            text: ['Ja 62 %', 'Zeile zwei'],
          }),
        ]);
        const { pdf } = await write(scene);
        expect(actualText(kids(pdf)[0]!)).toBe(WORDS);
      });
    });
  });

  describe('outlined text', () => {
    it('reads a line drawn as fill and outline once: the outline is an artifact', async () => {
      const line = text('Titel', 60);
      const { pdf } = await write(
        sceneOf(item('h', null, line, { ...line, mode: 'stroke', stroke: null }))
      );
      const content = pdf.content(0);
      expect(content.match(/\/P << \/MCID \d+ >> BDC/g)).toHaveLength(1);
      const artifacts = [...content.matchAll(/\/Artifact BMC\n([\s\S]*?)\nEMC/g)].map((m) => m[1]!);
      expect(artifacts).toHaveLength(1);
      expect(artifacts[0]).toContain('1 Tr');
      const section = pdf.doc.catalog
        .lookup(PDFName.of('StructTreeRoot'), PDFDict)
        .lookup(PDFName.of('K'), PDFDict)
        .lookup(PDFName.of('K'), PDFArray)
        .lookup(0, PDFDict)
        .lookup(PDFName.of('K'), PDFArray);
      expect(section.size()).toBe(1);
      expect(pdf.number(section.lookup(0, PDFDict), 'K')).toBe(0);
    });

    it('reads the outline of a line drawn as a picture once in its /ActualText', async () => {
      const line = text('Titel', 60);
      const { pdf } = await write(
        sceneOf(item('h', null, line, { ...line, mode: 'stroke', stroke: null })),
        { fonts: new Map() }
      );
      const element = pdf.doc.catalog
        .lookup(PDFName.of('StructTreeRoot'), PDFDict)
        .lookup(PDFName.of('K'), PDFDict)
        .lookup(PDFName.of('K'), PDFArray)
        .lookup(0, PDFDict)
        .lookup(PDFName.of('K'), PDFArray)
        .lookup(0, PDFDict);
      const value = element.get(PDFName.of('ActualText'));
      expect(value instanceof PDFHexString ? value.decodeText() : null).toBe('Titel');
    });
  });

  describe('pictures with alt text', () => {
    const ALT = 'Grüne (Kandidatin) vor dem Rathaus \\ Plakat';
    const withAlt = () =>
      sceneOf(
        item('title', null, text('Titel', 60)),
        { ...item('photo', null, image()), alt: ALT },
        item('logo', null, image())
      );

    const sectionKids = (pdf: Awaited<ReturnType<typeof write>>['pdf']) => {
      const root = pdf.doc.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict);
      const section = root
        .lookup(PDFName.of('K'), PDFDict)
        .lookup(PDFName.of('K'), PDFArray)
        .lookup(0, PDFDict);
      const kids = section.lookup(PDFName.of('K'), PDFArray);
      return {
        root,
        kids: Array.from({ length: kids.size() }, (_, at) => kids.lookup(at, PDFDict)),
      };
    };

    it('writes a picture with alt text as a /Figure with /Alt and its own MCID', async () => {
      const { pdf } = await write(withAlt());
      const { root, kids } = sectionKids(pdf);
      expect(kids.map((kid) => pdf.name(kid, 'S'))).toEqual(['P', 'Figure']);
      const figure = kids[1]!;
      expect(figure.get(PDFName.of('Pg'))).toBe(pdf.doc.getPage(0).ref);
      // Hex, UTF-16BE: umlaut, parentheses and backslash come back as they were.
      const alt = figure.get(PDFName.of('Alt'));
      expect(alt).toBeInstanceOf(PDFHexString);
      expect((alt as PDFHexString).decodeText()).toBe(ALT);
      expect(pdf.number(figure, 'K')).toBe(1);

      // The content stream: the picture inside the figure's marked content.
      const content = pdf.content(0);
      const marked = content.match(/\/Figure << \/MCID (\d+) >> BDC\n([\s\S]*?)\nEMC/);
      expect(marked?.[1]).toBe('1');
      expect(marked?.[2]).toMatch(/\/\w+ Do/);

      // The parent tree maps MCID 1 back to the figure.
      const nums = root
        .lookup(PDFName.of('ParentTree'), PDFDict)
        .lookup(PDFName.of('Nums'), PDFArray);
      const mapped = nums.lookup(1, PDFArray);
      expect(mapped.size()).toBe(2);
      expect(mapped.lookup(1, PDFDict)).toBe(figure);
    });

    it('leaves a picture without alt text an artifact', async () => {
      const { pdf } = await write(withAlt());
      const content = pdf.content(0);
      expect(content.match(/\/Figure << /g)).toHaveLength(1);
      const artifacts = [...content.matchAll(/\/Artifact BMC\n([\s\S]*?)\nEMC/g)].map((m) => m[1]!);
      expect(artifacts).toHaveLength(1);
      expect(artifacts[0]).toMatch(/\/\w+ Do/); // the logo
      const { kids } = sectionKids(pdf);
      expect(kids.filter((kid) => pdf.name(kid, 'S') === 'Figure')).toHaveLength(1);
    });
  });

  describe('PDF/UA identification', () => {
    const xmpOf = (pdf: Awaited<ReturnType<typeof write>>['pdf']) => {
      const stream = pdf.doc.catalog.lookup(PDFName.of('Metadata'));
      if (!(stream instanceof PDFRawStream)) throw new Error('no metadata stream');
      expect(pdf.name(stream.dict, 'Type')).toBe('Metadata');
      expect(pdf.name(stream.dict, 'Subtype')).toBe('XML');
      // Uncompressed: a validator reads it as it is.
      expect(stream.dict.get(PDFName.of('Filter'))).toBeUndefined();
      expect(pdf.number(stream.dict, 'Length')).toBe(stream.contents.length);
      return new TextDecoder().decode(stream.contents);
    };

    it('writes an XMP stream with pdfuaid:part and the title as dc:title', async () => {
      const title = 'Plakat <Grün> & "Klar"';
      const { pdf } = await write(scene(), { title, lang: 'de-DE' });
      const xmp = xmpOf(pdf);
      expect(xmp).toContain('<pdfuaid:part>1</pdfuaid:part>');
      expect(xmp).toContain('xmlns:pdfuaid="http://www.aiim.org/pdfua/ns/id/"');
      const dcTitle = xmp.match(/<dc:title>[\s\S]*?<rdf:li xml:lang="x-default">([^<]*)<\/rdf:li>/);
      expect(dcTitle?.[1]).toBe('Plakat &lt;Grün&gt; &amp; &quot;Klar&quot;');
      // The same title as the info dictionary's /Title.
      expect(pdf.doc.getTitle()).toBe(title);
      const catalog = pdf.doc.catalog;
      expect(
        catalog.lookup(PDFName.of('MarkInfo'), PDFDict).get(PDFName.of('Marked'))?.toString()
      ).toBe('true');
      expect(
        catalog
          .lookup(PDFName.of('ViewerPreferences'), PDFDict)
          .get(PDFName.of('DisplayDocTitle'))
          ?.toString()
      ).toBe('true');
    });

    it('claims no PDF/UA without a title', async () => {
      const { pdf } = await write(scene());
      expect(pdf.doc.catalog.get(PDFName.of('Metadata'))).toBeUndefined();
    });

    it('stays deterministic', async () => {
      const a = await write(scene(), { title: 'Plakat' });
      const b = await write(scene(), { title: 'Plakat' });
      expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
    });
  });
});
