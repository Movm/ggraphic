// SPDX-License-Identifier: AGPL-3.0-only
/**
 * BoardSurface - an unbounded, collaborative whiteboard over a ggraphic document.
 *
 * A board is an ordinary document (`pagesById`) with exactly one page whose `configId` is
 * `WHITEBOARD_CONFIG_ID`; its template is `registerWhiteboardConfig()` (`./whiteboardConfig.ts`),
 * which the host calls once. A document that has pages but none with that `configId` renders
 * nothing and is never seeded: deliberately, such a document is not a whiteboard. Only an empty
 * document is seeded. This surface owns what the page frame
 * (`GenericCanvas`) owns for a page, except the format: the page state, its history, the Yjs
 * mirror, and the scene model, which it hands to `CanvasScene` under a camera. The camera is local
 * to each person and never reaches the document. Tools come from the registry in `./tools.ts`;
 * the host draws the toolbar and zoom controls through `renderChrome`.
 */

import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { flushSync } from 'react-dom';
import { Group, Shape } from 'react-konva';
import { v4 as uuid } from 'uuid';

import {
  type Camera,
  type Point,
  type Rect,
  fitBounds,
  panBy,
  screenToWorld,
  visibleWorldRect,
  worldToScreen,
  zoomAt,
} from './camera.js';
import { BOARD_DETAIL_ZOOM, BoardDetailContext, type BoardDetail } from './detail.js';
import { BoardAccessPanel } from './BoardAccessPanel.js';
import { BOARD_COLORS } from './boardColors.js';
import { BOARD_DEFAULT_FONT_FAMILY, BoardFontContext } from './boardFont.js';
import { contentBounds, stateItemBounds } from './contentBounds.js';
import { boardElementEntries, boardElementLabel } from './elementList.js';
import { connectorBetween, isConnectorTarget } from './kinds/connector.js';
import {
  BOARD_CAMERA_NAME,
  exportBoardPdf,
  exportBoardPng,
  type BoardExportOptions,
} from './exportBoard.js';
import { useBoardPresence } from './presence.js';
import { RemoteCursorsLayer } from './RemoteCursorsLayer.js';
import {
  BOARD_SELECT_TOOL_ID,
  type BoardElementData,
  type BoardPointerEvent,
  type BoardTool,
  type BoardToolContext,
  getBoardTools,
} from './tools.js';
import { useBoardCamera } from './useBoardCamera.js';
import { hostEmittedStateKeys, pagePersistedStateKeys } from '../collab/pageElementStateKeys.js';
import { useEmitHostStateChanges } from '../collab/useEmitHostStateChanges.js';
import { useYjsCanvasBinding } from '../collab/useYjsCanvasBinding.js';
import { useYjsPageStateSync } from '../collab/useYjsPageStateSync.js';
import { type YjsPageView, type YjsPagesApi, useYjsPages } from '../collab/useYjsPages.js';
import { createPageSyncedCallbacks } from '../collab/wrapCallbacksWithPageSync.js';
import { CanvasScene } from '../components/CanvasScene.js';
import { useCanvasSceneModel } from '../components/useCanvasSceneModel.js';
import { loadCanvasConfig } from '../configs/configLoader.js';
import { useCanvasHistorySetup, useFontLoader } from '../hooks/index.js';
import { AnnouncerContext, useAnnounce, type Announce } from '../hooks/useAnnounce.js';
import { useCanvasKeyboardHandlers } from '../hooks/useCanvasKeyboardHandlers.js';
import { useSelectionAnnouncement } from '../hooks/useSelectionAnnouncement.js';
import { messages } from '../i18n/catalogue.js';
import { CanvasStage, type CanvasStageRef } from '../primitives/CanvasStage.js';
import {
  CanvasStoreProvider,
  useCanvasStore,
  useCanvasStoreSelector,
} from '../stores/CanvasStoreProvider.js';
import { EXPORT_HIDDEN_NAME, PAGE_ROOT_NAME } from '../utils/captureStage.js';
import { ensureFontsReady } from '../utils/ensureFontsReady.js';
import { PendingImagesContext, type ImageLoads } from '../utils/pendingImages.js';
import { withInsertsOnTop } from '../utils/canvasLayerManager.js';
import { canvasFontFamilies } from '../utils/canvasFontFamilies.js';
import { CANVAS_ITEM_NAME } from '../utils/deepSelect.js';
import { ELEMENT_KINDS, findKindItem, hostElementKind, kindList } from '../utils/elementKinds.js';
import { openTextEditor } from '../utils/textEditorOpeners.js';
import { applyLayerSelection, type LayerSelectionChange } from '../utils/layerSelection.js';
import { layerLabel, pictureAlt, type LayerEntry } from '../utils/layerLabels.js';
import type { SelectionGeometry } from '../utils/canvasCommands.js';
import type { CanvasItem } from '../utils/canvasLayerManager.js';

