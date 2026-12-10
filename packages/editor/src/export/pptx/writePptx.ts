// SPDX-License-Identifier: AGPL-3.0-only
/**
 * PPTX-Modell → .pptx mit pptxgenjs. Was das Modell nativ beschreibt, wird ein
 * bearbeitbares PowerPoint-Objekt; jede Raster-Anfrage holt der Aufrufer als
 * PNG vom Stage (`rasterize`). Bilder lädt der Aufrufer (`loadImage`), weil
 * nur er an die Quellen kommt; ein Bild, das nicht lädt, wird gerastert.
 * pptxgenjs kommt erst hier per dynamischem `import()`, über `#pptxgenjs`: in der
 * Entwicklung das npm-Paket, im veröffentlichten Paket der Browser-Build aus
 * `dist/vendor` (`scripts/bundle-pptxgen.mjs`, #133). pptxgenjs selbst lädt die
 * Node-Module fs und https (mit `node:`-Präfix) per `import()`, und webpack bricht daran ab.
 */

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

import {
  parseColor,
  pptxRotation,
  pptxUnits,
  transparencyOf,
  type PptxUnits,
} from './pptxUnits.js';
import { svgDataUrl } from './svgPicture.js';
import { escapeXml } from '../svg/xml.js';
import { shadowProps, textBoxOptions, textRuns } from './writeText.js';

import type {
  PptxBox,
  PptxChartItem,
  PptxDeckModel,
  PptxImageItem,
  PptxRasterRequest,
  PptxShapeItem,
} from './types.js';
import type PptxGenJS from '#pptxgenjs';

export const PPTX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';

/** Ein gerastertes Element: PNG plus seine achsparallele Box in Seiten-px (Drehung im Bild). */
export interface PptxRasterImage {
  dataUrl: string;
  box: PptxBox;
}

/**
 * Ein Element als SVG-Bild: das Markup plus seine achsparallele Box in Seiten-px (Drehung im Bild).
 * pptxgenjs legt dazu das PNG-Vorschaubild an, das ältere Programme statt des SVG zeigen.
 */
export interface PptxVectorImage {
  svg: string;
  box: PptxBox;
}

/** Ein geladenes Bild: PNG/JPEG als Data-URL plus Eigenmaße (für den Zuschnitt). */
export interface PptxLoadedImage {
  dataUrl: string;
  width: number;
  height: number;
}

export interface WritePptxDeps {
  /** `null` oder Fehler: Knoten nicht gefunden oder nicht lesbar — das Element fehlt dann. */
  rasterize: (request: PptxRasterRequest, slideIndex: number) => Promise<PptxRasterImage | null>;
  /**
   * Das Element als SVG statt als PNG, oder `null` (oder Fehler): dann kommt `rasterize` dran.
   * Gefragt wird zuerst; ohne diese Abhängigkeit bleibt es bei PNG.
   */
  vectorize?: (request: PptxRasterRequest, slideIndex: number) => Promise<PptxVectorImage | null>;
  /**
   * The words a raster shows, read from the stage, for a raster whose model has none (`alt`): an
   * asset, a chart or a host kind with text. `null` (or an error): nothing to read out.
   */
  describe?: (request: PptxRasterRequest, slideIndex: number) => Promise<string | null>;
  /** `null`: Quelle nicht ladbar — das Bild wird dann gerastert. */
  loadImage: (src: string) => Promise<PptxLoadedImage | null>;
  onProgress?: (done: number, total: number) => void;
  title?: string;
}

export interface WritePptxResult {
  blob: Blob;
  /** Raster-Anfragen ohne Bild (kein Knoten, nicht lesbar), als `<folie>:<elementId>`. */
  skipped: string[];
}

type Slide = PptxGenJS.Slide;

function addShape(slide: Slide, item: PptxShapeItem, units: PptxUnits) {
  const fill = parseColor(item.fill);
  const alpha = (fill?.alpha ?? 1) * item.opacity;
  const shadow = item.shadow ? shadowProps(item.shadow, units) : null;
  slide.addShape(item.shape, {
    x: units.inch(item.box.x),
    y: units.inch(item.box.y),
    w: units.inch(item.box.width),
    h: units.inch(item.box.height),
    fill: fill
      ? { color: fill.hex, ...(alpha < 1 ? { transparency: transparencyOf(alpha) } : {}) }
      : { type: 'none' },
    line: { type: 'none' },
    ...(item.rectRadius !== null ? { rectRadius: units.inch(item.rectRadius) } : {}),
    ...(pptxRotation(item.rotation) ? { rotate: pptxRotation(item.rotation) } : {}),
    ...(shadow ? { shadow } : {}),
    objectName: item.id,
  });
}

