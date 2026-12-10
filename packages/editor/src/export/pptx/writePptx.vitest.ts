// SPDX-License-Identifier: AGPL-3.0-only
// The writer end to end: the model becomes a .pptx through `#pptxgenjs` (the npm package here,
// the bundled browser build in the published package, #133).
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';

import { fill, item, rect, solid } from '../scene/__fixtures__/exportSceneFixture.js';
import { emptyReport } from '../scene/types.js';
import { createVectorizer } from './vectorizeElement.js';
import { writePptx } from './writePptx.js';

import type { PptxDeckModel, PptxImageItem, PptxRasterRequest } from './types.js';

const model: PptxDeckModel = {
  page: { width: 1920, height: 1080 },
  slides: [
    {
      background: { color: '#0f2352' },
      items: [
        {
          kind: 'shape',
          id: 'box',
          shape: 'rect',
          fill: '#f5822a',
          rectRadius: null,
          shadow: null,
          box: { x: 100, y: 100, width: 400, height: 200 },
          rotation: 0,
          opacity: 1,
        },
      ],
      notes: 'Speaker note',
      unknownKeys: [],
    },
  ],
};

describe('writePptx', () => {
  it('writes a deck with the slide, its shape and its notes', async () => {
    const { blob, skipped } = await writePptx(model, {
      rasterize: async () => null,
      loadImage: async () => null,
      title: 'Deck',
    });
    expect(skipped).toEqual([]);

    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const slide = strFromU8(files['ppt/slides/slide1.xml']);
    expect(slide).toContain('F5822A');
    expect(slide).toContain('0F2352');
    const notes = Object.keys(files).find((path) =>
      /^ppt\/notesSlides\/notesSlide1\.xml$/.test(path)
    );
    expect(notes && strFromU8(files[notes])).toContain('Speaker note');
  });
});

// ---------------------------------------------------------------------------------------------
// Raster requests: vector when the caller can, PNG otherwise

/** One transparent pixel. */
const PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
// A title with characters past Latin-1: the file must hold the same bytes the string encodes to.
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20" width="80" height="40"><title>Größe → ✓</title><rect width="40" height="20" fill="#00a050"/></svg>';

const star: PptxRasterRequest = {
  kind: 'raster',
  elementId: 'star',
  box: { x: 100, y: 100, width: 200, height: 100 },
  rotation: 30,
  reason: 'shape-path',
  boxExact: true,
};

const rasterModel: PptxDeckModel = {
  page: { width: 1920, height: 1080 },
  slides: [{ background: { color: null }, items: [star], notes: null, unknownKeys: [] }],
};

const slideOf = async (blob: Blob) => {
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  return { files, xml: strFromU8(files['ppt/slides/slide1.xml']!) };
};
const media = (files: Record<string, Uint8Array>) =>
  Object.keys(files).filter((path) => path.startsWith('ppt/media/'));