import type { BaseCanvasState } from '../configs/factory/baseTypes.js';
import type { AnyCanvasConfig } from '../configs/types.js';
import type { OptionalCanvasActions } from '../hooks/useCanvasElementHandlers.js';
import type { CanvasExportFontService } from '../hostServices.js';
import type { HocuspocusProvider } from '@hocuspocus/provider';
import type Konva from 'konva';
import type * as Y from 'yjs';

/** The `configId` of the one page of a board. */
export const WHITEBOARD_CONFIG_ID = 'whiteboard';

/**
 * The element count from which a board gets slow to draw and to sync. ggraphic only reports the
 * count (`BoardChromeApi.elementCount`); the host decides whether and how to warn.
 */
export const BOARD_SOFT_LIMIT = 2000;

export interface BoardChromeApi {
  /** The tools this person may use: only those that do not write, when the board is read-only. */
  tools: readonly BoardTool[];
  activeToolId: string;
  setActiveTool(id: string): void;
  camera: Camera;
  zoomTo(z: number): void;
  fitContent(): void;
  /** History is per client over the shared document: it steps back this client's own edits. */
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
  /** Where an element is drawn now, in px relative to the board's top-left; null if unknown. */
  elementScreenRect(id: string): Rect | null;
  /** Whether there is anything to export: false for an empty board (disable the export controls). */
  canExport: boolean;
  /** How many elements the board holds (all kinds, from the document); compare with `BOARD_SOFT_LIMIT`. */
  elementCount: number;
  /**
   * The whole content as a PNG, whatever the camera shows (default: pixel ratio 2, padding 48).
   * Resolves `null` for an empty board. The camera and the selection are left as they were.
   * Waits for the images of elements that were off screen and for the fonts, up to 10 s each
   * (then it exports what is drawn and logs a warning). Exports queue: they never overlap.
   */
  exportPng(opts?: { pixelRatio?: number; padding?: number }): Promise<Blob | null>;
  /**
   * The whole content as a one-page PDF (default padding 48); `null` for an empty board. Vector
   * and tagged (`/Lang` from `lang`, `/Title` from `title`, a structure tree, the texts as text)
   * when `fontFamily` has a file `exportFonts` (or a page `@font-face`) can supply; otherwise,
   * and when the vector PDF cannot be made, a picture of the board as before. Queues like
   * `exportPng`.
   */
  exportPdf(opts?: { padding?: number; lang?: string; title?: string }): Promise<Blob | null>;
}

export interface BoardSurfaceProps {
  ydoc: Y.Doc;
  provider: HocuspocusProvider | null;
  /** Whether the document has synced; the page is only seeded after it (a local doc: true). */
  isSynced: boolean;
  readOnly: boolean;
  /** The board's accessible name; the host provides it, localised. */
  label: string;
  /**
   * Says a short sentence to screen readers (a live region the host owns, e.g. its own
   * `aria-live="polite"` status). Called for deletions, new elements, moves by keyboard,
   * connections and selection. Without it the board stays silent: it renders no live region.
   */
  announce?: Announce;
  /** The host draws the toolbar and the zoom controls. */
  renderChrome(api: BoardChromeApi): ReactNode;
  /**
   * The family the board's own texts are drawn in (sticky notes, section titles, connector
   * labels, new texts). The host loads it for the screen. Default `sans-serif`, which a PDF cannot
   * embed: the board's PDF is then a picture.
   */
  fontFamily?: string;
  /**
   * The host's font files for the PDF export, asked first for `fontFamily` (TTF, OTF, WOFF or
   * WOFF2). Without it the export looks in the page's `@font-face` rules.
   */
  exportFonts?: CanvasExportFontService | null;
}

const FALLBACK_SIZE = { width: 800, height: 600 };
const FIT_PADDING = 48;
const EXPORT_PADDING = 48;
const EXPORT_PIXEL_RATIO = 2;
/** How long an export waits for images and fonts; after it the capture is taken as it is. */
const EXPORT_SETTLE_TIMEOUT_MS = 10_000;
const SETTLE_POLL_MS = 25;
const GRID_STEP = 24;
const GRID_MIN_PX = 8;
const GROUND = `var(--editor-board-ground, ${BOARD_COLORS.ground})`;
const EMPTY_CALLBACKS: Record<string, ((val: unknown) => void) | undefined> = {};

/** Where the pointer is over the board, in world units: held outside React so a move re-renders only the cursors. */
function createCursorSource() {
  let value: Point | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: Point | null) {
      value = next;
      listeners.forEach((fn) => fn());
    },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
type CursorSource = ReturnType<typeof createCursorSource>;

