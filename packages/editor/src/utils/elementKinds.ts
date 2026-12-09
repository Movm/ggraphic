// SPDX-License-Identifier: AGPL-3.0-only
import { registerStateKeyMigrations, type StateKeyMigration } from '@ggraphic/schema';

import type {
  CanvasItem,
  HostElementData,
  HostElementKindName,
  HostElementPayload,
  HostElementStateKey,
} from './canvasItem.js';
import type { InsertOffset } from './duplicateElement.js';
import type { OrientationPatch } from './orientElement.js';
import type { CanvasAiCleanPatch } from '../ai/applyOperation.js';
import type { PptxBox, PptxItem } from '../export/pptx/types.js';
import type {
  HostCanvasActions,
  OptionalCanvasActions,
} from '../hooks/useCanvasElementHandlers.js';
import type { FloatingModuleState } from '../hooks/useFloatingModuleState.js';
import type { Rect } from './coverFit.js';
import type { ResizeScale } from '../resize/resizePageState.js';

/** The element kinds a canvas holds beside the config's own elements, the host's included. */
export type ElementKindName = Exclude<CanvasItem['type'], 'element'>;
type KindName = ElementKindName;

/** One placed instance of a kind, as the render list carries it. */
export type KindItem = Exclude<CanvasItem, { type: 'element' }>;

export interface ElementKindDef {
  kind: KindName;
  /** Where the kind lives in the canvas state; F0, stored in canvases and templates. */
  stateKey: string;
  /**
   * The action that deletes one by id. `null` for icons: their ids are listed
   * in `selectedIcons`, and deleting one switches it off (`toggleIcon`).
   */
  remove: Extract<keyof OptionalCanvasActions, `remove${string}`> | null;
}

/**
 * The core's element kinds, in the order they stack after the config's own
 * elements and the host's kinds (`registerElementKind`). A new kind is added here: `buildCanvasItems`,
 * `findElementRemover` and `findKindItem` follow, the per-kind tables
 * (`KIND_RENDERERS`, the floating modules, the orientation doors, the
 * duplicate specs) fail to compile until they name it, and a test holds
 * `CARRIED_INSTANCE_KEYS` to it, so a re-seed cannot drop the kind's state.
 */
export const ELEMENT_KINDS = [
  { kind: 'icon', stateKey: 'selectedIcons', remove: null },
  { kind: 'shape', stateKey: 'shapeInstances', remove: 'removeShape' },
  { kind: 'frame', stateKey: 'frameInstances', remove: 'removeFrame' },
  { kind: 'additional-text', stateKey: 'additionalTexts', remove: 'removeAdditionalText' },
  { kind: 'illustration', stateKey: 'illustrationInstances', remove: 'removeIllustration' },
  { kind: 'asset', stateKey: 'assetInstances', remove: 'removeAsset' },
  { kind: 'circle-badge', stateKey: 'circleBadgeInstances', remove: 'removeCircleBadge' },
  { kind: 'pill-badge', stateKey: 'pillBadgeInstances', remove: 'removePillBadge' },
  { kind: 'user-image', stateKey: 'userImageInstances', remove: 'removeUserImage' },
  { kind: 'chart', stateKey: 'chartInstances', remove: 'removeChart' },
] as const satisfies readonly ElementKindDef[];

/** The core's own kinds: every per-kind table of the core is keyed by these. */
export type CoreElementKindName = (typeof ELEMENT_KINDS)[number]['kind'];

const CORE_KINDS: ReadonlySet<string> = new Set(ELEMENT_KINDS.map((k) => k.kind));

/** Is `kind` one of the core's own kinds? */
export function isCoreElementKind(kind: string): kind is CoreElementKindName {
  return CORE_KINDS.has(kind);
}

// ============================================================================
// HOST KINDS
// ============================================================================

/**
 * The name of one of the host's actions (`HostCanvasActions`): a registration
 * names only actions the host declared, so a misspelt one does not compile.
 */
export type HostActionName = Extract<keyof HostCanvasActions, string>;

/** A host kind's patch to its own instance, written through its update action. */
type KindPatch = Record<string, unknown>;

/**
 * What the editor does with one host element kind — its one registration.
 * The kind's type side (`stateKey`, `data`, `payload`) is the host's entry in
 * `HostElementKinds` (`canvasItem.ts`); its renderer comes through
 * `registerKindRenderers`, because drawing pulls Konva and this registration
 * must not.
 *
 * A host kind lives as a list of `{ id, … }` under `stateKey`. It stacks
 * after the config's own elements and before the core's kinds, in the order
 * the host registered it. Every hook is optional except the ones that make a
 * kind a kind; a missing hook means the editor does not offer that (no copy,
 * no rotation, no arrow-key move, no toolbar, no AI line, no PPTX item).
 * Methods, not function properties: one registry holds every host kind.
 */
