// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Resize a design (Canva's "Resize"): a page state laid out for one canvas size becomes the same
 * design on another. One uniform factor `min(wTo / wFrom, hTo / hFrom)` keeps every element's
 * shape; the scaled content is centred on the new canvas. A photo that filled the old canvas
 * (a full-bleed image, a template background) is the exception: it fills the new one again.
 *
 * A pure function of its arguments: nothing is mutated, a state without anything to scale comes
 * back as it is. The per-kind rules are in `CORE_SCALERS`, typed over `ELEMENT_KINDS` so a core
 * kind without a rule does not compile; a host kind brings its own through
 * `ElementKindRegistration.scale` or gets `scaleHostInstance`.
 */
import type { IconState } from '@ggraphic/core';

import {
  ELEMENT_KINDS,
  hostElementKinds,
  kindList,
  type CoreElementKindName,
} from '../utils/elementKinds.js';

import type { AdditionalText } from '../configs/types.js';
import type { AssetInstance } from '../utils/canvasAssets.js';
import type { ChartInstance } from '../utils/chartTypes.js';
import type { CircleBadgeInstance } from '../utils/circleBadgeUtils.js';
import type { FrameInstance } from '../utils/frameUtils.js';
import type { IllustrationInstance } from '../utils/illustrations/types.js';
import type { PillBadgeInstance } from '../utils/pillBadgeUtils.js';
import type { ShapeInstance } from '../utils/shapes.js';
import type { UserImageInstance } from '../utils/userImageUtils.js';

/** A canvas size in canvas px; a `CanvasFormat` is one. */
export interface ResizeSize {
  width: number;
  height: number;
}

/** How one design maps onto another canvas size. */
export interface ResizeScale {
  /** The uniform factor: `min(wTo / wFrom, hTo / hFrom)`. */
  factor: number;
  /** Where the scaled design starts on the new canvas: `(to − from · factor) / 2`. */
  offsetX: number;
  offsetY: number;
  /** For values stored as a share of the canvas width: multiply the share by this. */
  canvasShare: number;
  from: ResizeSize;
  to: ResizeSize;
}

export function resizeScale(from: ResizeSize, to: ResizeSize): ResizeScale {
  for (const size of [from, to]) {
    if (!(size.width > 0 && size.height > 0) || !Number.isFinite(size.width + size.height)) {
      throw new RangeError(`Cannot resize between canvas sizes ${size.width} × ${size.height}`);
    }
  }
  const factor = Math.min(to.width / from.width, to.height / from.height);
  return {
    factor,
    offsetX: (to.width - from.width * factor) / 2,
    offsetY: (to.height - from.height * factor) / 2,
    canvasShare: (from.width * factor) / to.width,
    from,
    to,
  };
}

type Item = Record<string, unknown>;

/** `item` with the numeric `keys` it has multiplied by `by`. */
function times<T extends object>(item: T, keys: readonly string[], by: number): T {
  const out = { ...item } as Item;
  for (const key of keys) {
    const value = out[key];
    if (typeof value === 'number') out[key] = value * by;
  }
  return out as T;
}

/** `item` with its position moved onto the new canvas. */
function placed<T extends { x: number; y: number }>(item: T, c: ResizeScale): T {
  return { ...item, x: c.offsetX + item.x * c.factor, y: c.offsetY + item.y * c.factor };
}

/** A corner radius is one number or one per corner. */
function radius<T extends { cornerRadius?: number | number[] }>(item: T, factor: number): T {
  const r = item.cornerRadius;
  if (typeof r === 'number') return { ...item, cornerRadius: r * factor };
  if (Array.isArray(r)) return { ...item, cornerRadius: r.map((v) => v * factor) };
  return item;
}

function dashed<T extends object>(item: T, key: string, factor: number): T {
  const value = (item as Item)[key];
  return Array.isArray(value) ? { ...item, [key]: value.map((v: number) => v * factor) } : item;
}

/** Fills the whole old canvas, unrotated: a background rather than a picture on the page. */
function isFullBleed(item: UserImageInstance, from: ResizeSize): boolean {
  return (
    Math.abs(item.rotation) < 0.01 &&
    Math.abs(item.x) <= 1 &&
    Math.abs(item.y) <= 1 &&
    item.width >= from.width - 1 &&
    item.height >= from.height - 1
  );
}

/** What each core kind's instance becomes; one entry per kind in `ELEMENT_KINDS`. */
interface CoreInstances {
  icon: IconState;
  shape: ShapeInstance;
  frame: FrameInstance;
  'additional-text': AdditionalText;
  illustration: IllustrationInstance;
  asset: AssetInstance;
  'circle-badge': CircleBadgeInstance;
  'pill-badge': PillBadgeInstance;
  'user-image': UserImageInstance;
  chart: ChartInstance;
}

type CoreScalers = {
  [K in CoreElementKindName]: (item: CoreInstances[K], c: ResizeScale) => CoreInstances[K];
};

/** Instances sized by their own `scale` grow with it. */
const scaleBased = <T extends { x: number; y: number; scale: number }>(
  item: T,
  c: ResizeScale
): T => ({ ...placed(item, c), scale: item.scale * c.factor });