/** Publishes the own cursor and draws the others'. Read-only viewers publish too. */
function BoardPresence({
  provider,
  source,
  camera,
  size,
}: {
  provider: HocuspocusProvider | null;
  source: CursorSource;
  camera: Camera;
  size: { width: number; height: number };
}) {
  const own = useSyncExternalStore(source.subscribe, source.get, source.get);
  const cursors = useBoardPresence(provider, own);
  return <RemoteCursorsLayer cursors={cursors} camera={camera} size={size} />;
}

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** The list key a kind keeps its instances under: host kinds first, then the core's. */
function stateKeyOf(kind: string): string | null {
  return (
    hostElementKind(kind)?.stateKey ?? ELEMENT_KINDS.find((k) => k.kind === kind)?.stateKey ?? null
  );
}

/** The dot grid, drawn in screen space under the camera and never hit. */
function DotGrid({
  camera,
  size,
  host,
}: {
  camera: Camera;
  size: { width: number; height: number };
  host: RefObject<HTMLElement | null>;
}) {
  return (
    <Shape
      name={EXPORT_HIDDEN_NAME}
      listening={false}
      perfectDrawEnabled={false}
      sceneFunc={(ctx) => {
        let step = GRID_STEP * camera.zoom;
        while (step < GRID_MIN_PX) step *= 2;
        const world = GRID_STEP * (step / (GRID_STEP * camera.zoom));
        const first = {
          x: Math.floor(camera.x / world) * world,
          y: Math.floor(camera.y / world) * world,
        };
        const native = ctx._context;
        // The token is read at draw time, so a host's theme is followed from the next draw on.
        const token = host.current
          ? getComputedStyle(host.current).getPropertyValue('--editor-board-grid').trim()
          : '';
        native.fillStyle = token || BOARD_COLORS.grid;
        for (let wx = first.x; (wx - camera.x) * camera.zoom <= size.width; wx += world) {
          for (let wy = first.y; (wy - camera.y) * camera.zoom <= size.height; wy += world) {
            native.fillRect(
              (wx - camera.x) * camera.zoom - 1,
              (wy - camera.y) * camera.zoom - 1,
              2,
              2
            );
          }
        }
      }}
    />
  );
}

interface BoardPageProps {
  config: AnyCanvasConfig;
  page: YjsPageView;
  pagesApi: YjsPagesApi;
  provider: HocuspocusProvider | null;
  isSynced: boolean;
  readOnly: boolean;
  label: string;
  renderChrome: BoardSurfaceProps['renderChrome'];
  fontFamily: string;
  exportFonts: CanvasExportFontService | null;
}

/** How far an arrow key moves the selection is the editor's (1, with Shift 10); see `useCanvasKeyboardHandlers`. */
const MOVE_ANNOUNCE_DELAY_MS = 300;