function addImage(slide: Slide, item: PptxImageItem, image: PptxLoadedImage, units: PptxUnits) {
  const x = units.inch(item.box.x);
  const y = units.inch(item.box.y);
  const w = units.inch(item.box.width);
  const h = units.inch(item.box.height);
  const common = {
    data: image.dataUrl,
    x,
    y,
    ...(pptxRotation(item.rotation) ? { rotate: pptxRotation(item.rotation) } : {}),
    ...(item.rounding ? { rounding: true } : {}),
    ...(item.opacity < 1 ? { transparency: transparencyOf(item.opacity) } : {}),
    objectName: item.id,
  };
  if (item.fit === 'cover' && image.width > 0 && image.height > 0) {
    // pptxgenjs schneidet nach dem Seitenverhältnis von w/h zu; die Box steht in `sizing`.
    slide.addImage({
      ...common,
      w,
      h: (w * image.height) / image.width,
      sizing: { type: 'cover', w, h },
    });
    return;
  }
  slide.addImage({ ...common, w, h });
}

function addRaster(slide: Slide, image: PptxRasterImage, id: string, units: PptxUnits) {
  slide.addImage({
    data: image.dataUrl,
    x: units.inch(image.box.x),
    y: units.inch(image.box.y),
    w: units.inch(image.box.width),
    h: units.inch(image.box.height),
    objectName: id,
  });
}

const CHART_TYPES = {
  bar: 'bar',
  line: 'line',
  area: 'area',
  pie: 'pie',
  doughnut: 'doughnut',
} as const satisfies Record<PptxChartItem['chartType'], PptxGenJS.CHART_NAME>;

/** Zahlenformat mit Einheit als Literal, z. B. `General" %"`. */
const unitFormat = (unit: string) => `General" ${unit.replace(/["\\]/g, '')}"`;

function addChart(slide: Slide, item: PptxChartItem, units: PptxUnits) {
  const colors = item.colors.flatMap((c) => parseColor(c)?.hex ?? []);
  const ink = parseColor(item.textColor)?.hex;
  const inkOpts = ink
    ? {
        catAxisLabelColor: ink,
        valAxisLabelColor: ink,
        legendColor: ink,
        dataLabelColor: ink,
        titleColor: ink,
      }
    : {};
  const isRound = item.chartType === 'pie' || item.chartType === 'doughnut';
  slide.addChart(
    CHART_TYPES[item.chartType],
    item.series.map((s) => ({ name: s.name, labels: item.labels, values: s.values })),
    {
      x: units.inch(item.box.x),
      y: units.inch(item.box.y),
      w: units.inch(item.box.width),
      h: units.inch(item.box.height),
      ...(colors.length > 0 ? { chartColors: colors } : {}),
      ...inkOpts,
      ...(item.barDir ? { barDir: item.barDir } : {}),
      ...(item.title ? { showTitle: true, title: item.title } : {}),
      showLegend: item.showLegend,
      legendPos: item.legendPosition,
      showValue: item.showValues,
      // A slice carries its category name, as in the editor: found without matching colours
      // (WCAG 1.4.1).
      ...(isRound ? { showLabel: true } : {}),
      ...(item.showValues && item.unit ? { dataLabelFormatCode: unitFormat(item.unit) } : {}),
      ...(item.chartType === 'doughnut' ? { holeSize: 55 } : {}),
      ...(isRound
        ? {}
        : {
            valGridLine: item.showGrid ? { color: 'D9D9D9', size: 1 } : { style: 'none' as const },
            catGridLine: { style: 'none' as const },
          }),
      objectName: item.id,
    }
  );
}

/** Ein Diagramm, das PowerPoint nicht nativ zeigen kann: gedreht oder durchscheinend. */
const chartNeedsRaster = (item: PptxChartItem) => item.rotation !== 0 || item.opacity < 1;