describe('writePptx raster requests', () => {
  it('become svg images when vectorize answers, with the png preview PowerPoint needs next to them', async () => {
    const rasterize = vi.fn(async () => ({
      dataUrl: PNG_DATA_URL,
      box: { x: 0, y: 0, width: 1, height: 1 },
    }));
    const vectorize = vi.fn(async () => ({
      svg: SVG,
      box: { x: 120, y: 90, width: 240, height: 120 },
    }));

    const { blob, skipped } = await writePptx(rasterModel, {
      rasterize,
      loadImage: async () => null,
      vectorize,
    });

    expect(skipped).toEqual([]);
    expect(vectorize).toHaveBeenCalledWith(star, 0);
    expect(rasterize).not.toHaveBeenCalled();
    const { files, xml } = await slideOf(blob);
    expect(xml).toContain('asvg:svgBlip');
    expect(xml.match(/<p:pic>/g)).toHaveLength(1);
    const svgFile = media(files).find((path) => path.endsWith('.svg'));
    expect(svgFile && strFromU8(files[svgFile]!)).toBe(SVG);
    expect(media(files).filter((path) => path.endsWith('.png'))).toHaveLength(1);
    // Where the box says, upright: the box is the rotated element's own bounds.
    const inch = (px: number) => Math.round((px * 13.333 * 914400) / 1920);
    expect(xml).toMatch(new RegExp(`<a:off x="${inch(120)}" y="${inch(90)}"/>`));
    expect(xml).toMatch(new RegExp(`<a:ext cx="${inch(240)}" cy="${inch(120)}"/>`));
    expect(xml).not.toContain('rot=');
  });

  it('keep the png raster path when vectorize answers null', async () => {
    const rasterize = vi.fn(async () => ({
      dataUrl: PNG_DATA_URL,
      box: { x: 120, y: 90, width: 240, height: 120 },
    }));
    const vectorize = vi.fn(async () => null);

    const { blob, skipped } = await writePptx(rasterModel, {
      rasterize,
      loadImage: async () => null,
      vectorize,
    });

    expect(skipped).toEqual([]);
    expect(rasterize).toHaveBeenCalledWith(star, 0);
    const { files, xml } = await slideOf(blob);
    expect(xml).not.toContain('asvg:svgBlip');
    expect(xml.match(/<p:pic>/g)).toHaveLength(1);
    expect(media(files).filter((path) => path.endsWith('.svg'))).toEqual([]);
    expect(media(files).filter((path) => path.endsWith('.png'))).toHaveLength(1);
  });

  it('fall back to the png when vectorize throws', async () => {
    const rasterize = vi.fn(async () => ({
      dataUrl: PNG_DATA_URL,
      box: { x: 0, y: 0, width: 10, height: 10 },
    }));

    const { blob } = await writePptx(rasterModel, {
      rasterize,
      loadImage: async () => null,
      vectorize: async () => {
        throw new Error('boom');
      },
    });

    expect(rasterize).toHaveBeenCalledTimes(1);
    expect((await slideOf(blob)).xml).not.toContain('asvg:svgBlip');
  });

  it('are asked for an image that cannot be loaded as well, not only for shapes', async () => {
    const picture: PptxDeckModel = {
      page: { width: 1920, height: 1080 },
      slides: [
        {
          background: { color: null },
          items: [
            {
              kind: 'image',
              id: 'photo',
              src: 'https://example.invalid/a.png',
              fit: 'cover',
              rounding: false,
              box: { x: 0, y: 0, width: 100, height: 100 },
              rotation: 0,
              opacity: 1,
            },
          ],
          notes: null,
          unknownKeys: [],
        },
      ],
    };
    const vectorize = vi.fn(async () => ({
      svg: SVG,
      box: { x: 0, y: 0, width: 100, height: 100 },
    }));

    await writePptx(picture, {
      rasterize: async () => null,
      loadImage: async () => null,
      vectorize,
    });

    // An image that cannot be loaded is asked for as a raster request of its own element.
    expect(vectorize).toHaveBeenCalledWith(expect.objectContaining({ elementId: 'photo' }), 0);
  });

  it('take their svg from the recording of the slide, at the box of the element', async () => {
    const vectorize = createVectorizer(
      {
        recordPage: async () => ({
          width: 1920,
          height: 1080,
          items: [
            item(
              'star',
              'Star',
              fill(rect(0, 0, 200, 100), solid('#00a050'), { matrix: [1, 0, 0, 1, 120, 90] })
            ),
          ],
          report: emptyReport(),
        }),
        resolveDeps: (page) => ({
          page,
          fetchBytes: async () => null,
          reencode: async () => null,
          rasterizeElement: async () => null,
          rasterizeNode: async () => null,
          rasterizeOps: async () => null,
          rasterPixelRatio: 2,
        }),
        fontDeps: {},
      },
      { canPreview: async () => true }
    );
    const rasterize = vi.fn(async () => null);

    const { blob, skipped } = await writePptx(rasterModel, {
      rasterize,
      loadImage: async () => null,
      vectorize,
    });

    expect(skipped).toEqual([]);
    expect(rasterize).not.toHaveBeenCalled();
    const { files, xml } = await slideOf(blob);
    expect(xml).toContain('asvg:svgBlip');
    const svgFile = media(files).find((path) => path.endsWith('.svg'));
    expect(svgFile && strFromU8(files[svgFile]!)).toContain('viewBox="0 0 200 100"');
    const inch = (px: number) => Math.round((px * 13.333 * 914400) / 1920);
    expect(xml).toContain(`<a:off x="${inch(120)}" y="${inch(90)}"/>`);
  });

  it('keep the deck alive when the svg of one element cannot be previewed: that element stays a png', async () => {
    const vectorize = createVectorizer(
      {
        recordPage: async () => ({
          width: 1920,
          height: 1080,
          items: [item('star', null, fill(rect(0, 0, 200, 100), solid('#00a050')))],
          report: emptyReport(),
        }),
        resolveDeps: (page) => ({
          page,
          fetchBytes: async () => null,
          reencode: async () => null,
          rasterizeElement: async () => null,
          rasterizeNode: async () => null,
          rasterizeOps: async () => null,
          rasterPixelRatio: 2,
        }),
        fontDeps: {},
      },
      { canPreview: async () => false }
    );
    const rasterize = vi.fn(async () => ({
      dataUrl: PNG_DATA_URL,
      box: { x: 120, y: 90, width: 240, height: 120 },
    }));

    const { blob, skipped } = await writePptx(rasterModel, {
      rasterize,
      loadImage: async () => null,
      vectorize,
    });

    expect(skipped).toEqual([]);
    expect(rasterize).toHaveBeenCalledWith(star, 0);
    const { files, xml } = await slideOf(blob);
    expect(xml).not.toContain('asvg:svgBlip');
    expect(media(files).filter((path) => path.endsWith('.svg'))).toEqual([]);
    expect(media(files).filter((path) => path.endsWith('.png'))).toHaveLength(1);
  });

  it('are skipped, as before, when neither vector nor png can be had', async () => {
    const { skipped } = await writePptx(rasterModel, {
      rasterize: async () => null,
      loadImage: async () => null,
      vectorize: async () => null,
    });

    expect(skipped).toEqual(['1:star']);
  });
});

