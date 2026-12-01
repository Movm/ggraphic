// SPDX-License-Identifier: AGPL-3.0-only
/**
 * useCanvasSceneModel - everything the element scene of a page is made of, computed once.
 *
 * The page frame (`GenericCanvas`) and the scene (`CanvasScene`) read the same values in the same
 * render: the layout, the sorted render list, the element handlers, selection and the commands.
 * So the model is a hook the frame calls, not state the scene reports upwards. A surface other
 * than the page frame (an unbounded board) calls the same hook.
 */

import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';

import { useSelectionAwareness } from '../collab/useSelectionAwareness.js';
import { readGroups } from '../groups/pageGroups.js';
import { useAnnounce } from '../hooks/useAnnounce.js';
import { useCanvasElementHandlers } from '../hooks/useCanvasElementHandlers.js';
import { useCanvasInteractions } from '../hooks/useCanvasInteractions.js';
import { useContextPress } from '../hooks/useContextPress.js';
import { useDeepSelect } from '../hooks/useDeepSelect.js';
import { useFontGeneration } from '../hooks/useFontGeneration.js';
import { useCanvasStore } from '../stores/CanvasStoreProvider.js';
import { createCanvasCommands } from '../utils/canvasCommands.js';
import { buildCanvasItems, buildSortedRenderList } from '../utils/canvasLayerManager.js';
import { fromHostKinds } from '../utils/elementKinds.js';
import { findTemplateEntry } from '../utils/templateElementInstance.js';

import type { BaseCanvasState } from '../configs/factory/baseTypes.js';
import type { RemoteSelector } from './RemoteSelectionOverlay.js';
import type { CanvasElementConfig, FullCanvasConfig, LayoutResult } from '../configs/types.js';
import type { OptionalCanvasActions } from '../hooks/useCanvasElementHandlers.js';
import type { CanvasStageRef } from '../primitives/CanvasStage.js';
import type { CanvasItem } from '../utils/canvasLayerManager.js';
import type { HocuspocusProvider } from '@hocuspocus/provider';

const hostLayoutKeys = fromHostKinds((kinds) => kinds.flatMap((k) => k.layoutStateKeys ?? []));

export interface CanvasSceneModelInput<
  TState extends Record<string, unknown> & Partial<BaseCanvasState>,
  TActions extends OptionalCanvasActions,
> {
  config: FullCanvasConfig<TState, TActions>;
  state: TState;
  /** The text edit in progress, laid over `state` for drawing only. */
  textPreview: Record<string, unknown> | null;
  setTextPreview: (overrides: Record<string, unknown> | null) => void;
  actions: TActions;
  callbacks: Record<string, ((val: unknown) => void) | undefined>;
  setState: (partial: Partial<TState> | ((prev: TState) => TState)) => void;
  /** The committed page state at call time (the commands act on what is on screen now). */
  getCommittedState: () => TState;
  saveToHistory: (state?: TState) => void;
  debouncedSaveToHistory: (state?: TState) => void;
  runHistoryBatch: (fn: () => void) => void;
  stageRef: React.RefObject<CanvasStageRef | null>;
  interactive: boolean;
  isFontAvailable: boolean;
  /** Format size of the page in px (the stage), and the template's reference size. */
  stageWidth: number;
  referenceWidth: number;
  referenceHeight: number;
  /** Awareness: the collab provider, this page's id, whether the selection is published. */
  provider: HocuspocusProvider | null;
  pageId: string | null;
  publishSelection: boolean;
}

export interface CanvasSceneModel<
  TState extends Record<string, unknown> & Partial<BaseCanvasState> = Record<string, unknown>,
  TActions extends OptionalCanvasActions = OptionalCanvasActions,
