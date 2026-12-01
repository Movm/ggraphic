// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A host kind of its own on a board, on the SHIPPED `whiteboard` template: registered through
 * `registerElementKind` and `registerKindRenderers` alone, with no template of its own. Its list
 * rides in the page state, its update and remove actions come with the registration, and a board
 * tool adds it.
 */
import { act, render, waitFor } from '@testing-library/react';
import Konva from 'konva';
import { createElement, useEffect } from 'react';
import { Rect } from 'react-konva';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';

import { BoardSurface, WHITEBOARD_CONFIG_ID, type BoardChromeApi } from './BoardSurface.js';
import { registerBoardTool, type BoardTool } from './tools.js';
import { registerWhiteboardConfig } from './whiteboardConfig.js';
import { readPages } from '../collab/pagesDoc.js';
import { registerKindRenderers } from '../components/kindRenderers.js';
import { loadCanvasConfig } from '../configs/configLoader.js';
import { installNapiStageBridge } from '../testing/napiStageBridge.js';
import { registerElementKind } from '../utils/elementKinds.js';

interface ProbeCard {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

declare module '../utils/canvasItem.js' {
  interface HostElementKinds {
    probeCard: { stateKey: 'probeCards'; data: ProbeCard; payload: Record<string, never> };
  }
}
declare module '../hooks/useCanvasElementHandlers.js' {
  interface HostCanvasActions {
    updateProbeCard?(id: string, patch: Partial<ProbeCard>): void;
    removeProbeCard?(id: string): void;
  }
}

vi.mock('use-image', async () => {
  const { Image, createCanvas } = await import('@napi-rs/canvas');
  const bitmap = new Image();
  bitmap.src = createCanvas(4, 4).toBuffer('image/png');
  return { default: (url: string) => (url ? [bitmap, 'loaded'] : [undefined, 'loading']) };
});
Object.defineProperty(document, 'fonts', {
  configurable: true,
  value: { check: () => true, load: async () => [], ready: Promise.resolve(), add() {} },
});

const probeTool: BoardTool = {
  id: 'probe',
  label: () => 'Probe',
  icon: () => null,
  shortcut: 'p',
  cursor: 'crosshair',
  writes: true,
  onPointerDown(e, ctx) {
    ctx.addElement('probeCard', { x: e.world.x, y: e.world.y, width: 50, height: 50 });
  },
};

let restoreBridge: () => void;
beforeAll(() => {
  restoreBridge = installNapiStageBridge();
  registerElementKind({
    kind: 'probeCard',
    stateKey: 'probeCards',
    actions: { update: 'updateProbeCard', remove: 'removeProbeCard' },
    name: () => 'Probe',
  });
  registerKindRenderers({
    probeCard: (item) =>
      createElement(Rect, {
        key: item.id,
        id: item.id,
        x: item.data.x,
        y: item.data.y,
        width: item.data.width,
        height: item.data.height,
        fill: '#ff0000',
      }),
  });
  registerBoardTool(probeTool);
  registerWhiteboardConfig();
}, 120_000);
afterAll(() => restoreBridge());
afterEach(() => {
  Konva.stages.slice().forEach((stage) => stage.destroy());
});

describe('a custom kind on the shipped whiteboard template', () => {
  it('keeps its list through createInitialState and gets update and remove', async () => {
    const config = await loadCanvasConfig(WHITEBOARD_CONFIG_ID);
    const card: ProbeCard = { id: 'c1', x: 1, y: 2, width: 3, height: 4 };
    let state = config.createInitialState({ probeCards: [card] }) as Record<string, unknown>;
    expect(state.probeCards).toEqual([card]);
    expect(config.createInitialState({}).probeCards).toEqual([]);

    const actions = config.createActions(
      () => state,
      (partial: unknown) => {
        state =
          typeof partial === 'function' ? partial(state) : { ...state, ...(partial as object) };
      },
      () => {},
      () => {},
      {}
    ) as Record<string, (...args: unknown[]) => void>;

    actions.updateProbeCard!('c1', { x: 10 });
    expect((state.probeCards as ProbeCard[])[0]).toEqual({ ...card, x: 10 });
    state = { ...state, layerOrder: ['c1', 'other'] };
    actions.removeProbeCard!('c1');
    expect(state.probeCards).toEqual([]);
    expect(state.layerOrder).toEqual(['other']);
  });

  it('is added by a board tool and persists in the document', async () => {
    const ydoc = new Y.Doc();
    const api: { current: BoardChromeApi | null } = { current: null };
    function Probe({ chrome }: { chrome: BoardChromeApi }) {
      useEffect(() => {
        api.current = chrome;
      });
      return null;
    }
    const view = render(
      <BoardSurface
        ydoc={ydoc}
        provider={null}
        readOnly={false}
        isSynced
        label="Whiteboard"
        renderChrome={(chrome) => <Probe chrome={chrome} />}
      />
    );
    await act(async () => {});
    act(() => api.current!.setActiveTool('probe'));
    const down = new (typeof PointerEvent === 'function' ? PointerEvent : MouseEvent)(
      'pointerdown',
      { bubbles: true, cancelable: true, clientX: 30, clientY: 40 }
    );
    if (!('pointerId' in down)) Object.defineProperty(down, 'pointerId', { value: 1 });
    act(() => {
      view.getByTestId('board-surface').dispatchEvent(down);
    });

    await waitFor(
      () => {
        const state = readPages(ydoc)[0]!.state as { probeCards?: ProbeCard[] };
        expect(state.probeCards).toHaveLength(1);
      },
      { timeout: 10_000 }
    );
  });
});
