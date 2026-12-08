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
 * alt text: the model has none, and a made-up one is worse than a declared absence.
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

/**
 * Marks the shapes and pictures whose names are in `decorative` as decoration, and takes the file
 * name pptxgenjs writes as `descr` of every picture (`preencoded.png`) away: it would be read out
 * as the picture's description. The objects are found by `name`, which is the element id.
 */
export function markDecorative(xml: string, decorative: ReadonlySet<string>): string {
  return xml
    .replace(/<p:nvPicPr><p:cNvPr\b[^>]*>/g, (open) => open.replace(/ descr="[^"]*"/, ''))
    .replace(
      /<p:cNvPr\b([^>]*?)(\/>|>([\s\S]*?)<\/p:cNvPr>)/g,
      (whole, attrs: string, _end, inner) => {
        const name = /\bname="([^"]*)"/.exec(attrs)?.[1];
        if (name === undefined || !decorative.has(unescapeXml(name))) return whole;
        const head = attrs.replace(/\/$/, '');
        return `<p:cNvPr${head}>${(inner as string | undefined) ?? ''}${DECORATIVE_EXT}</p:cNvPr>`;
      }
    );
}

function repairSlides(data: ArrayBuffer, decorative: readonly ReadonlySet<string>[]): Uint8Array {
  const files = unzipSync(new Uint8Array(data));
  for (const [path, bytes] of Object.entries(files)) {
    const slide = SLIDE_XML.exec(path);
    if (!slide) continue;
    const names = decorative[Number(slide[1]) - 1] ?? new Set<string>();
    files[path] = strToU8(markDecorative(dropRepeatedParagraphProps(strFromU8(bytes)), names));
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

  const rasterInto = async (slide: Slide, request: PptxRasterRequest, slideIndex: number) => {
    // Erst als SVG: dieselbe Box wie beim PNG, nur das Bildformat ist ein anderes.
    if (DECORATIVE_RASTER.has(request.reason)) decorative[slideIndex]?.add(request.elementId);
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

  /** Per slide, the element ids that are decoration. */
  const decorative: Set<string>[] = [];
  for (const [slideIndex, slideModel] of model.slides.entries()) {
    const slide = pres.addSlide();
    const decor = new Set<string>();
    decorative.push(decor);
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
            decor.add(item.id);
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
    blob: new Blob([repairSlides(data, decorative) as BlobPart], { type: PPTX_MIME_TYPE }),
    skipped,
  };
}