const CORE_SCALERS = {
  icon: (item, c) => scaleBased(item, c),
  illustration: (item, c) => scaleBased(item, c),
  asset: (item, c) => scaleBased(item, c),
  'circle-badge': (item, c) => scaleBased(item, c),
  'pill-badge': (item, c) => scaleBased(item, c),
  chart: (item, c) => scaleBased(item, c),
  shape: (item, c) => {
    const grown = times(
      placed(item, c),
      [
        'width',
        'height',
        'strokeWidth',
        'shadowBlur',
        'shadowOffsetX',
        'shadowOffsetY',
        'ringWidth',
        'textGrowth',
        'tailSize',
      ],
      c.factor
    );
    return radius(
      dashed(times(grown, ['notch', 'patternSpacing'], c.canvasShare), 'dash', c.factor),
      c.factor
    );
  },
  frame: (item, c) =>
    radius(
      dashed(
        times(
          placed(item, c),
          [
            'width',
            'height',
            'borderWidth',
            'shadowBlur',
            'shadowOffsetX',
            'shadowOffsetY',
            'imageOffsetX',
            'imageOffsetY',
          ],
          c.factor
        ),
        'borderDash',
        c.factor
      ),
      c.factor
    ),
  'additional-text': (item, c) => {
    const grown = times(
      placed(item, c),
      [
        'width',
        'fontSize',
        'maxFontSize',
        'letterSpacing',
        'strokeWidth',
        'shadowBlur',
        'shadowOffsetX',
        'shadowOffsetY',
      ],
      c.factor
    );
    return grown.marker
      ? { ...grown, marker: times(grown.marker, ['padX', 'padY'], c.factor) }
      : grown;
  },
  'user-image': (item, c) => {
    if (isFullBleed(item, c.from)) {
      // Cover-fill: the frame is the new canvas and the photo is cropped to it.
      return { ...item, x: 0, y: 0, width: c.to.width, height: c.to.height, fit: 'cover' };
    }
    return radius(
      times(
        times(
          placed(item, c),
          ['width', 'height', 'blur', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY'],
          c.factor
        ),
        ['notch'],
        c.canvasShare
      ),
      c.factor
    );
  },
} satisfies CoreScalers;

/**
 * The default for a host kind without its own `scale`: the numeric fields every
 * placed thing has move or grow with the design.
 */
export function scaleHostInstance<T extends object>(item: T, c: ResizeScale): T {
  const moved = { ...item } as Item;
  if (typeof moved.x === 'number') moved.x = c.offsetX + moved.x * c.factor;
  if (typeof moved.y === 'number') moved.y = c.offsetY + moved.y * c.factor;
  return times(
    moved,
    ['width', 'height', 'fontSize', 'strokeWidth', 'cornerRadius'],
    c.factor
  ) as T;
}

/** The image background of a template: its offset follows the slot, so the photo keeps covering it. */
function resizeBackground(state: Item, c: ResizeScale): Item {
  const offset = state.imageOffset;
  if (typeof state.currentImageSrc !== 'string' || typeof offset !== 'object' || offset === null) {
    return {};
  }
  const { x, y } = offset as { x?: unknown; y?: unknown };
  if (typeof x !== 'number' || typeof y !== 'number') return {};
  return {
    imageOffset: { x: (x * c.to.width) / c.from.width, y: (y * c.to.height) / c.from.height },
  };
}

/**
 * `state` (one page's canvas state) laid out for `to` instead of `from`. Throws on a size that is
 * not a positive number.
 */
export function resizePageState(
  state: Record<string, unknown>,
  from: ResizeSize,
  to: ResizeSize
): Record<string, unknown> {
  const c = resizeScale(from, to);
  const patch: Item = {};

  for (const { kind, stateKey } of ELEMENT_KINDS) {
    if (kind === 'icon') {
      const icons = state['iconStates'];
      if (typeof icons === 'object' && icons !== null && !Array.isArray(icons)) {
        patch['iconStates'] = Object.fromEntries(
          Object.entries(icons).map(([id, icon]) => [id, CORE_SCALERS.icon(icon as IconState, c)])
        );
      }
      continue;
    }
    const list = kindList(state, stateKey);
    if (list.length === 0) continue;
    const scale = CORE_SCALERS[kind] as (item: unknown, c: ResizeScale) => unknown;
    patch[stateKey] = list.map((item) => scale(item, c));
  }

  for (const kind of hostElementKinds()) {
    const list = kindList(state, kind.stateKey);
    if (list.length === 0) continue;
    const scale = (kind.scale ?? scaleHostInstance) as (item: unknown, c: ResizeScale) => unknown;
    patch[kind.stateKey] = list.map((item) => scale(item, c));
  }

  Object.assign(patch, resizeBackground(state, c));
  for (const key of ['customPrimaryFontSize', 'customSecondaryFontSize']) {
    if (typeof state[key] === 'number') patch[key] = (state[key] as number) * c.factor;
  }

  return Object.keys(patch).length === 0 ? state : { ...state, ...patch };
}
