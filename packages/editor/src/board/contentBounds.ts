// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Where the content of a board is, worked out from the document and not from what was drawn: an
 * element that is culled, off screen or not drawn yet still counts. This is the one source for
 * the content bounds, the fit of the camera and the export.
 *
 * A host kind says where an instance is through `bounds` on its registration. The core's kinds
 * with a rendered box (`utils/renderedBoxes.ts`) are read through the box helpers the snapping
 * uses. A kind with neither (an icon, a text, a badge) takes the box it was last drawn at, when
 * the caller passes the drawn boxes.
 */

import {
  ELEMENT_KINDS,
  findHostInstance,
  hostElementKinds,
  kindList,
} from '../utils/elementKinds.js';
import {
  chartBox,
  frameBox,
  illustrationBox,
  shapeBox,
  userImageBox,
} from '../utils/renderedBoxes.js';
import { boxFrame, createBoxFrame, frameBounds } from '../utils/snapping.js';

import type { Rect } from './camera.js';
import type { RenderedBox } from '../hooks/useBoxSnap.js';

/** The boxes things were last drawn at, by id (the canvas store's `elementPositions`). */
export type DrawnBoxes = Readonly<Record<string, Rect>>;

type CoreBox = (data: never) => RenderedBox;

/** The core kinds whose box follows from their instance alone, by state key. */
const CORE_BOXES: Readonly<Record<string, CoreBox>> = {
  shapeInstances: shapeBox as CoreBox,
  frameInstances: frameBox as CoreBox,
  userImageInstances: userImageBox as CoreBox,
  chartInstances: chartBox as CoreBox,
  illustrationInstances: illustrationBox as CoreBox,
};

const frame = createBoxFrame();

function visibleBox(box: RenderedBox): Rect {
  boxFrame(frame, box.x, box.y, box.width, box.height, box.rotation, box.pivot);
  const { x, y, width, height } = frameBounds(frame);
  return { x, y, width, height };
}

function union(a: Rect | null, b: Rect): Rect {
  if (!a) return b;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

const valid = (r: Rect | null): r is Rect =>
  r !== null && [r.x, r.y, r.width, r.height].every(Number.isFinite);

type HostKinds = ReadonlyMap<string, ReturnType<typeof hostElementKinds>[number]>;

const hostKindsByStateKey = (): HostKinds =>
  new Map(hostElementKinds().map((kind) => [kind.stateKey, kind]));

/** Where the instance `data` of the list under `stateKey` draws; null if the document cannot say. */
function boundsOfEntry(
  state: object,
  stateKey: string,
  data: unknown,
  hosts: HostKinds
): Rect | null {
  const host = hosts.get(stateKey);
  if (host) return host.bounds?.(data as never, state) ?? null;
  const core = CORE_BOXES[stateKey];
  return core ? visibleBox(core(data as never)) : null;
}

/** Where the element `id` draws, from the document alone; null if it is absent or unknowable. */
export function stateItemBounds(state: object, id: string): Rect | null {
  const host = findHostInstance(state, id);
  if (host) {
    const box = host.kind.bounds?.(host.data as never, state) ?? null;
    return valid(box) ? box : null;
  }
  const hosts = hostKindsByStateKey();
  for (const { stateKey } of ELEMENT_KINDS) {
    const data = kindList(state, stateKey).find((e) => (e as { id?: unknown } | null)?.id === id);
    if (data === undefined) continue;
    const box = boundsOfEntry(state, stateKey, data, hosts);
    return valid(box) ? box : null;
  }
  return null;
}

/**
 * The box around everything on the board, or null for an empty board. `drawn` supplies the box of
 * an element the document cannot place (see above); without it such an element is left out.
 */
export function contentBounds(state: object, drawn?: DrawnBoxes): Rect | null {
  let result: Rect | null = null;
  const hosts = hostKindsByStateKey();
  const stateKeys = [...hosts.keys(), ...ELEMENT_KINDS.map((k) => k.stateKey)];
  for (const stateKey of stateKeys) {
    for (const data of kindList(state, stateKey)) {
      // Icons are listed as bare ids; they have no document box.
      const id = typeof data === 'string' ? data : (data as { id?: string } | null)?.id;
      let box = typeof data === 'string' ? null : boundsOfEntry(state, stateKey, data, hosts);
      if (!valid(box) && id !== undefined) box = drawn?.[id] ?? null;
      if (valid(box)) result = union(result, box);
    }
  }
  return result;
}