// ---------------------------------------------------------------------------------------------
// Accessibility: decoration is declared, text stays text, no made-up descriptions

describe('writePptx accessibility', () => {
  const DECORATIVE = 'adec:decorative';
  const box = { x: 100, y: 100, width: 400, height: 200 };
  const placed = { box, rotation: 0, opacity: 1 };

  const modelOf = (...slides: PptxDeckModel['slides'][number]['items'][]): PptxDeckModel => ({
    page: { width: 1920, height: 1080 },
    slides: slides.map((items) => ({
      background: { color: null },
      items,
      notes: null,
      unknownKeys: [],
    })),
  });

  const shape = (id: string): PptxDeckModel['slides'][number]['items'][number] => ({
    kind: 'shape',
    id,
    shape: 'rect',
    fill: '#f5822a',
    rectRadius: null,
    shadow: null,
    ...placed,
  });

  const textItem = (id: string): PptxDeckModel['slides'][number]['items'][number] => ({
    kind: 'text',
    id,
    paragraphs: [
      {
        bullet: null,
        runs: [
          {
            text: 'Echter Text',
            bold: false,
            italic: false,
            underline: false,
            color: '#000000',
            highlight: null,
            fontFace: null,
          },
        ],
      },
    ],
    fontFace: 'Arial',
    fontSize: 40,
    color: '#000000',
    bold: false,
    italic: false,
    letterSpacing: 0,
    strikethrough: false,
    align: 'left',
    valign: 'top',
    lineHeight: 1.2,
    outline: null,
    shadow: null,
    ...placed,
  });

  const picture = (id: string): PptxImageItem => ({
    kind: 'image',
    id,
    src: 'photo.png',
    fit: 'stretch',
    rounding: false,
    ...placed,
  });

  const raster = (elementId: string, reason: PptxRasterRequest['reason']): PptxRasterRequest => ({
    kind: 'raster',
    elementId,
    box,
    rotation: 0,
    reason,
    boxExact: true,
  });

  async function slidesOf(deck: PptxDeckModel): Promise<string[]> {
    const { blob } = await writePptx(deck, {
      rasterize: async () => ({ dataUrl: PNG_DATA_URL, box }),
      loadImage: async () => ({ dataUrl: PNG_DATA_URL, width: 1, height: 1 }),
    });
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    return deck.slides.map((_, at) => strFromU8(files[`ppt/slides/slide${at + 1}.xml`]!));
  }

  /** The `p:cNvPr` element of the object with this name. */
  const propsOf = (xml: string, name: string) =>
    new RegExp(`<p:cNvPr[^>]*name="${name}"[^>]*>[\\s\\S]*?</p:cNvPr>`).exec(xml)?.[0] ?? '';

  it('declares shapes, pictures and shape-like rasters decorative, with the Office extension', async () => {
    const [xml] = await slidesOf(
      modelOf([shape('box'), picture('photo'), raster('star', 'shape-path'), raster('ico', 'icon')])
    );
    for (const name of ['box', 'photo', 'star', 'ico']) {
      const props = propsOf(xml!, name);
      expect(props, name).toContain(
        '<a:ext uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}"><adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/></a:ext>'
      );
      expect(props, name).toContain('<a:extLst>');
    }
    expect(xml!.match(new RegExp(`<${DECORATIVE}`, 'g'))).toHaveLength(4);
  });

  it('writes no description at all: pptxgenjs would put the file name there', async () => {
    const [xml] = await slidesOf(modelOf([picture('photo'), raster('star', 'shape-path')]));
    expect(xml).not.toContain('descr=');
    expect(xml).not.toContain('preencoded');
  });

  it('keeps text a text box with its words and leaves it, charts and unknown rasters unmarked', async () => {
    const [xml] = await slidesOf(
      modelOf([
        textItem('words'),
        raster('gradient', 'text-gradient'),
        raster('mystery', 'unknown'),
        raster('chart', 'chart-unmapped'),
      ])
    );
    expect(xml).toContain('Echter Text');
    expect(propsOf(xml!, 'words')).not.toContain(DECORATIVE);
    expect(propsOf(xml!, 'gradient')).not.toContain(DECORATIVE);
    expect(propsOf(xml!, 'mystery')).not.toContain(DECORATIVE);
    expect(propsOf(xml!, 'chart')).not.toContain(DECORATIVE);
    expect(xml).not.toContain(DECORATIVE);
  });

  // #269: a picture that stands in for text reads out the text; one with alt text, the alt text.
  const ESCAPED = 'Klimaschutz &amp; „Grün&quot; &lt;jetzt&gt; – Größe';
  const RAW = 'Klimaschutz & „Grün" <jetzt> – Größe';

  it('describes a text drawn as a picture with its words, escaped, and not as decoration', async () => {
    const [xml] = await slidesOf(modelOf([{ ...raster('gradient', 'text-gradient'), alt: RAW }]));
    const props = propsOf(xml!, 'gradient');
    expect(props).toContain(`descr="${ESCAPED}"`);
    expect(props).not.toContain(DECORATIVE);
  });

  it('describes a picture with alt text, native or rastered, and declares the rest decoration', async () => {
    const [xml] = await slidesOf(
      modelOf([
        { ...picture('photo'), alt: RAW },
        { ...raster('edited', 'image-adjusted'), alt: 'Ein Foto' },
        picture('plain'),
        raster('ornament', 'image-adjusted'),
      ])
    );
    expect(propsOf(xml!, 'photo')).toContain(`descr="${ESCAPED}"`);
    expect(propsOf(xml!, 'photo')).not.toContain(DECORATIVE);
    expect(propsOf(xml!, 'edited')).toContain('descr="Ein Foto"');
    expect(propsOf(xml!, 'edited')).not.toContain(DECORATIVE);
    for (const name of ['plain', 'ornament']) {
      expect(propsOf(xml!, name), name).toContain(DECORATIVE);
      expect(propsOf(xml!, name), name).not.toContain('descr=');
    }
  });

  it('asks the stage for the words of a raster the model cannot describe', async () => {
    const asked: string[] = [];
    const { blob } = await writePptx(
      modelOf([
        raster('sticker', 'asset'),
        raster('ico', 'icon'),
        { ...raster('known', 'text-gradient'), alt: 'Aus dem Modell' },
      ]),
      {
        rasterize: async () => ({ dataUrl: PNG_DATA_URL, box }),
        loadImage: async () => null,
        describe: async (request) => {
          asked.push(request.elementId);
          return request.elementId === 'sticker' ? 'Wir & "ihr"' : null;
        },
      }
    );
    const xml = strFromU8(
      unzipSync(new Uint8Array(await blob.arrayBuffer()))['ppt/slides/slide1.xml']!
    );
    expect(asked).toEqual(['sticker', 'ico']);
    expect(propsOf(xml, 'sticker')).toContain('descr="Wir &amp; &quot;ihr&quot;"');
    expect(propsOf(xml, 'sticker')).not.toContain(DECORATIVE);
    expect(propsOf(xml, 'ico')).toContain(DECORATIVE);
    expect(propsOf(xml, 'known')).toContain('descr="Aus dem Modell"');
  });

  it('marks per slide, and finds names that need XML escaping', async () => {
    const [first, second] = await slidesOf(
      modelOf([shape('a&b<c>"d'), textItem('t')], [textItem('a&b<c>"d'), shape('other')])
    );
    expect(first!.match(new RegExp(`<${DECORATIVE}`, 'g'))).toHaveLength(1);
    expect(propsOf(first!, 't')).not.toContain(DECORATIVE);
    // On the second slide the same name belongs to the text box: not decoration there.
    expect(second!.match(new RegExp(`<${DECORATIVE}`, 'g'))).toHaveLength(1);
    expect(propsOf(second!, 'other')).toContain(DECORATIVE);
    expect(second).not.toMatch(/name="a&amp;b&lt;c&gt;&quot;d"[^>]*>\s*<a:extLst/);
  });
});

