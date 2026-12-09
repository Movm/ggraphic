// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Writes resolved export scenes as a PDF with vector content: paths, real text in embedded subset
 * fonts, gradients, patterns, clips, alpha and images, with the pictures only a rasteriser can make
 * (blurred shadows, text no font covers, SVG it cannot convert) placed in between.
 *
 * `pdf-lib` and fontkit load here, by dynamic `import()`, and never with the module. The output
 * depends on nothing but the scenes and the options: same input, same bytes.
 *
 * Three page layouts, one page per scene:
 * - digital: 1 px = 1 pt.
 * - slides: `SLIDE_PDF_PAGE_PT`, the scene stretched onto it.
 * - print: the sheet of `pdfPageGeometry` (trim + bleed + the margin for crop marks); the scene,
 *   which covers trim + bleed, is placed on the bleed box and clipped to it, the boxes are set,
 *   and `cropMarkLines` are drawn in 100 % K.
 *
 * Tagged: text is marked content (`/P << /MCID n >> BDC`) with one `/P` structure element per
 * element of the scene under one `/Sect` per page and one `/Document`. The content stream keeps
 * the drawing order; the structure elements of a page are in reading order (`readingOrder`: top
 * to bottom, column by column), which is the order a screen reader follows. An item with
 * alt text (`SceneItem.alt`, a picture) is one `/Figure << /MCID n >> BDC` with a `/Figure`
 * structure element that carries the text as `/Alt`. Everything else (paths, pictures without alt
 * text, shadows, crop marks) is an `/Artifact`, which a screen reader skips. Text no embedded font
 * can draw (a font that did not load, one whose licence allows outlines only) is a picture or
 * outlines inside its `/P`, wrapped in a `/Span` with the run's `/ActualText`; the `/P` then also
 * carries all of its text as `/ActualText`, so the PDF/UA claim holds for the words, not only for
 * the tags. The same holds for an element drawn from the stage as one picture because an image of
 * it could not be read, for any raster island whose op carries `text`, and for an SVG picture with
 * `<text>` in it (a chart): a `/P` with the words as `/ActualText`. The outline of a line drawn as
 * fill and stroke is an `/Artifact`, so the line is read once.
 *
 * PDF/UA: with a title, the catalog gets an XMP metadata stream that names the file PDF/UA-1
 * (`pdfuaid:part`) and repeats the title as `dc:title`, next to `/MarkInfo` and `DisplayDocTitle`.
 * Without a title there is no identification: PDF/UA requires one.
 *
 * Colours: a solid paint (and a gradient of which every stop) in a colour of `options.cmyk` is
 * written as DeviceCMYK with the brand's exact values; everything else is RGB.
 */
import { loadFontkit } from '../fonts/glyphs.js';
import { cropMarkLines, MARK_STROKE_PT, pdfPageGeometry, type SizeMm } from '../printPdf.js';
import { itemBounds } from '../scene/itemBounds.js';
import { emptyReport, mergeReports } from '../scene/types.js';
import { SLIDE_PDF_PAGE_PT } from '../slidesPdf.js';
import { mostUsedFont, svgDefaultsFor } from '../svg/svgImageScene.js';
import { ContentWriter, PageTags, type PageEnv, type RasterizeOps } from './pdfContent.js';
import { fontkitForPdf } from './pdfFontkit.js';
import { matrixOperands, normalHex, num, type Rect } from './pdfGeometry.js';
import { PageResources, PdfAssets, type Ink } from './pdfResources.js';
import { readingOrder } from './readingOrder.js';

import type { PDFArray, PDFRef } from 'pdf-lib';
import type { FontFileSet } from '../fonts/fontFiles.js';
import type { BoxPt } from '../printPdf.js';
import type { ExportReport, ExportScene, FontSpec, Matrix } from '../scene/types.js';

/** `#rrggbb` (lower case) to the four ink values, 0..100. */
export type CmykMap = Readonly<Record<string, readonly [number, number, number, number]>>;

