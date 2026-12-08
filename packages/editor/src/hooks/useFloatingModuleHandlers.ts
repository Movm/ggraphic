// SPDX-License-Identifier: AGPL-3.0-only
import { type BindingRef, type Bindings } from '@ggraphic/core';
import { withoutAccentColors } from '@ggraphic/schema';
import { useCallback } from 'react';

import { imageLookPatch, type ImageLookId } from '../utils/imageLook.js';
import { withTemplateTextAlign, type TextAlign } from '../utils/textAlign.js';

import { bindPatch, withPageColor } from '../brand/bindPick.js';
import { hostElementKind, updateHostInstance } from '../utils/elementKinds.js';

import type { OptionalCanvasActions } from './useCanvasElementHandlers.js';
import type { FloatingModuleState } from './useFloatingModuleState.js';
import type { BaseCanvasState } from '../configs/factory/baseTypes.js';
import type { FullCanvasConfig } from '../configs/types.js';
import type { GradientFill } from '../utils/gradientFill.js';

/** Partial shadow patch shared by shape/text/user-image update actions. */
export interface ShadowPatch {
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  shadowOpacity?: number;
}

/**
 * Floating Module Handlers - Handlers for floating toolbar interactions
 *
 * Manages color, opacity, and other floating toolbar control changes
 * for different element types (text, image, shape, icon, illustration).
 *
 * `TState` is constrained to `Partial<BaseCanvasState>` so per-config state
 * shapes still satisfy it (every config carries an optional
 * `additionalTexts: AdditionalText[]`), while array access here stays
 * type-safe without a lookup helper.
 */

export interface UseFloatingModuleHandlersOptions<
  TState extends Partial<BaseCanvasState>,
  TActions extends OptionalCanvasActions = OptionalCanvasActions,
> {
  activeFloatingModule: FloatingModuleState | null;
  actions: TActions;
  config: FullCanvasConfig<TState, TActions>;
  state: TState;
  setState: (partial: Partial<TState> | ((prev: TState) => TState)) => void;
  debouncedSaveToHistory: (state: TState) => void;
  /**
   * The host's `on<Key>Change` callbacks. A template text field reaches the page document only
   * through its own callback, so a colour pick that also rewrites the field's text calls it.
   */
  callbacks?: Record<string, ((val: unknown) => void) | undefined>;
}

export interface UseFloatingModuleHandlersResult {
  handleColorSelect: (color: string, ref?: BindingRef) => void;
  handleOpacityChange: (id: string, opacity: number, type: string) => void;
  handleShadowChange: (id: string, patch: ShadowPatch, type: string) => void;
  handleOutlineChange: (id: string, patch: { stroke?: string; strokeWidth?: number }) => void;
  handleBlurChange: (id: string, blur: number) => void;
  handleImageLookChange: (id: string, look: ImageLookId) => void;
  /** The alt text of a picture: an own image's `alt`, a template picture's `altKey` value. */
  handleImageAltChange: (id: string, alt: string) => void;
  handleGradientSelect: (gradient: GradientFill | null) => void;
  handleTextAlignChange: (id: string, align: TextAlign) => void;
}

/** The bindings of the instance `id` in `state`, from whichever collection holds it. */
function bindOf(state: Partial<BaseCanvasState>, id: string): Bindings | undefined {
  const lists = [
    state.shapeInstances,
    state.additionalTexts,
    state.illustrationInstances,
    state.pillBadgeInstances,
    state.circleBadgeInstances,
    state.userImageInstances,
  ];
  for (const list of lists) {
    const found = (list as { id: string; bind?: Bindings }[] | undefined)?.find((e) => e.id === id);
    if (found) return found.bind;
  }
  return state.iconStates?.[id]?.bind;
}

/**
 * Hook to handle floating toolbar interactions
 */
export function useFloatingModuleHandlers<
  TState extends Partial<BaseCanvasState>,
  TActions extends OptionalCanvasActions = OptionalCanvasActions,