describe('writePptx — native charts', () => {
  it('names every pie slice on the slice (WCAG 1.4.1)', async () => {
    const pie: PptxDeckModel = {
      page: { width: 1920, height: 1080 },
      slides: [
        {
          background: { color: null },
          items: [
            {
              kind: 'chart',
              id: 'pie',
              chartType: 'pie',
              barDir: null,
              labels: ['Wind', 'Sonne'],
              series: [{ name: 'Anteil', values: [60, 40] }],
              colors: ['#225522', '#aa3333'],
              title: null,
              unit: null,
              showLegend: true,
              legendPosition: 'r',
              showGrid: false,
              showValues: false,
              textColor: '#40403f',
              box: { x: 100, y: 100, width: 600, height: 400 },
              rotation: 0,
              opacity: 1,
            },
          ],
          notes: null,
          unknownKeys: [],
        },
      ],
    };
    const { blob } = await writePptx(pie, {
      rasterize: async () => null,
      loadImage: async () => null,
    });
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const chartXml = Object.keys(files)
      .filter((path) => /^ppt\/charts\/chart\d+\.xml$/.test(path))
      .map((path) => strFromU8(files[path]!))
      .join('');
    // Every data label of the pie names its category; none switches the name off.
    expect(chartXml).toContain('<c:showCatName val="1"/>');
    expect(chartXml).not.toContain('<c:showCatName val="0"/>');
  });
});