const asRaster = (item: PptxImageItem | PptxChartItem): PptxRasterRequest => ({
  kind: 'raster',
  elementId: item.id,
  box: item.box,
  rotation: item.rotation,
  reason: item.kind === 'image' ? 'image-adjusted' : 'chart-unmapped',
  boxExact: true,
  ...(item.kind === 'image' && item.alt ? { alt: item.alt } : {}),
});

/**
 * pptxgenjs 4.0.1 schreibt für JEDEN Lauf eines Absatzes ein `<a:pPr>` —
 * zwischen den Läufen ist das schemawidrig, und PowerPoint „repariert" die
 * Datei dann beim Öffnen. Hier bleibt je Absatz nur das erste stehen.
 */
export function dropRepeatedParagraphProps(xml: string): string {
  return xml.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (_, inner: string) => {
    let seen = false;
    const fixed = inner.replace(/<a:pPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:pPr>)/g, (props) => {
      if (seen) return '';
      seen = true;
      return props;
    });
    return `<a:p>${fixed}</a:p>`;
  });
}

const SLIDE_XML = /^ppt\/slides\/slide(\d+)\.xml$/;

/**
 * The Office extension that tells a screen reader an object is decoration. Written instead of an
 * alt text where the model has none: a made-up one is worse than a declared absence.
 */
const DECORATIVE_EXT =
  '<a:extLst><a:ext uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}">' +
  '<adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/>' +
  '</a:ext></a:extLst>';

const unescapeXml = (value: string) =>
  value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&amp;/g, '&');

/** Per slide, by element id: what a screen reader meets on its objects. */
interface SlideAccessibility {
  /** Objects that are decoration. */
  decorative: Set<string>;
  /** Pictures that stand in for text or carry alt text: their `descr`. */
  descriptions: Map<string, string>;
}

/** A `descr` value: escaped, line breaks kept as character references (an attribute folds them). */
const descrAttribute = (text: string) =>
  escapeXml(text)
    .replace(/\r\n|\r|\n/g, '&#10;')
    .replace(/\t/g, '&#9;');

/**
 * Takes the file name pptxgenjs writes as `descr` of every picture (`preencoded.png`) away: it
 * would be read out as the picture's description. Then writes the `descr` of the objects in
 * `descriptions` and marks those in `decorative` as decoration. The objects are found by `name`,
 * which is the element id.
 */
export function markDecorative(
  xml: string,
  decorative: ReadonlySet<string>,
  descriptions: ReadonlyMap<string, string> = new Map()
): string {
  return xml
    .replace(/<p:nvPicPr><p:cNvPr\b[^>]*>/g, (open) => open.replace(/ descr="[^"]*"/, ''))
    .replace(
      /<p:cNvPr\b([^>]*?)(\/>|>([\s\S]*?)<\/p:cNvPr>)/g,
      (whole, attrs: string, _end, inner) => {
        const raw = /\bname="([^"]*)"/.exec(attrs)?.[1];
        if (raw === undefined) return whole;
        const name = unescapeXml(raw);
        const descr = descriptions.get(name);
        const head = attrs.replace(/\/$/, '');
        const body = (inner as string | undefined) ?? '';
        if (descr !== undefined) {
          const rest = head.replace(/ descr="[^"]*"/, '');
          return `<p:cNvPr${rest} descr="${descrAttribute(descr)}">${body}</p:cNvPr>`;
        }
        if (!decorative.has(name)) return whole;
        return `<p:cNvPr${head}>${body}${DECORATIVE_EXT}</p:cNvPr>`;
      }
    );
}

function repairSlides(data: ArrayBuffer, slides: readonly SlideAccessibility[]): Uint8Array {
  const files = unzipSync(new Uint8Array(data));
  for (const [path, bytes] of Object.entries(files)) {
    const slide = SLIDE_XML.exec(path);
    if (!slide) continue;
    const marks = slides[Number(slide[1]) - 1];
    files[path] = strToU8(
      markDecorative(
        dropRepeatedParagraphProps(strFromU8(bytes)),
        marks?.decorative ?? new Set(),
        marks?.descriptions
      )
    );
  }
  return zipSync(files);
}