>(options: UseFloatingModuleHandlersOptions<TState, TActions>): UseFloatingModuleHandlersResult {
  const {
    activeFloatingModule,
    actions,
    config,
    state,
    setState,
    debouncedSaveToHistory,
    callbacks,
  } = options;

  const handleColorSelect = useCallback(
    (color: string, ref?: BindingRef) => {
      if (!activeFloatingModule) return;
      // The pick binds the field to the swatch's role, or takes the field off the brand.
      const bindOfModule = () => bindOf(state, activeFloatingModule.data.id);
      const pick = (field: string) => bindPatch(bindOfModule(), field, color, ref);

      if (activeFloatingModule.type === 'shape') {
        if (actions.updateShape) {
          // Picking a solid color clears any gradient fill.
          actions.updateShape(activeFloatingModule.data.id, {
            fill: color,
            fillGradient: null,
            ...pick('fill'),
          });
        }
      } else if (activeFloatingModule.type === 'icon') {
        if (actions.updateIcon) {
          actions.updateIcon(activeFloatingModule.data.id, { color, ...pick('color') });
        }
      } else if (activeFloatingModule.type === 'illustration') {
        if (actions.updateIllustration) {
          actions.updateIllustration(activeFloatingModule.data.id, { color, ...pick('color') });
        }
      } else if (activeFloatingModule.type === 'text') {
        const id = activeFloatingModule.data.id;

        // The text colour of the whole element is the colour of the whole text: a coloured
        // accent (the colour of a part) would cover it and leave the pick without effect.
        const additionalTexts = state.additionalTexts ?? [];
        const text = additionalTexts.find((t) => t.id === id);
        if (text) {
          if (actions.updateAdditionalText) {
            const recoloured =
              typeof text.text === 'string' ? withoutAccentColors(text.text) : text.text;
            actions.updateAdditionalText(id, {
              fill: color,
              fillGradient: null,
              ...pick('fill'),
              ...(recoloured !== text.text ? { text: recoloured } : {}),
            });
          }
          return;
        }

        const elementConfig = config.elements.find((e) => e.id === id);
        if (elementConfig && elementConfig.type === 'text') {
          const fillStateKey = elementConfig.fillStateKey as string | undefined;
          if (fillStateKey) {
            const { textKey } = elementConfig;
            const current = (state as Record<string, unknown>)[textKey];
            const recoloured = typeof current === 'string' ? withoutAccentColors(current) : current;
            const changesText = recoloured !== current;
            // Boundary: `textKey` names a string field of this config's state.
            const next = {
              ...withPageColor(state, fillStateKey, color, ref),
              ...(changesText ? { [textKey]: recoloured } : {}),
            } as TState;
            setState(() => next);
            debouncedSaveToHistory(next);
            if (changesText) {
              const callbackKey = `on${textKey.charAt(0).toUpperCase()}${textKey.slice(1)}Change`;
              callbacks?.[callbackKey]?.(recoloured);
            }
          }
        }
      } else if (activeFloatingModule.type === 'image') {
        const id = activeFloatingModule.data.id;
        const elementConfig = config.elements.find((e) => e.id === id);
        if (elementConfig && elementConfig.type === 'image') {
          const fillStateKey = elementConfig.fillStateKey as string | undefined;
          if (fillStateKey) {
            const next = withPageColor(state, fillStateKey, color, ref);
            setState(() => next);
            debouncedSaveToHistory(next);
          }
        }
      } else if (activeFloatingModule.type === 'background') {
        const id = activeFloatingModule.data.id;
        const elementConfig = config.elements.find((e) => e.id === id);
        if (elementConfig && elementConfig.type === 'background') {
          const fillStateKey = elementConfig.fillStateKey as string | undefined;
          const colorKey = (elementConfig as { colorKey?: string }).colorKey;
          const stateKey = fillStateKey || colorKey;
          if (stateKey) {
            const next = withPageColor(state, stateKey, color, ref);
            setState(() => next);
            debouncedSaveToHistory(next);
          }
        }
      } else if (activeFloatingModule.type === 'pill-badge') {
        actions.updatePillBadge?.(activeFloatingModule.data.id, {
          backgroundColor: color,
          ...pick('backgroundColor'),
        });
      } else if (activeFloatingModule.type === 'circle-badge') {
        actions.updateCircleBadge?.(activeFloatingModule.data.id, {
          backgroundColor: color,
          ...pick('backgroundColor'),
        });
      }
    },
    [
      activeFloatingModule,
      actions,
      config.elements,
      state,
      setState,
      debouncedSaveToHistory,
      callbacks,
    ]
  );

  const handleOpacityChange = useCallback(
    (id: string, opacity: number, type: string) => {
      if (type === 'shape') {
        if (actions.updateShape) {
          actions.updateShape(id, { opacity });
        }
      } else if (type === 'illustration') {
        if (actions.updateIllustration) {
          actions.updateIllustration(id, { opacity });
        }
      } else if (type === 'icon') {
        if (actions.updateIcon) {
          actions.updateIcon(id, { opacity });
        }
      } else if (type === 'asset') {
        if (actions.updateAsset) {
          actions.updateAsset(id, { opacity });
        }
      } else if (type === 'text') {
        const additionalTexts = state.additionalTexts ?? [];
        if (additionalTexts.find((t) => t.id === id)) {
          if (actions.updateAdditionalText) {
            actions.updateAdditionalText(id, { opacity });
          }
          return;
        }

        const elementConfig = config.elements.find((e) => e.id === id);
        if (elementConfig && elementConfig.type === 'text') {
          const opacityStateKey = elementConfig.opacityStateKey as string | undefined;
          if (opacityStateKey) {
            const next = { ...state, [opacityStateKey]: opacity };
            setState(() => next);
            debouncedSaveToHistory(next);
          }
        }
      } else if (type === 'image') {
        const elementConfig = config.elements.find((e) => e.id === id);
        if (elementConfig && elementConfig.type === 'image') {
          const opacityStateKey = elementConfig.opacityStateKey as string | undefined;
          if (opacityStateKey) {
            const next = { ...state, [opacityStateKey]: opacity };
            setState(() => next);
            debouncedSaveToHistory(next);
          }
        }
      } else if (type === 'background') {
        const elementConfig = config.elements.find((e) => e.id === id);
        if (elementConfig && elementConfig.type === 'background') {
          const opacityStateKey = elementConfig.opacityStateKey as string | undefined;
          if (opacityStateKey) {
            const next = { ...state, [opacityStateKey]: opacity };
            setState(() => next);
            debouncedSaveToHistory(next);
          }
        }
      } else if (type === 'user-image') {
        if (actions.updateUserImage) {
          actions.updateUserImage(id, { opacity });
        }
      } else if (type === 'pill-badge') {
        actions.updatePillBadge?.(id, { opacity });
      } else if (type === 'circle-badge') {
        actions.updateCircleBadge?.(id, { opacity });
      } else if (type === 'chart') {
        actions.updateChart?.(id, { opacity });
      } else {
        // A host kind's module is named after it; its opacity goes through its update action.
        const host = hostElementKind(type);
        if (host) updateHostInstance(actions, host, id, { opacity });
      }
    },
    [actions, config.elements, state, setState, debouncedSaveToHistory]
  );

  const handleShadowChange = useCallback(
    (id: string, patch: ShadowPatch, type: string) => {
      // The shadow swatches carry no role: a picked colour takes the field off the brand.
      const unbound = {
        ...patch,
        ...(patch.shadowColor !== undefined &&
          bindPatch(bindOf(state, id), 'shadowColor', patch.shadowColor)),
      };
      if (type === 'shape') {
        actions.updateShape?.(id, unbound);
      } else if (type === 'user-image') {
        actions.updateUserImage?.(id, unbound);
      } else if (type === 'text') {
        const additionalTexts = state.additionalTexts ?? [];
        if (additionalTexts.find((t) => t.id === id)) {
          actions.updateAdditionalText?.(id, unbound);
        }
      }
    },
    [actions, state]
  );

  const handleOutlineChange = useCallback(
    (id: string, patch: { stroke?: string; strokeWidth?: number }) => {
      const additionalTexts = state.additionalTexts ?? [];
      if (additionalTexts.find((t) => t.id === id)) {
        // The outline swatches carry no role: a picked colour takes the field off the brand.
        actions.updateAdditionalText?.(id, {
          ...patch,
          ...(patch.stroke !== undefined && bindPatch(bindOf(state, id), 'stroke', patch.stroke)),
        });
      }
    },
    [actions, state]
  );

  const handleBlurChange = useCallback(
    (id: string, blur: number) => {
      actions.updateUserImage?.(id, { blur });
    },
    [actions]
  );

  // One updateUserImage call: one history entry per choice.
  const handleImageLookChange = useCallback(
    (id: string, look: ImageLookId) => {
      const img = state.userImageInstances?.find((u) => u.id === id);
      if (!img) return;
      actions.updateUserImage?.(
        id,
        imageLookPatch(
          look,
          img,
          typeof state.brandScheme === 'string' ? state.brandScheme : null,
          config.brand
        )
      );
    },
    [actions, state, config.brand]
  );

  // Typed text: one history entry per pause, like any typed field.
  const handleImageAltChange = useCallback(
    (id: string, alt: string) => {
      if (state.userImageInstances?.some((u) => u.id === id)) {
        actions.updateUserImage?.(id, { alt });
        return;
      }
      const element = config.elements.find((e) => e.id === id);
      if (element?.type !== 'image' || !element.altKey) return;
      const altKey = element.altKey;
      setState((prev) => ({ ...prev, [altKey]: alt }));
      // The argument is ignored: the entry snapshots the committed state.
      debouncedSaveToHistory(state);
    },
    [actions, config.elements, state, setState, debouncedSaveToHistory]
  );

  const handleGradientSelect = useCallback(
    (gradient: GradientFill | null) => {
      if (!activeFloatingModule) return;
      const id = activeFloatingModule.data.id;
      if (activeFloatingModule.type === 'shape') {
        // A gradient the user picks replaces a shade and a glow; clearing it leaves them be.
        actions.updateShape?.(
          id,
          gradient
            ? { fillGradient: gradient, shade: null, glow: false }
            : { fillGradient: gradient }
        );
      } else if (activeFloatingModule.type === 'text') {
        const additionalTexts = state.additionalTexts ?? [];
        if (additionalTexts.find((t) => t.id === id)) {
          actions.updateAdditionalText?.(id, { fillGradient: gradient });
        }
      }
    },
    [activeFloatingModule, actions, state]
  );

  const handleTextAlignChange = useCallback(
    (id: string, align: TextAlign) => {
      const additionalTexts = state.additionalTexts ?? [];
      if (additionalTexts.find((t) => t.id === id)) {
        actions.updateAdditionalText?.(id, { align });
        return;
      }

      // Vorlagen-Texte haben ihre Ausrichtung in der Config; die Wahl steht je
      // Element-ID im Zustand (`utils/textAlign.ts`). Vom Vorzustand aus: ein
      // Klick in die Leiste beendet eine offene Textbearbeitung, und deren
      // Text darf hier nicht überschrieben werden.
      const elementConfig = config.elements.find((e) => e.id === id);
      if (elementConfig && elementConfig.type === 'text') {
        setState((prev) => ({
          ...prev,
          templateTextAligns: withTemplateTextAlign(prev, id, align),
        }));
        // The argument is ignored: the entry snapshots the committed state.
        debouncedSaveToHistory(state);
      }
    },
    [actions, config.elements, state, setState, debouncedSaveToHistory]
  );

  return {
    handleColorSelect,
    handleOpacityChange,
    handleShadowChange,
    handleOutlineChange,
    handleBlurChange,
    handleImageLookChange,
    handleImageAltChange,
    handleGradientSelect,
    handleTextAlignChange,
  };
}