> {
  config: FullCanvasConfig<TState, TActions>;
  layout: LayoutResult;
  /** The page as it is drawn: `state` with the text edit in progress laid over it. */
  drawnState: TState;
  sortedRenderList: CanvasItem[];
  elementHandlers: ReturnType<typeof useCanvasElementHandlers>;
  interactions: ReturnType<typeof useCanvasInteractions>;
  commands: ReturnType<typeof createCanvasCommands<TState>>;
  /** Layout, render list and actions as of the last commit, for doors that read at call time. */
  commandInputsRef: React.RefObject<{
    layout: LayoutResult;
    sortedRenderList: CanvasItem[];
    actions: TActions;
  }>;
  canRotateSelection: () => boolean;
  remoteSelections: ReadonlyMap<string, RemoteSelector> | undefined;
  isFontAvailable: boolean;
  /** Size of the template's reference space, in which the layout is calculated. */
  referenceWidth: number;
  referenceHeight: number;
}

export function useCanvasSceneModel<
  TState extends Record<string, unknown> & Partial<BaseCanvasState>,
  TActions extends OptionalCanvasActions,
>(input: CanvasSceneModelInput<TState, TActions>): CanvasSceneModel<TState, TActions> {
  const {
    config,
    state,
    textPreview,
    setTextPreview,
    actions,
    callbacks,
    setState,
    getCommittedState,
    saveToHistory,
    debouncedSaveToHistory,
    runHistoryBatch,
    stageRef,
    interactive,
    isFontAvailable,
    stageWidth,
    referenceWidth,
    referenceHeight,
    provider,
    pageId,
    publishSelection,
  } = input;
  const store = useCanvasStore();

  // Allowlist of state fields that calculateLayout reads across all canvas configs.
  // New fields must be added here if a new config's calculateLayout reads them.
  const layoutKey = useMemo(() => {
    const s = state as Record<string, unknown>;
    return JSON.stringify([
      // Text content
      s.line1,
      s.line2,
      s.line3,
      s.headline,
      s.subtext,
      s.subtext2,
      s.header,
      s.body,
      s.quote,
      s.eventTitle,
      s.beschreibung,
      s.label,
      // Font sizes
      s.fontSize,
      s.customPrimaryFontSize,
      s.customSecondaryFontSize,
      s.customEventTitleFontSize,
      s.customBeschreibungFontSize,
      s.customLabelFontSize,
      s.customHeadlineFontSize,
      s.customSubtextFontSize,
      s.customSubtext2FontSize,
      // Colors & styling
      s.colorSchemeId,
      s.colorScheme,
      s.backgroundColor,
      // Variants
      s.slideVariant,
      // What the layouts of the host kinds' templates read (`layoutStateKeys`).
      ...hostLayoutKeys().map((key) => s[key]),
    ]);
  }, [state]);

  // `isFontAvailable` schlägt genau einmal um, und zwar sobald die
  // GRUNDSCHNITTE da sind — bei Instrument Sans ist das schon beim Seitenaufbau der
  // Fall, weil der Fließtext ihn benutzt. Fett und Kursiv treffen danach ein.
  // `calculateLayout` misst aber mit (Auto-Fit-Schriftgrad, Y-Stapelung), also
  // braucht es den Zähler zusätzlich, sonst stünde ein Slider-Untertext für
  // immer in der Größe, die gegen den synthetisch gefetteten Regular passte.
  const fontGeneration = useFontGeneration();
  const layout = useMemo<LayoutResult>(() => {
    return config.calculateLayout(state);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- layoutKey is a stable string derived from layout-relevant state fields
  }, [config, layoutKey, isFontAvailable, fontGeneration]);

  const stateForGroups = useRef(state);
  stateForGroups.current = state;
  const getGroups = useCallback(
    () => readGroups(stateForGroups.current as Record<string, unknown>),
    []
  );

  const interactions = useCanvasInteractions({ stageRef, marqueeEnabled: interactive, getGroups });
  const { selectElement } = interactions;

  const { updateElementPosition } = store.getState();
  // Before the deep select: a ⌃-click on a Mac is a right-click, not a pick.
  useContextPress(stageRef, interactive);
  useDeepSelect(stageRef, interactive);

  // Live remote selections (collab mode). Publishes the local selection to
  // awareness (active page only) and maps remote peers' selections on this
  // page to element ids for the render layer's outlines.
  const remoteSelectionsRaw = useSelectionAwareness(provider, {
    activePageId: pageId,
    publish: publishSelection,
  });
  const remoteSelections = useMemo(() => {
    if (remoteSelectionsRaw.length === 0) return undefined;
    const map = new Map<string, RemoteSelector>();
    for (const peer of remoteSelectionsRaw) {
      if (peer.activePageId !== pageId) continue;
      for (const id of peer.selectedLayerIds) {
        if (!map.has(id)) map.set(id, { userName: peer.userName, color: peer.color });
      }
    }
    return map.size > 0 ? map : undefined;
  }, [remoteSelectionsRaw, pageId]);

  const elementHandlers = useCanvasElementHandlers({
    config,
    state,
    setState,
    actions,
    layout,
    callbacks,
    selectElement,
    updateElementPosition,
    saveToHistory,
    debouncedSaveToHistory,
    setTextPreview,
  });

  // The page as the canvas draws it: the text edit in progress laid over `state`. Only drawing
  // reads this; everything that persists, emits, records or measures the page reads `state`.
  const drawnState = useMemo(
    () => (textPreview ? ({ ...state, ...textPreview } as TState) : state),
    [state, textPreview]
  );
  const canvasItems = useMemo(() => buildCanvasItems(config, drawnState), [config, drawnState]);

  const sortedRenderList = useMemo(
    () => buildSortedRenderList(canvasItems, state.layerOrder ?? []),
    [canvasItems, state.layerOrder]
  );

  // The doors read the page at call time, not from a render closure: a menu
  // or key acts on what is on screen now.
  const commandInputsRef = useRef({ layout, sortedRenderList, actions });
  useLayoutEffect(() => {
    commandInputsRef.current = { layout, sortedRenderList, actions };
  }, [layout, sortedRenderList, actions]);
  const logicalScale = stageWidth / referenceWidth;
  const announce = useAnnounce();
  const commands = useMemo(
    () =>
      createCanvasCommands<TState>({
        store,
        getState: getCommittedState,
        setState,
        saveToHistory,
        runHistoryBatch,
        getActions: () => commandInputsRef.current.actions,
        template: (id) =>
          findTemplateEntry(
            config.elements,
            getCommittedState(),
            commandInputsRef.current.layout,
            id
          ),
        getRenderList: () => commandInputsRef.current.sortedRenderList,
        getStage: () => stageRef.current?.getStage() ?? null,
        logicalScale: () => logicalScale,
        // Die Tür liest nur id, Typ und Positionsschlüssel; der Zustandstyp der Config spielt dort keine Rolle.
        getElements: () => config.elements as readonly CanvasElementConfig[],
        getLayout: () => commandInputsRef.current.layout,
        isReadOnly: () => !interactive,
        getPageSize: () => ({ width: referenceWidth, height: referenceHeight }),
        announce,
      }),
    [
      store,
      setState,
      saveToHistory,
      runHistoryBatch,
      config.elements,
      logicalScale,
      interactive,
      referenceWidth,
      referenceHeight,
      announce,
      getCommittedState,
      stageRef,
    ]
  );

  // The multi-selection transformer asks this when the selection changes, so a
  // selection change never re-renders the canvas.
  const canRotateSelection = useCallback(() => commands.capabilities().canRotate, [commands]);

  return {
    config,
    layout,
    drawnState,
    sortedRenderList,
    elementHandlers,
    interactions,
    commands,
    commandInputsRef,
    canRotateSelection,
    remoteSelections,
    isFontAvailable,
    referenceWidth,
    referenceHeight,
  };
}