export interface ElementKindRegistration<K extends HostElementKindName = HostElementKindName> {
  kind: K;
  /** Where the list lives in the canvas state; stored in canvases and templates. */
  stateKey: HostElementStateKey<K>;
  /**
   * The config's actions the kind changes through, by name: `update(id, patch)`
   * and `remove(id)`. A config without them cannot change the kind.
   */
  actions: { update: HostActionName; remove: HostActionName };
  /**
   * The config's action an Elemente tile or a drop adds the kind with, and its
   * arguments for the tile's `payload`; the drop appends its placement.
   */
  add?: {
    action: HostActionName;
    args(payload: HostElementPayload<K>): readonly unknown[];
  };
  /**
   * The ids of this kind's own instances that cannot outlive the elements in `removed` (a
   * connector bound to one of them). Asked once before the editor's delete door removes a
   * selection, which removes them in the same history step. Only direct dependents; ids already
   * in `removed` are ignored.
   */
  dependents?(state: object, removed: ReadonlySet<string>): readonly string[];
  /**
   * `'back'`: instances are drawn behind every element of the other kinds (a backdrop such as a
   * board section). Every insert honours it (an action, Duplizieren, Einfügen): a new one goes
   * above the instances of back kinds already at the back and below everything else.
   */
  layer?: 'back';
  /**
   * Where one instance draws, in canvas units, worked out from the document alone (no drawn node
   * is asked): what a board's content bounds, fit and export read, so an instance that is culled
   * or not drawn yet still counts. `state` is the page state, for a kind whose box depends on other
   * elements (a connector between two). `null`: unknown; the drawn box is used then.
   */
  bounds?(data: HostElementData<K>, state: object): Rect | null;
  /**
   * The page actions of the kind, merged into a board's actions (`actions.update`, `actions.remove`
   * and the one `add` names). Same arguments as a page config's `createActions`, over the page
   * state. Without it a board gives the kind a plain `update` (merge a patch by id) and `remove`
   * (drop by id and from the layer order) over its `stateKey` list, which is all a kind that
   * is added by a tool needs.
   */
  createActions?(
    getState: () => Record<string, unknown>,
    setState: (
      partial:
        Record<string, unknown> | ((prev: Record<string, unknown>) => Record<string, unknown>)
    ) => void,
    saveToHistory: (state: Record<string, unknown>) => void,
    debouncedSaveToHistory: (state: Record<string, unknown>) => void
  ): Record<string, (...args: never[]) => unknown>;
  /** The kind's name in the layer list and the selection label. */
  name(): string;
  /** The content its layer-list name shows after the kind name (`Text: …`). */
  layerContent?(data: HostElementData<K>): string;
  /** A copy with `id`, moved by `offset` (Duplizieren, Einfügen). */
  duplicate?(data: HostElementData<K>, id: string, offset: InsertOffset): HostElementData<K>;
  /** The update patch for a rotation (around its centre) or a move by `translate`. */
  orient?(patch: OrientationPatch, data: HostElementData<K>): KindPatch;
  /** The update patch for an arrow-key move by `delta`. */
  nudge?(data: HostElementData<K>, delta: { x: number; y: number }): KindPatch;
  /**
   * The floating toolbar's values; its module is named after the kind. Only
   * the opacity control writes back, through `actions.update`.
   */
  floating?(data: HostElementData<K>): Omit<FloatingModuleState['data'], 'id'>;
  /** „Text bearbeiten“ (F2) opens the kind's own text editor (`textEditorOpeners`). */
  editableText?: true;
  /** The kind's line in the AI's element list, before the layer position. */
  describe?(data: HostElementData<K>): string;
  /** Which AI `update-element` fields the kind takes, and its update patch for them. */
  aiUpdate?: {
    fields: readonly (keyof CanvasAiCleanPatch)[];
    patch(patch: Partial<CanvasAiCleanPatch>, data: HostElementData<K>): KindPatch;
  };
  /**
   * The instance laid out for another canvas size (Größe ändern, `resizePageState`): `scale`
   * says how the design maps onto the new canvas. Without it `scaleHostInstance` applies: x and y
   * move, and width, height, fontSize, strokeWidth and cornerRadius grow with the design.
   */
  scale?(data: HostElementData<K>, scale: ResizeScale): HostElementData<K>;
  /** The kind on a PPTX slide; without it the list counts as an unknown key. */
  pptx?(data: HostElementData<K>, page: PptxBox): PptxItem | PptxItem[];
  /** Page-state keys the kind's templates keep beside the list; the page persists them. */
  pageStateKeys?: readonly string[];
  /** Page-state keys the layout of the kind's templates reads; a change recomputes it. */
  layoutStateKeys?: readonly string[];
  /**
   * The list's stored-format steps, `from: 1` onwards: each lifts the list
   * under `stateKey` one version on load (`migrateDocument`). Pure,
   * deterministic and idempotent. Without steps the list is at version 1,
   * and a document carrying a newer one opens read-only.
   */
  migrations?: readonly StateKeyMigration[];
}

const hostKinds = new Map<string, ElementKindRegistration>();
let hostKindsVersion = 0;