export interface WritePdfOptions {
  mode: 'digital' | 'slides' | 'print';
  /** Required for `print`: the scenes cover trim + bleed. */
  print?: { trimMm: SizeMm; bleedMm: number };
  /** The brand's print values; without it every colour is RGB. Keys are case-insensitive. */
  cmyk?: CmykMap;
  /** The brand colours (hex), for `report.rgbBrandColors`. */
  brandPalette?: readonly string[];
  /** The files of every face the scenes draw text in, by `${family}|${weight}|${style}`. */
  fonts: ReadonlyMap<string, FontFileSet>;
  title?: string;
  /**
   * The language of the text (BCP 47, e.g. `de-DE`), written as the catalog's `/Lang`. Left out
   * when not given: the package knows no default language.
   */
  lang?: string;
  /** Draws ops (page px, each with its own state) in a box of the page; see `rebaseOps`. */
  rasterize: RasterizeOps;
  /** Pixels of a raster island per page px. */
  rasterPixelRatio: number;
  /**
   * The font an SVG image inherits where it names none (chart labels). Default: the family drawn
   * most often in the scenes' own text.
   */
  defaultFont?: FontSpec;
}

export async function writePdf(
  pages: readonly ExportScene[],
  options: WritePdfOptions
): Promise<{ bytes: Uint8Array; report: ExportReport }> {
  if (options.mode === 'print' && !options.print) {
    throw new Error('writePdf: the print mode needs the trim size and the bleed of the format');
  }
  const lib = await import('pdf-lib');
  const doc = await lib.PDFDocument.create({ updateMetadata: false });
  doc.registerFontkit(fontkitForPdf(await loadFontkit()));
  if (options.title) doc.setTitle(options.title);
  const { context } = doc;
  const root = context.nextRef();
  const documentRef = context.nextRef();
  const sections: PDFRef[] = [];
  /** `ParentTree`: per page (its `/StructParents`), the structure element of each MCID. */
  const parents: (PDFRef | PDFArray)[] = [];

  const assets = new PdfAssets(lib, doc, inksOf(options.cmyk));
  const svgDefaults = svgDefaultsFor(options.fonts, options.defaultFont ?? mostUsedFont(pages));
  let report = emptyReport();

  for (const [index, scene] of pages.entries()) {
    const own = emptyReport();
    const resources = new PageResources(assets);
    const env: PageEnv = {
      assets,
      resources,
      page: index + 1,
      width: scene.width,
      height: scene.height,
      fonts: options.fonts,
      report: own,
      rasterize: options.rasterize,
      pixelRatio: options.rasterPixelRatio,
      svgDefaults,
      elementId: null,
      tags: new PageTags(),
    };
    const layout = layoutOf(scene, options);
    const content = new ContentWriter(env, layout.matrix);
    if (layout.print) {
      // Crop marks outside the bleed box, then the scene inside it: art that hangs out of the
      // canvas must not reach the margin the marks stand in.
      content.raw('/Artifact << /Type /Pagination >> BDC');
      content.raw('q');
      for (const line of layout.print.marks) content.raw(line);
      content.raw('Q');
      content.raw('EMC');
      content.raw('q');
      content.raw(layout.print.clip);
    }
    // Content is page px with y down; one transform puts it on the page.
    content.raw(`${matrixOperands(layout.matrix)} cm`);
    // One structure element per item that drew marked content: a paragraph for text, its MCIDs in
    // the order the text was drawn; a figure for a picture with alt text, one MCID.
    const tagged: {
      alt: string | null;
      actualText: string | null;
      mcids: number[];
      box: Rect | null;
    }[] = [];
    for (const item of scene.items) {
      env.elementId = item.elementId;
      if (item.alt) await content.figure(item.ops);
      else await content.ops(item.ops);
      const { mcids, actualText } = env.tags!.take();
      if (mcids.length > 0) {
        tagged.push({ alt: item.alt || null, actualText, mcids, box: itemBounds(item) });
      }
    }
    if (layout.print) content.raw('Q');

    const page = doc.addPage([layout.width, layout.height]);
    if (layout.print) {
      const { bleedBox, trimBox } = layout.print;
      page.setBleedBox(bleedBox.x, bleedBox.y, bleedBox.width, bleedBox.height);
      page.setTrimBox(trimBox.x, trimBox.y, trimBox.width, trimBox.height);
    }
    // Structure: `/Sect` for the page, a `/P` or `/Figure` for each tagged item; the parent tree
    // maps an MCID of the page back to its element.
    const section = context.nextRef();
    // In reading order, not drawing order: the MCIDs stay where they were drawn.
    const read = readingOrder(tagged.map(({ box }) => box)).map((at) => tagged[at]!);
    const elements = read.map(({ alt, actualText, mcids }) => {
      const element = context.obj({
        Type: 'StructElem',
        S: alt === null ? 'P' : 'Figure',
        P: section,
        Pg: page.ref,
        K: mcids.length === 1 ? mcids[0]! : mcids,
      });
      // UTF-16BE with a BOM, in hex: any text (umlauts, parentheses, backslashes) as it is.
      if (alt !== null) element.set(lib.PDFName.of('Alt'), lib.PDFHexString.fromText(alt));
      // Text drawn as a picture or outlines: the paragraph's words, read in place of its content.
      else if (actualText !== null) {
        element.set(lib.PDFName.of('ActualText'), lib.PDFHexString.fromText(actualText));
      }
      return context.register(element);
    });
    context.assign(
      section,
      context.obj({ Type: 'StructElem', S: 'Sect', P: documentRef, Pg: page.ref, K: elements })
    );
    sections.push(section);
    const byMcid: PDFRef[] = [];
    read.forEach(({ mcids }, at) => mcids.forEach((mcid) => (byMcid[mcid] = elements[at]!)));
    parents.push(context.obj(byMcid));
    page.node.set(lib.PDFName.of('StructParents'), lib.PDFNumber.of(index));
    page.node.set(lib.PDFName.of('Tabs'), lib.PDFName.of('S'));
    page.node.set(lib.PDFName.of('Resources'), resources.ref);
    page.node.set(
      lib.PDFName.of('Contents'),
      doc.context.register(doc.context.flateStream(content.text()))
    );
    report = mergeReports(mergeReports(report, scene.report), own);
  }

  // The brand colours that ended up RGB: all of them in a pack without a map, the unmapped ones
  // in a pack with one.
  const palette = new Set(
    (options.brandPalette ?? []).flatMap((colour) => normalHex(colour) ?? [])
  );
  report = mergeReports(report, {
    ...emptyReport(),
    rgbBrandColors: [...assets.rgbHexes].filter((hex) => palette.has(hex)),
  });
  report.rgbBrandColors.sort();

  const parentTree = context.register(
    context.obj({ Nums: parents.flatMap((entry, key) => [key, entry]) })
  );
  context.assign(
    documentRef,
    context.obj({ Type: 'StructElem', S: 'Document', P: root, K: sections })
  );
  context.assign(
    root,
    context.obj({
      Type: 'StructTreeRoot',
      K: documentRef,
      ParentTree: parentTree,
      ParentTreeNextKey: pages.length,
    })
  );
  doc.catalog.set(lib.PDFName.of('StructTreeRoot'), root);
  doc.catalog.set(lib.PDFName.of('MarkInfo'), context.obj({ Marked: true }));
  if (options.lang) doc.catalog.set(lib.PDFName.of('Lang'), lib.PDFString.of(options.lang));
  if (options.title) {
    doc.catalog.set(lib.PDFName.of('ViewerPreferences'), context.obj({ DisplayDocTitle: true }));
    // Uncompressed, so a validator (and anyone else) can read it.
    const metadata = lib.PDFRawStream.of(
      context.obj({ Type: 'Metadata', Subtype: 'XML' }),
      new TextEncoder().encode(pdfUaXmp(options.title))
    );
    doc.catalog.set(lib.PDFName.of('Metadata'), context.register(metadata));
  }

  // Object streams would hide the dictionaries from anyone who looks into the file.
  return { bytes: await doc.save({ useObjectStreams: false }), report };
}

