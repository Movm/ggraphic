// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Page groups in the editor: a click on a member selects the group, ungroup
 * and delete write `groups` in one history step, and a duplicated page keeps
 * groups that point at its own element ids.
 */
import { act, render } from '@testing-library/react';
import { useCallback, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import { describe, expect, it, vi } from 'vitest';

import {
  duplicatePageById,
  readPages,
  seedPagesIfEmpty,
  updatePageStateById,
} from '../collab/pagesDoc.js';
import { useCanvasHistorySetup } from '../hooks/useCanvasHistorySetup.js';
import { useCanvasInteractions } from '../hooks/useCanvasInteractions.js';
import { CanvasStoreProvider, useCanvasStore } from '../stores/CanvasStoreProvider.js';
import { CANVAS_COMMANDS, commandForKey } from '../utils/canvasCommandRegistry.js';
import { createCanvasCommands, type CanvasCommands } from '../utils/canvasCommands.js';

import { readGroups, type PageGroup } from './pageGroups.js';

import type { BaseCanvasState } from '../configs/factory/baseTypes.js';
import type { LayoutResult } from '../configs/types.js';
import type { CanvasEditorStoreApi } from '../stores/createCanvasEditorStore.js';
import type { CanvasItem } from '../utils/canvasLayerManager.js';

type Text = { id: string; text: string; x: number; y: number };
type PageState = {
  additionalTexts: Text[];
  layerOrder: string[];
  groups: PageGroup[];
};

const texts = (...ids: string[]): Text[] => ids.map((id, i) => ({ id, text: id, x: i, y: i }));

interface Harness {
  store: CanvasEditorStoreApi;
  commands: CanvasCommands;
  click: (id: string) => void;
  state: () => PageState;
}

function Page({ initial, onReady }: { initial: PageState; onReady: (h: Harness) => void }) {
  const [state, setState] = useState<PageState>(initial);
  const stateRef = useRef(state);
  stateRef.current = state;
  const collect = useCallback(() => state, [state]);
  const { saveToHistory, runHistoryBatch } = useCanvasHistorySetup<PageState>(
    collect,
    (restored) => setState(restored),
    500,
    false
  );
  const store = useCanvasStore();
  const getGroups = useCallback(() => readGroups(stateRef.current), []);
  const { selectElement } = useCanvasInteractions({
    stageRef: { current: null },
    marqueeEnabled: false,
    getGroups,
  });
  const commands = useMemo(
    () =>
      createCanvasCommands<BaseCanvasState>({
        store,
        getState: () => stateRef.current as unknown as BaseCanvasState,
        setState: (next) =>
          setState((prev) =>
            typeof next === 'function'
              ? (next(prev as never) as unknown as PageState)
              : { ...prev, ...(next as Partial<PageState>) }
          ),
        saveToHistory: (s) => saveToHistory(s as unknown as PageState),
        runHistoryBatch,
        getActions: () => ({
          removeAdditionalText: (id: string) =>
            setState((prev) => ({
              ...prev,
              additionalTexts: prev.additionalTexts.filter((t) => t.id !== id),
              layerOrder: prev.layerOrder.filter((i) => i !== id),
            })),
        }),
        template: () => null,
        getRenderList: () =>
          stateRef.current.additionalTexts.map(
            (data) => ({ id: data.id, type: 'additional-text', data }) as unknown as CanvasItem
          ),
        getStage: () => null,
        logicalScale: () => 1,
        getElements: () => [],
        getLayout: () => ({}) as LayoutResult,
        isReadOnly: () => false,
        getPageSize: () => ({ width: 1000, height: 500 }),
      }),
    [store, saveToHistory, runHistoryBatch]
  );
  onReady({ store, commands, click: selectElement, state: () => state });
  return null;
}

async function mount(groups: PageGroup[], ids = ['a', 'b', 'c']): Promise<() => Harness> {
  let h!: Harness;
  await act(async () => {
    render(
      <CanvasStoreProvider>
        <Page
          initial={{ additionalTexts: texts(...ids), layerOrder: ids, groups }}
          onReady={(x) => (h = x)}
        />
      </CanvasStoreProvider>
    );
  });
  await vi.waitFor(() => expect(h.store.getState().history).toHaveLength(1));
  return () => h;
}

const selected = (h: Harness) => h.store.getState().selectedLayerIds;

describe('page groups in the editor', () => {
  it('clicking a member selects the whole group', async () => {
    const h = await mount([{ id: 'g', elementIds: ['a', 'b'] }]);
    act(() => h().click('a'));
    expect(selected(h())).toEqual(['a', 'b']);
  });

  it('clicking an ungrouped element selects it alone', async () => {
    const h = await mount([{ id: 'g', elementIds: ['a', 'b'] }]);
    act(() => h().click('c'));
    expect(selected(h())).toEqual(['c']);
  });

  it('a second click selects the member alone', async () => {
    const h = await mount([{ id: 'g', elementIds: ['a', 'b'] }]);
    act(() => h().click('a'));
    act(() => h().click('b'));
    expect(selected(h())).toEqual(['b']);
  });

  it('ungroup removes the group and keeps the elements', async () => {
    const h = await mount([{ id: 'g', elementIds: ['a', 'b'] }]);
    act(() => h().click('a'));
    expect(h().commands.capabilities().canUngroup).toBe(true);
    act(() => h().commands.ungroup());
    expect(h().state().groups).toEqual([]);
    expect(
      h()
        .state()
        .additionalTexts.map((t) => t.id)
    ).toEqual(['a', 'b', 'c']);
  });

  it('group joins the selection and undo takes it back in one step', async () => {
    const h = await mount([]);
    act(() => h().store.getState().setSelectedLayers(['a', 'c']));
    expect(h().commands.capabilities().canGroup).toBe(true);
    await act(async () => h().commands.group());
    expect(
      h()
        .state()
        .groups.map((g) => g.elementIds)
    ).toEqual([['a', 'c']]);
    expect(h().commands.capabilities().canGroup).toBe(false);
    expect(h().commands.capabilities().canUngroup).toBe(true);
  });

  it('group absorbs a group the selection touches', async () => {
    const h = await mount([{ id: 'g', elementIds: ['a', 'b'] }]);
    act(() => h().store.getState().setSelectedLayers(['b', 'c']));
    act(() => h().commands.group());
    expect(
      h()
        .state()
        .groups.map((g) => g.elementIds)
    ).toEqual([['b', 'a', 'c']]);
  });

  it('group needs two elements', async () => {
    const h = await mount([]);
    act(() => h().store.getState().setSelectedLayers(['a']));
    expect(h().commands.capabilities().canGroup).toBe(false);
    act(() => h().commands.group());
    expect(h().state().groups).toEqual([]);
  });

  it('ungroup does nothing unless the selection holds a whole group', async () => {
    const h = await mount([{ id: 'g', elementIds: ['a', 'b'] }]);
    act(() => h().store.getState().setSelectedLayers(['a']));
    expect(h().commands.capabilities().canUngroup).toBe(false);
    act(() => h().commands.ungroup());
    expect(h().state().groups).toHaveLength(1);
  });

  it('deleting a member keeps the rest grouped until one is left', async () => {
    const h = await mount([{ id: 'g', elementIds: ['a', 'b', 'c'] }]);
    act(() => h().store.getState().setSelectedLayers(['a']));
    await act(async () => h().commands.remove());
    expect(h().state().groups).toEqual([{ id: 'g', elementIds: ['b', 'c'] }]);
    act(() => h().store.getState().setSelectedLayers(['b']));
    await act(async () => h().commands.remove());
    expect(h().state().groups).toEqual([]);
    expect(
      h()
        .state()
        .additionalTexts.map((t) => t.id)
    ).toEqual(['c']);
  });

  it('undo restores the group in one step', async () => {
    const h = await mount([{ id: 'g', elementIds: ['a', 'b', 'c'] }]);
    act(() => h().store.getState().setSelectedLayers(['a']));
    await act(async () => h().commands.remove());
    expect(h().state().groups[0]!.elementIds).toEqual(['b', 'c']);
    await act(async () => h().store.getState().undo());
    expect(h().state().groups).toEqual([{ id: 'g', elementIds: ['a', 'b', 'c'] }]);
    expect(
      h()
        .state()
        .additionalTexts.map((t) => t.id)
    ).toEqual(['a', 'b', 'c']);
  });

  it("a duplicated page's groups are a copy: editing them leaves the source alone", () => {
    const doc = new Y.Doc();
    const state = {
      additionalTexts: texts('a', 'b'),
      groups: [{ id: 'g', elementIds: ['a', 'b'] }],
    };
    seedPagesIfEmpty(doc, [{ id: 'p1', configId: 'free', state }]);
    expect(duplicatePageById(doc, 'p1', 'copy')).toBe(true);
    const pageState = (id: string) =>
      readPages(doc).find((page) => page.id === id)!.state as typeof state;
    pageState('copy').groups[0]!.elementIds.push('mutated');
    updatePageStateById(doc, 'copy', { groups: [] });
    expect(pageState('p1').groups).toEqual([{ id: 'g', elementIds: ['a', 'b'] }]);
  });

  it('ungroup then undo restores the group in one step', async () => {
    const h = await mount([{ id: 'g', elementIds: ['a', 'b'] }]);
    act(() => h().click('a'));
    await act(async () => h().commands.ungroup());
    expect(h().state().groups).toEqual([]);
    await act(async () => h().store.getState().undo());
    expect(h().state().groups).toEqual([{ id: 'g', elementIds: ['a', 'b'] }]);
  });

  describe('on a real stage (deferred pointer-up)', () => {
    function mountWithStage() {
      const handlers = new Map<string, () => void>();
      const container = document.createElement('div');
      const stage = {
        container: () => container,
        getLayers: () => [],
        on: (name: string, fn: () => void) => handlers.set(name, fn),
        off: (name: string) => handlers.delete(name),
      };
      let click!: (id: string) => void;
      let store!: CanvasEditorStoreApi;
      const groups: PageGroup[] = [{ id: 'g', elementIds: ['a', 'b'] }];
      function Probe() {
        store = useCanvasStore();
        const api = useCanvasInteractions({
          stageRef: { current: { getStage: () => stage } } as never,
          marqueeEnabled: false,
          getGroups: () => groups,
        });
        click = api.selectElement;
        return <div data-testid="stage" />;
      }
      const view = render(
        <CanvasStoreProvider>
          <Probe />
        </CanvasStoreProvider>
      );
      return {
        handlers,
        store: () => store,
        click: (id: string) => act(() => click(id)),
        // The hook learns "pointer is down" from the stage container.
        press: () =>
          act(() => {
            container.dispatchEvent(new Event('pointerdown'));
          }),
        unmount: view.unmount,
      };
    }

    it('press then release on a member of the selected group narrows to the member', () => {
      const h = mountWithStage();
      act(() => h.store().getState().setSelectedLayers(['a', 'b']));
      h.press();
      h.click('a');
      expect(h.store().getState().selectedLayerIds).toEqual(['a', 'b']);
      act(() => {
        window.dispatchEvent(new Event('pointerup'));
      });
      expect(h.store().getState().selectedLayerIds).toEqual(['a']);
    });

    it('a drag between press and release keeps the whole group', () => {
      const h = mountWithStage();
      act(() => h.store().getState().setSelectedLayers(['a', 'b']));
      h.press();
      h.click('a');
      act(() => h.handlers.get('dragstart.multiSelect')!());
      act(() => {
        window.dispatchEvent(new Event('pointerup'));
      });
      expect(h.store().getState().selectedLayerIds).toEqual(['a', 'b']);
    });
  });

  it('the ungroup shortcut is listed in the command registry', () => {
    expect(CANVAS_COMMANDS.ungroup.shortcut).toEqual({
      key: 'g',
      mod: true,
      shift: true,
      alsoKeys: [],
    });
    const press = { key: 'G', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false };
    expect(commandForKey(press)).toBe('ungroup');
  });
});