/**
 * Rasters that stand in for a shape, a picture or an icon: decoration. What may be text, a chart
 * or something the kind does not tell stays unmarked, so a screen reader meets it.
 */
const DECORATIVE_RASTER: ReadonlySet<PptxRasterRequest['reason']> = new Set([
  'background-adjusted',
  'shape-path',
  'shape-styled',
  'shape-flipped',
  'image-adjusted',
  'icon',
  'illustration',
  'frame',
]);

export async function writePptx(
  model: PptxDeckModel,
  deps: WritePptxDeps
): Promise<WritePptxResult> {
  const { default: PptxGenJSClass } = await import('#pptxgenjs');
  const pres = new PptxGenJSClass();
  pres.layout = 'LAYOUT_WIDE';
  if (deps.title) pres.title = deps.title;
  const units = pptxUnits(model.page.width);
  const skipped: string[] = [];

  const vectorOf = async (request: PptxRasterRequest, slideIndex: number) => {
    if (!deps.vectorize) return null;
    try {
      return await deps.vectorize(request, slideIndex);
    } catch {
      return null;
    }
  };

  const describeOf = async (request: PptxRasterRequest, slideIndex: number) => {
    if (request.alt) return request.alt;
    if (!deps.describe) return null;
    try {
      const words = (await deps.describe(request, slideIndex))?.trim();
      return words ? words : null;
    } catch {
      return null;
    }
  };

  const rasterInto = async (slide: Slide, request: PptxRasterRequest, slideIndex: number) => {
    // A picture that shows words or has alt text reads them out; the rest of the shape-like
    // rasters are decoration.
    const marks = accessibility[slideIndex]!;
    const descr = await describeOf(request, slideIndex);
    if (descr) marks.descriptions.set(request.elementId, descr);
    else if (DECORATIVE_RASTER.has(request.reason)) marks.decorative.add(request.elementId);
    // Erst als SVG: dieselbe Box wie beim PNG, nur das Bildformat ist ein anderes.
    const vector = await vectorOf(request, slideIndex);
    if (vector) {
      addRaster(
        slide,
        { dataUrl: svgDataUrl(vector.svg), box: vector.box },
        request.elementId,
        units
      );
      return;
    }
    // Ein Raster, das wirft, kostet nur dieses Element, nicht den ganzen Export.
    const image = await deps.rasterize(request, slideIndex).catch(() => null);
    if (image) addRaster(slide, image, request.elementId, units);
    else skipped.push(`${slideIndex + 1}:${request.elementId}`);
  };

  const accessibility: SlideAccessibility[] = [];
  for (const [slideIndex, slideModel] of model.slides.entries()) {
    const slide = pres.addSlide();
    const marks: SlideAccessibility = { decorative: new Set(), descriptions: new Map() };
    accessibility.push(marks);
    const decor = marks.decorative;
    const background = parseColor(slideModel.background.color);
    if (background) slide.background = { color: background.hex };

    for (const item of slideModel.items) {
      switch (item.kind) {
        case 'shape':
          addShape(slide, item, units);
          decor.add(item.id);
          break;
        case 'text':
          slide.addText(textRuns(item, units), textBoxOptions(item, units));
          break;
        case 'image': {
          const image = await deps.loadImage(item.src);
          if (image) {
            addImage(slide, item, image, units);
            if (item.alt) marks.descriptions.set(item.id, item.alt);
            else decor.add(item.id);
          } else await rasterInto(slide, asRaster(item), slideIndex);
          break;
        }
        case 'chart':
          if (chartNeedsRaster(item)) await rasterInto(slide, asRaster(item), slideIndex);
          else addChart(slide, item, units);
          break;
        case 'raster':
          await rasterInto(slide, item, slideIndex);
          break;
      }
    }

    if (slideModel.notes) slide.addNotes(slideModel.notes);
    deps.onProgress?.(slideIndex + 1, model.slides.length);
  }

  if (skipped.length > 0) {
    console.warn(`[writePptx] ${skipped.length} Element(e) ohne Knoten übersprungen:`, skipped);
  }
  const data = (await pres.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
  return {
    blob: new Blob([repairSlides(data, accessibility) as BlobPart], { type: PPTX_MIME_TYPE }),
    skipped,
  };
}