/** What `GenericCanvas` is for a page, for the board: one page's state, history and Yjs mirror. */
function BoardPage({
  config,
  page,
  pagesApi,
  provider,
  isSynced,
  readOnly,
  label,
  renderChrome,
  fontFamily,
  exportFonts,
}: BoardPageProps) {
  type State = Record<string, unknown> & Partial<BaseCanvasState>;
  const store = useCanvasStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<CanvasStageRef>(null);
  const [size, setSize] = useState(FALLBACK_SIZE);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width > 0 && height > 0)
        setSize({ width: Math.round(width), height: Math.round(height) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Space and the middle button belong to the camera; a second finger makes the gesture a pinch.
  const spaceRef = useRef(false);
  const touches = useRef(new Set<number>());
  const { camera, setCamera } = useBoardCamera(containerRef, { spacePan: true });
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  // ── page state, as `GenericCanvas` keeps it ─────────────────────────────────────────────────
  const [state, setStateRaw] = useState<State>(
    () => config.createInitialState(page.state) as State
  );
  const [textPreview, setTextPreview] = useState<Record<string, unknown> | null>(null);
  const committedStateRef = useRef(state);
  useLayoutEffect(() => {
    committedStateRef.current = state;
  }, [state]);
  const getCommittedState = useCallback(() => committedStateRef.current, []);

  const setState = useCallback((partial: Partial<State> | ((prev: State) => State)) => {
    setStateRaw((prev) =>
      typeof partial === 'function' ? partial(prev) : { ...prev, ...partial }
    );
  }, []);
  // Whatever an action inserts is drawn on top.
  const setActionState = useCallback(
    (partial: Partial<State> | ((prev: State) => State)) => {
      setStateRaw((prev) => {
        const next = typeof partial === 'function' ? partial(prev) : { ...prev, ...partial };
        return withInsertsOnTop(config, prev, next) as State;
      });
    },
    [config]
  );

  const pagesApiRef = useRef(pagesApi);
  pagesApiRef.current = pagesApi;
  const callbacks = useMemo(
    () =>
      createPageSyncedCallbacks(
        () => ({}),
        (partial) => pagesApiRef.current.updatePageState(page.id, partial),
        pagePersistedStateKeys()
      ),
    [page.id]
  );
  useEmitHostStateChanges(state, callbacks, hostEmittedStateKeys());

  const handleRemotePageState = useCallback(
    (partial: Record<string, unknown>, base: Record<string, unknown>, own: boolean) => {
      const committed = committedStateRef.current;
      store
        .getState()
        .rebaseHistory(
          config.createInitialState({ ...committed, ...base }) as State,
          config.createInitialState({ ...committed, ...partial }) as State,
          own
        );
      setStateRaw((prev) => config.createInitialState({ ...prev, ...partial }) as State);
    },
    [store, config]
  );
  useYjsPageStateSync({ pageYMap: page.yMap, isSynced, onRemoteState: handleRemotePageState });
  useYjsCanvasBinding({ parent: page.yMap, isSynced, readOnly });

  const handleRestore = useCallback((restored: State) => {
    const emitted = new Set(hostEmittedStateKeys());
    setStateRaw((p) => {
      const next: State = { ...p, ...restored };
      for (const key of Object.keys(p)) {
        if (!(key in restored) && emitted.has(key)) delete next[key];
      }
      return next;
    });
  }, []);
  const collectState = useCallback(() => state, [state]);
  const {
    saveToHistory,
    debouncedSaveToHistory,
    runHistoryBatch,
    replaceInHistory,
    rewriteHistory,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useCanvasHistorySetup(collectState, handleRestore, 500, !readOnly);

  const actions = useMemo(
    () =>
      ({
        ...config.createActions(
          getCommittedState,
          setActionState,
          saveToHistory,
          debouncedSaveToHistory,
          EMPTY_CALLBACKS,
          // Boundary: the history is generic over the page state; this board has exactly one state type.
          { replaceInHistory, rewriteHistory } as Parameters<typeof config.createActions>[5]
        ),
        runHistoryBatch,
      }) as OptionalCanvasActions,
    [
      config,
      getCommittedState,
      setActionState,
      saveToHistory,
      debouncedSaveToHistory,
      replaceInHistory,
      rewriteHistory,
      runHistoryBatch,
    ]
  );

  const families = useMemo(() => canvasFontFamilies(config), [config]);
  const { isFontAvailable } = useFontLoader(
    config.fonts?.requireFontLoad !== false && families.length > 0
      ? {
          fontFamily: families,
          fontSize: config.fonts?.fontSize ?? 60,
          maxAttempts: 30,
          pollInterval: 50,
        }
      : null
  );

  // ── tools ──────────────────────────────────────────────────────────────────────────────────
  const allTools = getBoardTools();
  const tools = useMemo(
    () => (readOnly ? allTools.filter((t) => !t.writes) : allTools),
    [allTools, readOnly]
  );
  const [requestedToolId, setRequestedToolId] = useState(BOARD_SELECT_TOOL_ID);
  const activeTool =
    tools.find((t) => t.id === requestedToolId) ??
    tools.find((t) => t.id === BOARD_SELECT_TOOL_ID) ??
    tools[0] ??
    null;
  const activeToolId = activeTool?.id ?? BOARD_SELECT_TOOL_ID;
  const setActiveTool = useCallback(
    (id: string) => {
      if (tools.some((t) => t.id === id)) setRequestedToolId(id);
    },
    [tools]
  );

  const interactive = !readOnly && activeToolId === BOARD_SELECT_TOOL_ID;
  const model = useCanvasSceneModel({
    config,
    state,
    textPreview,
    setTextPreview,
    actions,
    callbacks: EMPTY_CALLBACKS,
    setState,
    getCommittedState,
    saveToHistory,
    debouncedSaveToHistory,
    runHistoryBatch,
    stageRef,
    interactive,
    isFontAvailable,
    stageWidth: config.canvas.width,
    referenceWidth: config.canvas.width,
    referenceHeight: config.canvas.height,
    provider,
    pageId: page.id,
    publishSelection: !readOnly,
  });

  // The key handler below reads the page's commands at call time.
  const commandsRef = useRef(model.commands);
  commandsRef.current = model.commands;

  const [preview, setPreview] = useState<ReactNode | null>(null);
  const positions = useCanvasStoreSelector((s) => s.elementPositions);
  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const announce = useAnnounce();
  // While an export runs everything is drawn, not only what meets the viewport.
  const [exporting, setExporting] = useState(false);
  // A boolean-keyed value: the context changes when the threshold is crossed, not per zoom step.
  const detail: BoardDetail = !exporting && camera.zoom < BOARD_DETAIL_ZOOM ? 'reduced' : 'full';
  // Images still loading (`useTrackPendingImage`), as `GenericCanvas.imagesSettled()` reads them.
  const [imageLoads] = useState<ImageLoads>(() => ({ pending: new Set(), failed: new Set() }));
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  // Exports run one after the other; culling stays off until the last one has finished.
  const exportQueue = useRef<Promise<unknown>>(Promise.resolve());
  const exportsOpen = useRef(0);
  const [cursorSource] = useState(createCursorSource);
  const canExport = useMemo(() => contentBounds(state, positions) !== null, [state, positions]);
  const elementCount = useMemo(
    () =>
      [...ELEMENT_KINDS.map((k) => k.stateKey), ...hostKeys()].reduce(
        (sum, key) => sum + kindList(state, key).length,
        0
      ),
    [state]
  );

  // A text a tool just added has no editor until it has been drawn: the request waits for its box.
  const pendingEditRef = useRef<string | null>(null);
  useEffect(() => {
    const id = pendingEditRef.current;
    if (!id || !positions[id]) return;
    pendingEditRef.current = null;
    // Pills and badges report an opener; a plain text opens its editor on the double click of its
    // node, which is what the "edit text" command fires too.
    if (!openTextEditor(store, id)) {
      stageRef.current?.getStage()?.findOne(`#${id}`)?.fire('dblclick', {}, false);
    }
  }, [positions, store]);

  const toolContext = (): BoardToolContext => ({
    camera: cameraRef.current,
    readOnly,
    fontFamily,
    addElement: <K extends keyof BoardElementData>(
      kind: K,
      data: Omit<BoardElementData[K], 'id'>
    ) => {
      const stateKey = readOnly ? null : stateKeyOf(kind);
      if (!stateKey) return '';
      const id = uuid();
      setActionState((prev) => ({
        ...prev,
        [stateKey]: [...kindList(prev, stateKey), { ...data, id }],
      }));
      saveToHistory(getCommittedState());
      announce(
        messages().board.announce.added(
          layerLabel(
            { id, type: kind, data: { ...data, id } } as unknown as CanvasItem,
            committedStateRef.current
          )
        )
      );
      return id;
    },
    updateElement: (id, patch) => {
      if (readOnly) return;
      const keys = [...ELEMENT_KINDS.map((k) => k.stateKey), ...hostKeys()];
      setState((prev) => {
        let next = prev;
        for (const key of keys) {
          const list = kindList(prev, key);
          if (!list.some((e) => (e as { id?: unknown } | null)?.id === id)) continue;
          next = {
            ...next,
            [key]: list.map((e) =>
              (e as { id?: unknown }).id === id ? { ...(e as object), ...patch } : e
            ),
          };
        }
        return next;
      });
      debouncedSaveToHistory(getCommittedState());
    },
    select: (ids) => {
      const { setSelectedElement, selectLayer } = store.getState();
      setSelectedElement(null);
      ids.forEach((id, i) => selectLayer(id, i > 0));
    },
    elementKind: (id) => findKindItem(committedStateRef.current, id)?.type ?? null,
    elementBounds: (id) => {
      // The store keeps the last box of an element after it is gone: the document decides.
      if (!findKindItem(committedStateRef.current, id)) return null;
      const box = store.getState().elementPositions[id];
      return box ? { x: box.x, y: box.y, width: box.width, height: box.height } : null;
    },
    editText: (id) => {
      if (!readOnly) pendingEditRef.current = id;
    },
    setActiveTool,
    panBy: (dx, dy) => setCamera(panBy(cameraRef.current, dx, dy)),
    setPreview,
  });

  const pointerEvent = (e: React.PointerEvent): BoardPointerEvent => {
    const box = containerRef.current?.getBoundingClientRect();
    const screen: Point = { x: e.clientX - (box?.left ?? 0), y: e.clientY - (box?.top ?? 0) };
    let targetId: string | null = null;
    try {
      const hit = stageRef.current?.getStage()?.getIntersection(screen);
      const item = hit?.findAncestor(`.${CANVAS_ITEM_NAME}`, true);
      targetId = (item?.getAttr('canvasItemId') as string | undefined) ?? null;
    } catch {
      targetId = null;
    }
    return {
      world: screenToWorld(cameraRef.current, screen),
      screen,
      shift: e.shiftKey,
      alt: e.altKey,
      mod: e.ctrlKey || e.metaKey,
      pressure: e.pressure,
      targetId,
    };
  };

  // ── without a pointer ──────────────────────────────────────────────────────────────────────
  // The editor's own keys (arrows move, Escape clears, F2 edits, Delete removes), as on a page.
  useCanvasKeyboardHandlers({
    store,
    state,
    actions,
    setState,
    setSelectedElement: (id) => store.getState().setSelectedElement(id),
    commands: model.commands,
    elements: config.elements,
    saveToHistory,
    enabled: interactive,
  });
  useSelectionAnnouncement(store, (id) => boardElementLabel(committedStateRef.current, id), true);

  const hintId = useId();
  const selectedIds = useCanvasStoreSelector((s) => s.selectedLayerIds);
  const selectedId = selectedIds.length === 1 ? selectedIds[0]! : null;
  const selectedBox = useCanvasStoreSelector((s) =>
    selectedId ? s.elementPositions[selectedId] : undefined
  );
  // Not on `positions`: it changes with every drawn element, and the order is the document's.
  const entries = useMemo(
    () => boardElementEntries(model.sortedRenderList, state, positionsRef.current),
    [model.sortedRenderList, state]
  );
  const selectedType = selectedId
    ? (entries.find((entry) => entry.id === selectedId)?.type ?? null)
    : null;
  const connectTargets = useMemo<LayerEntry[]>(
    () =>
      !readOnly && selectedId && selectedType && isConnectorTarget(selectedType)
        ? entries.filter((e) => e.id !== selectedId && isConnectorTarget(e.type))
        : [],
    [readOnly, selectedId, selectedType, entries]
  );

  // The selected element's box, read from the page after it has drawn.
  const [geometry, setGeometry] = useState<SelectionGeometry | null>(null);
  useEffect(() => {
    const next = interactive && selectedId ? commandsRef.current.geometry() : null;
    setGeometry((prev) =>
      prev && next && JSON.stringify(prev) === JSON.stringify(next) ? prev : next
    );
  }, [interactive, selectedId, selectedBox, state]);

  const announceGeometry = (what: 'moved' | 'resized') => {
    const id = selectedId;
    // The page draws the change on the next frame; read it then.
    requestAnimationFrame(() => {
      const box = commandsRef.current.geometry();
      const label = id ? boardElementLabel(committedStateRef.current, id) : null;
      if (!box || !label) return;
      const m = messages().board.announce;
      announce(
        what === 'moved'
          ? m.movedTo(label, Math.round(box.x), Math.round(box.y))
          : m.resizedTo(label, Math.round(box.width), Math.round(box.height))
      );
    });
  };

  const connectTo = (toId: string) => {
    const fromId = selectedId;
    if (!fromId || readOnly) return;
    const rectOf = (id: string) =>
      stateItemBounds(committedStateRef.current, id) ?? positionsRef.current[id] ?? null;
    const fromRect = rectOf(fromId);
    const toRect = rectOf(toId);
    const data =
      fromRect && toRect
        ? connectorBetween({ id: fromId, rect: fromRect }, { id: toId, rect: toRect })
        : null;
    if (!data || !toolContext().addElement('connector', data)) {
      announce(messages().board.announce.connectFailed);
      return;
    }
    announce(
      messages().board.announce.connected(
        boardElementLabel(committedStateRef.current, fromId) ?? '',
        boardElementLabel(committedStateRef.current, toId) ?? ''
      )
    );
  };

  const activateElement = (id: string) => {
    applyLayerSelection(store, { kind: 'only', id });
    if (!readOnly && commandsRef.current.capabilities().canEditText) commandsRef.current.editText();
    else containerRef.current?.focus();
  };

  /** Enter with a creating tool: a click at the middle of the view, so nothing needs a drag. */
  const clickAtCentre = () => {
    if (!activeTool || activeTool.freehand || (readOnly && activeTool.writes)) return;
    const screen: Point = { x: size.width / 2, y: size.height / 2 };
    const e: BoardPointerEvent = {
      world: screenToWorld(cameraRef.current, screen),
      screen,
      shift: false,
      alt: false,
      mod: false,
      pressure: 0.5,
      targetId: null,
    };
    activeTool.onPointerDown?.(e, toolContext());
    activeTool.onPointerUp?.(e, toolContext());
  };

  const moveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (moveTimer.current) clearTimeout(moveTimer.current);
    },
    []
  );
  const handleSurfaceKey = (e: React.KeyboardEvent) => {
    // Only the surface itself: a list, a field or a text editor inside keeps its own keys.
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter') {
      if (activeToolId !== BOARD_SELECT_TOOL_ID) {
        e.preventDefault();
        clickAtCentre();
      } else if (!readOnly && commandsRef.current.capabilities().canEditText) {
        e.preventDefault();
        commandsRef.current.editText();
      }
    } else if (interactive && /^Arrow(Up|Down|Left|Right)$/.test(e.key) && selectedId) {
      // A run of arrow presses is one sentence, said when it stops.
      if (moveTimer.current) clearTimeout(moveTimer.current);
      moveTimer.current = setTimeout(() => announceGeometry('moved'), MOVE_ANNOUNCE_DELAY_MS);
    }
  };

  const dispatch =
    (phase: 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel') =>
    (e: React.PointerEvent) => {
      const surface = e.currentTarget as HTMLElement;
      if (phase === 'onPointerDown') touches.current.add(e.pointerId);
      const multi = touches.current.size > 1;
      if (phase === 'onPointerUp' || phase === 'onPointerCancel') {
        touches.current.delete(e.pointerId);
        if (surface.hasPointerCapture?.(e.pointerId)) surface.releasePointerCapture?.(e.pointerId);
      }
      if (!activeTool || multi || spaceRef.current || e.button === 1) return;
      // A reader's tools do not write; this also holds if one slipped in.
      if (readOnly && activeTool.writes) return;
      // A drag that leaves the surface still ends here.
      if (phase === 'onPointerDown') surface.setPointerCapture?.(e.pointerId);
      activeTool[phase]?.(pointerEvent(e), toolContext());
    };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      if (e.code === 'Space') spaceRef.current = true;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const next = tools.find((t) => t.shortcut !== null && t.shortcut.toLowerCase() === key);
      if (next) setRequestedToolId(next.id);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceRef.current = false;
    };
    const onBlur = () => {
      spaceRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [tools]);

  // ── export ─────────────────────────────────────────────────────────────────────────────────
  // Draws everything (no viewport culling) for the length of the capture, then goes back.
  const runExport = (
    capture: (stage: Konva.Stage, opts: Pick<BoardExportOptions, 'drawn'>) => Promise<Blob | null>
  ): Promise<Blob | null> => {
    exportsOpen.current += 1;
    const job = async (): Promise<Blob | null> => {
      try {
        const stage = stageRef.current?.getStage();
        if (!stage || !mountedRef.current) return null;
        flushSync(() => setExporting(true));
        // One task, so the elements that were culled mount and start their image loads ...
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        // ... then the capture waits for them and for the fonts. Past the limit it is taken as it
        // is (an image that never loads is missing from it), and the console says so.
        const settled = await waitUntil(
          () => imageLoads.pending.size === 0,
          EXPORT_SETTLE_TIMEOUT_MS
        );
        if (!settled)
          console.warn('[BoardSurface] export: images were still loading; exporting anyway');
        await ensureFontsReady({ timeoutMs: EXPORT_SETTLE_TIMEOUT_MS });
        if (!mountedRef.current) return null;
        return await capture(stage, { drawn: store.getState().elementPositions });
      } finally {
        exportsOpen.current -= 1;
        if (exportsOpen.current === 0 && mountedRef.current) setExporting(false);
      }
    };
    const run = exportQueue.current.then(job, job);
    exportQueue.current = run.catch(() => null);
    return run;
  };

  // ── chrome ─────────────────────────────────────────────────────────────────────────────────
  const chrome: BoardChromeApi = {
    tools,
    activeToolId,
    setActiveTool,
    camera,
    zoomTo: (z) => {
      const centre = { x: size.width / 2, y: size.height / 2 };
      setCamera(zoomAt(cameraRef.current, centre, z / cameraRef.current.zoom));
    },
    fitContent: () => {
      // From the document, so what is culled counts too.
      const bounds = contentBounds(committedStateRef.current, store.getState().elementPositions);
      setCamera(bounds ? fitBounds(bounds, size, FIT_PADDING) : { x: 0, y: 0, zoom: 1 });
    },
    undo,
    redo,
    canUndo,
    canRedo,
    elementScreenRect: (id) => {
      const box = positions[id];
      if (!box) return null;
      const origin = worldToScreen(camera, { x: box.x, y: box.y });
      return {
        x: origin.x,
        y: origin.y,
        width: box.width * camera.zoom,
        height: box.height * camera.zoom,
      };
    },
    canExport,
    elementCount,
    exportPng: (opts) =>
      runExport((stage, exportOptions) =>
        exportBoardPng(stage, committedStateRef.current, {
          ...exportOptions,
          pixelRatio: opts?.pixelRatio ?? EXPORT_PIXEL_RATIO,
          padding: opts?.padding ?? EXPORT_PADDING,
        })
      ),
    exportPdf: (opts) =>
      runExport((stage, exportOptions) => {
        const state = committedStateRef.current;
        const items = model.sortedRenderList;
        return exportBoardPdf(stage, state, {
          ...exportOptions,
          padding: opts?.padding ?? EXPORT_PADDING,
          ...(opts?.lang && { lang: opts.lang }),
          ...(opts?.title && { title: opts.title }),
          fontFamily,
          fontDeps: exportFonts ? { host: exportFonts } : {},
          labels: new Map(items.map((item) => [item.id, layerLabel(item, state)])),
          alts: new Map(
            items.flatMap((item) => {
              const alt = pictureAlt(item, state);
              return alt === null ? [] : [[item.id, alt] as const];
            })
          ),
        });
      }),
  };

  return (
    <PendingImagesContext.Provider value={imageLoads}>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- role=application: it owns its keys */}
      <div
        ref={containerRef}
        data-testid="board-surface"
        className="board-surface"
        role="application"
        aria-label={label}
        aria-describedby={hintId}
        onKeyDown={handleSurfaceKey}
        // The one focus stop of the board: its tools answer single-key shortcuts while focused.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- role=application
        tabIndex={0}
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          touchAction: 'none',
          background: GROUND,
          cursor: activeTool?.cursor ?? 'default',
        }}
        onPointerDown={dispatch('onPointerDown')}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          cursorSource.set(
            screenToWorld(cameraRef.current, { x: e.clientX - box.left, y: e.clientY - box.top })
          );
          dispatch('onPointerMove')(e);
        }}
        onPointerLeave={() => cursorSource.set(null)}
        onPointerUp={dispatch('onPointerUp')}
        onPointerCancel={dispatch('onPointerCancel')}
      >
        <CanvasStage
          ref={stageRef}
          width={size.width}
          height={size.height}
          responsive={false}
          onStageClick={interactive ? model.interactions.handleStageClick : undefined}
          listening
        >
          <DotGrid camera={camera} size={size} host={containerRef} />
          {/* Also the page root: the vector export records each element under it as an item. */}
          <Group
            name={`${BOARD_CAMERA_NAME} ${PAGE_ROOT_NAME}`}
            x={-camera.x * camera.zoom}
            y={-camera.y * camera.zoom}
            scaleX={camera.zoom}
            scaleY={camera.zoom}
          >
            <BoardDetailContext.Provider value={detail}>
              <BoardFontContext.Provider value={fontFamily}>
                <CanvasScene
                  model={model}
                  visibleRect={exporting ? null : visibleWorldRect(camera, size)}
                />
              </BoardFontContext.Provider>
            </BoardDetailContext.Provider>
            {preview}
          </Group>
        </CanvasStage>
        <BoardPresence provider={provider} source={cursorSource} camera={camera} size={size} />
      </div>
      <BoardAccessPanel
        hintId={hintId}
        entries={entries}
        selectedIds={selectedIds}
        onSelect={(change: LayerSelectionChange) => applyLayerSelection(store, change)}
        onActivate={activateElement}
        geometry={geometry}
        onPosition={(patch) => {
          commandsRef.current.setPosition(patch);
          announceGeometry('moved');
        }}
        onSize={(patch) => {
          commandsRef.current.setSize(patch);
          announceGeometry('resized');
        }}
        connectTargets={connectTargets}
        onConnect={connectTo}
      />
      {renderChrome(chrome)}
    </PendingImagesContext.Provider>
  );
}

