// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { WHITEBOARD_CONFIG_ID } from './BoardSurface.js';
import { registerWhiteboardConfig } from './whiteboardConfig.js';
import { loadCanvasConfig } from '../configs/configLoader.js';
import { getTemplate } from '../templates/registry.js';

describe('registerWhiteboardConfig', () => {
  it('registers the whiteboard template, once however often it is called', async () => {
    expect(getTemplate(WHITEBOARD_CONFIG_ID)).toBeUndefined();
    registerWhiteboardConfig();
    const template = getTemplate(WHITEBOARD_CONFIG_ID);
    expect(template).toBeDefined();
    registerWhiteboardConfig();
    expect(getTemplate(WHITEBOARD_CONFIG_ID)).toBe(template);

    const config = await loadCanvasConfig(WHITEBOARD_CONFIG_ID);
    expect(config.id).toBe(WHITEBOARD_CONFIG_ID);
    expect(config.elements).toEqual([]);
  });

  it('starts empty and keeps the element lists it is given', async () => {
    registerWhiteboardConfig();
    const config = await loadCanvasConfig(WHITEBOARD_CONFIG_ID);
    const empty = config.createInitialState({}) as Record<string, unknown>;
    expect(empty.shapeInstances).toEqual([]);
    expect(empty.additionalTexts).toEqual([]);

    const shape = { id: 's1' };
    const kept = config.createInitialState({ shapeInstances: [shape] }) as Record<string, unknown>;
    expect(kept.shapeInstances).toEqual([shape]);
  });

  it('gives the page the element actions every template has', async () => {
    registerWhiteboardConfig();
    const config = await loadCanvasConfig(WHITEBOARD_CONFIG_ID);
    let state = config.createInitialState({}) as Record<string, unknown>;
    const actions = config.createActions(
      () => state,
      (partial: unknown) => {
        state =
          typeof partial === 'function' ? partial(state) : { ...state, ...(partial as object) };
      },
      () => {},
      () => {},
      {}
    ) as Record<string, unknown>;
    expect(typeof actions.addShape).toBe('function');
    expect(typeof actions.updateShape).toBe('function');
    expect(typeof actions.removeShape).toBe('function');
    expect(typeof actions.updateAdditionalText).toBe('function');
  });
});