// ---------------------------------------------------------------------------------------------
// Metadata

const escapeXml = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[char]};`);

/**
 * The XMP packet of a PDF/UA-1 file: the identification (`pdfuaid:part`) and the title, which has
 * to match the info dictionary's `/Title`. No dates and no tool name: same input, same bytes.
 */
function pdfUaXmp(title: string): string {
  return [
    '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about=""',
    ' xmlns:dc="http://purl.org/dc/elements/1.1/"',
    ' xmlns:pdfuaid="http://www.aiim.org/pdfua/ns/id/">',
    '<pdfuaid:part>1</pdfuaid:part>',
    `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(title)}</rdf:li></rdf:Alt></dc:title>`,
    '</rdf:Description>',
    '</rdf:RDF>',
    '</x:xmpmeta>',
    '<?xpacket end="w"?>',
  ].join('\n');
}

// ---------------------------------------------------------------------------------------------
// Pages

interface PageLayout {
  /** The page in pt. */
  width: number;
  height: number;
  /** Scene px (y down) to page space (pt, y up). */
  matrix: Matrix;
  /** Print only: the boxes, the clip to the bleed box and the crop marks, as operators. */
  print: {
    bleedBox: BoxPt;
    trimBox: BoxPt;
    clip: string;
    marks: string[];
  } | null;
}

function layoutOf(scene: ExportScene, options: WritePdfOptions): PageLayout {
  if (options.mode === 'slides') {
    const { width, height } = SLIDE_PDF_PAGE_PT;
    return {
      width,
      height,
      matrix: [width / scene.width, 0, 0, -height / scene.height, 0, height],
      print: null,
    };
  }
  if (options.mode === 'print') {
    const { trimMm, bleedMm } = options.print!;
    const { mediaBox, bleedBox, trimBox } = pdfPageGeometry({ trimMm, bleedMm });
    return {
      width: mediaBox.width,
      height: mediaBox.height,
      matrix: [
        bleedBox.width / scene.width,
        0,
        0,
        -bleedBox.height / scene.height,
        bleedBox.x,
        bleedBox.y + bleedBox.height,
      ],
      print: {
        bleedBox,
        trimBox,
        clip: `${num(bleedBox.x)} ${num(bleedBox.y)} ${num(bleedBox.width)} ${num(bleedBox.height)} re W n`,
        // 100 % K: a registration colour, never mixed from the brand's inks.
        marks: [
          '0 0 0 1 K',
          `${num(MARK_STROKE_PT)} w`,
          ...cropMarkLines({ trimMm, bleedMm }).map(
            ({ start, end }) => `${num(start.x)} ${num(start.y)} m ${num(end.x)} ${num(end.y)} l S`
          ),
        ],
      },
    };
  }
  return {
    width: scene.width,
    height: scene.height,
    matrix: [1, 0, 0, -1, 0, scene.height],
    print: null,
  };
}

// ---------------------------------------------------------------------------------------------
// Colour

/**
 * The map by lower-case `#rrggbb`, in 0..1 (`#FFF` and `#0F3A52` both match what a scene paints).
 * An entry whose key is no hex colour, or whose value is not four numbers, is left out: its colour
 * would silently stay RGB, so the entries are named in one warning.
 */
function inksOf(map: CmykMap | undefined): Map<string, Ink> {
  const inks = new Map<string, Ink>();
  const unusable: string[] = [];
  for (const [key, values] of Object.entries(map ?? {})) {
    const hex = normalHex(key);
    if (!hex || values.length !== 4 || !values.every(Number.isFinite)) {
      unusable.push(key);
      continue;
    }
    const [c, m, y, k] = values.map((value) => Math.min(100, Math.max(0, value)) / 100);
    inks.set(hex, [c!, m!, y!, k!]);
  }
  if (unusable.length > 0) {
    console.warn(
      `[writePdf] CMYK entries left out, those colours stay RGB: ${unusable.join(', ')}`
    );
  }
  return inks;
}