/** Resolves true when `ready()` holds, false once `limit` ms have passed without it. */
async function waitUntil(ready: () => boolean, limit: number): Promise<boolean> {
  const end = Date.now() + limit;
  while (!ready()) {
    if (Date.now() >= end) return false;
    await new Promise<void>((resolve) => setTimeout(resolve, SETTLE_POLL_MS));
  }
  return true;
}

/** The state keys of the host kinds' lists. */
function hostKeys(): string[] {
  return hostEmittedStateKeys().filter((k) => !ELEMENT_KINDS.some((c) => c.stateKey === k));
}

export function BoardSurface({
  ydoc,
  provider,
  isSynced,
  readOnly,
  label,
  announce,
  renderChrome,
  fontFamily = BOARD_DEFAULT_FONT_FAMILY,
  exportFonts = null,
}: BoardSurfaceProps) {
  const lastAnnouncedAt = useRef(0);
  const announcer = useMemo(
    () => ({
      announce: (text: string) => {
        lastAnnouncedAt.current = Date.now();
        announce?.(text);
      },
      lastAnnouncedAt,
    }),
    [announce]
  );
  const pagesApi = useYjsPages(ydoc, isSynced, null, !readOnly);
  const [config, setConfig] = useState<AnyCanvasConfig | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadCanvasConfig(WHITEBOARD_CONFIG_ID)
      .then((loaded) => {
        if (!cancelled) setConfig(loaded);
      })
      .catch((error: unknown) => {
        console.error('[BoardSurface] the whiteboard template is not registered', error);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Seeded through the pages' own seeding path, and only once the doc has synced: a client that
  // seeds before the sync would race another. The seed id is deterministic, so a race converges.
  useEffect(() => {
    if (!pagesApi || pagesApi.readOnly || pagesApi.pages.length > 0) return;
    pagesApi.seedIfEmpty([{ configId: WHITEBOARD_CONFIG_ID, state: {} }]);
  }, [pagesApi]);

  const page = pagesApi?.pages.find((p) => p.configId === WHITEBOARD_CONFIG_ID) ?? null;

  return (
    <AnnouncerContext.Provider value={announcer}>
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        {pagesApi && config && page ? (
          <CanvasStoreProvider>
            <BoardPage
              key={page.id}
              config={config}
              page={page}
              pagesApi={pagesApi}
              provider={provider}
              isSynced={isSynced}
              readOnly={readOnly || pagesApi.readOnly}
              label={label}
              renderChrome={renderChrome}
              fontFamily={fontFamily}
              exportFonts={exportFonts}
            />
          </CanvasStoreProvider>
        ) : null}
      </div>
    </AnnouncerContext.Provider>
  );
}