/**
 * Registers a host element kind, once at startup before the first render,
 * next to the asset catalogue. Registering the same kind again replaces it.
 *
 * Also registers the kind's document migrations, so it must run before the
 * first document load (`migrateDocument`, `readInitialDocument`, a Y.Doc's
 * open): a load before it treats the kind's list as opaque data — neither
 * lifted nor refused when newer.
 */
export function registerElementKind<K extends HostElementKindName>(
  registration: ElementKindRegistration<K>
): void {
  if (isCoreElementKind(registration.kind)) {
    throw new Error(`"${registration.kind}" is a core element kind`);
  }
  registerStateKeyMigrations(registration.stateKey, registration.migrations ?? []);
  hostKinds.set(registration.kind, registration as unknown as ElementKindRegistration);
  hostKindsVersion += 1;
}

/** The host kinds, in the order they were registered. */
export function hostElementKinds(): readonly ElementKindRegistration[] {
  return [...hostKinds.values()];
}

/** The host kind named `kind`, or `null` (a core kind or none at all). */
export function hostElementKind(kind: string): ElementKindRegistration | null {
  return hostKinds.get(kind) ?? null;
}

/** Does the host kind of this name declare `layer: 'back'`? */
export function isBackKind(kind: string): boolean {
  return hostKinds.get(kind)?.layer === 'back';
}

/**
 * A value derived from the host kinds, recomputed only after a registration:
 * the key lists hand out the same array until then (hook dependencies).
 */
export function fromHostKinds<T>(
  derive: (kinds: readonly ElementKindRegistration[]) => T
): () => T {
  let version = -1;
  let value: T;
  return () => {
    if (version !== hostKindsVersion) {
      value = derive(hostElementKinds());
      version = hostKindsVersion;
    }
    return value;
  };
}

/** A host instance of `id` with its registration, or `null`. */
export function findHostInstance(
  state: object,
  id: string
): { kind: ElementKindRegistration; data: { id: string } } | null {
  for (const kind of hostKinds.values()) {
    const data = kindList(state, kind.stateKey).find(
      (e) => (e as { id?: unknown } | null)?.id === id
    );
    if (data !== undefined) return { kind, data: data as { id: string } };
  }
  return null;
}

/** The config's action `name`, if it has one. */
export function kindAction(
  actions: object | null,
  name: string
): ((...args: never[]) => unknown) | null {
  const action = actions ? (actions as Record<string, unknown>)[name] : null;
  return typeof action === 'function' ? (action as (...args: never[]) => unknown) : null;
}

/** Writes `patch` through the kind's update action; `false` without one. */
export function updateHostInstance(
  actions: object,
  kind: ElementKindRegistration,
  id: string,
  patch: KindPatch
): boolean {
  const update = kindAction(actions, kind.actions.update) as
    ((id: string, patch: KindPatch) => void) | null;
  if (!update) return false;
  update(id, patch);
  return true;
}

/** A tile or drop of a host kind: its `kind` and its payload. */
export type HostElementAction = {
  [K in HostElementKindName]: { kind: K } & HostElementPayload<K>;
}[HostElementKindName];

/** Can this config add a host kind (state list and add action present)? */
export function canAddHostElement(
  kind: string,
  state: object | null,
  actions: object | null
): boolean {
  const registration = hostElementKind(kind);
  return (
    !!registration?.add &&
    !!state &&
    registration.stateKey in state &&
    kindAction(actions, registration.add.action) !== null
  );
}

/** Adds a host kind for a tile or drop; `false` when the config cannot. */
export function addHostElement(
  payload: { kind: string },
  actions: object | null,
  placement?: object
): boolean {
  const add = hostElementKind(payload.kind)?.add;
  const run = add ? kindAction(actions, add.action) : null;
  if (!add || !run) return false;
  // Boundary: the registration's own payload, keyed by the same `kind`.
  const args = add.args(payload as never);
  (run as (...args: unknown[]) => void)(...args, ...(placement ? [placement] : []));
  return true;
}

/** A kind's list in a state, or nothing when the state has none. */
export function kindList(state: object, stateKey: string): readonly unknown[] {
  const value = (state as Record<string, unknown>)[stateKey];
  return Array.isArray(value) ? value : [];
}

/**
 * A list entry of a kind as a render-list item. Icons are the exception: their
 * list holds bare ids, and their state lives apart in `iconStates`.
 */
export function kindItem(kind: KindName, entry: unknown): KindItem {
  // Boundary: the kind tells the payload type the registry cannot spell.
  return kind === 'icon'
    ? { id: entry as string, type: 'icon' }
    : ({ id: (entry as { id: string }).id, type: kind, data: entry } as KindItem);
}

/** Which kind `id` is and its instance — host kinds first, then `ELEMENT_KINDS`; `null` if none. */
export function findKindItem(state: object, id: string): KindItem | null {
  const host = findHostInstance(state, id);
  if (host) return kindItem(host.kind.kind, host.data);
  for (const { kind, stateKey } of ELEMENT_KINDS) {
    const entry = kindList(state, stateKey).find((e) =>
      kind === 'icon' ? e === id : (e as { id?: unknown } | null)?.id === id
    );
    if (entry !== undefined) return kindItem(kind, entry);
  }
  return null;
}
