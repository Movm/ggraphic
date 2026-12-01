// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest';

import { BOARD_COLORS } from '../boardColors.js';
import { BOARD_SELECT_TOOL_ID, getBoardTools, type BoardToolContext } from '../tools.js';
import { registerWhiteboardConfig } from '../whiteboardConfig.js';
import {
  STICKY_COLORS,
  STICKY_STATE_KEY,
  registerStickyNoteKind,
  stickyNoteTool,
  type StickyNote,
} from './stickyNote.js';
import { pagePersistedStateKeys } from '../../collab/pageElementStateKeys.js';
import { loadCanvasConfig } from '../../configs/configLoader.js';
import { registerKindRenderers, renderKindItem } from '../../components/kindRenderers.js';
import { hostElementKind } from '../../utils/elementKinds.js';
import { messages } from '../../i18n/messages.js';
import { layerLabel } from '../../utils/layerLabels.js';

const note = (over: Partial<StickyNote> = {}): StickyNote => ({
  id: 'n1',
  x: 100,
  y: 120,
  width: 200,
  height: 200,
  color: 'yellow',
  text: 'Idea',
  ...over,
});

describe('sticky note kind', () => {
  it('keeps the permanent colour ids and state key', () => {
    expect([...STICKY_COLORS]).toEqual([
      'yellow',
      'peach',
      'pink',
      'green',
      'blue',
      'purple',
      'white',
    ]);
    expect(STICKY_STATE_KEY).toBe('stickyNotes');
    expect(Object.keys(BOARD_COLORS.sticky).sort()).toEqual([...STICKY_COLORS].sort());
  });

  it('registers once, however often it is called', () => {
    registerStickyNoteKind();
    const first = hostElementKind('stickyNote');
    expect(first?.stateKey).toBe('stickyNotes');
    registerStickyNoteKind();
    expect(hostElementKind('stickyNote')).toBe(first);
    expect(getBoardTools().filter((t) => t.id === 'sticky')).toHaveLength(1);
  });

  it('keeps its renderer when a host registers renderers of other kinds afterwards', () => {
    registerStickyNoteKind();
    registerKindRenderers({});
    registerKindRenderers({ other: () => null } as never);
    const ctx = { handlers: { actions: {} } } as never;
    expect(renderKindItem({ id: 'n1', type: 'stickyNote', data: note() } as never, ctx)).not.toBe(
      null
    );
  });

  it('duplicates shifted by the offset, with the new id', () => {
    registerStickyNoteKind();
    const copy = hostElementKind('stickyNote')!.duplicate!(
      note(),
      'n2' as never,
      {
        x: 24,
        y: 24,
      } as never
    );
    expect(copy).toEqual(note({ id: 'n2', x: 124, y: 144 }));
  });

  it('shows its text as layer content, and a neutral name when empty', () => {
    registerStickyNoteKind();
    const kind = hostElementKind('stickyNote')!;
    expect(kind.layerContent!(note({ text: ' Buy milk ' }) as never)).toBe('Buy milk');
    expect(layerLabel({ id: 'n1', type: 'stickyNote', data: note() } as never, {})).toContain(
      'Idea'
    );
    expect(
      layerLabel({ id: 'n1', type: 'stickyNote', data: note({ text: '' }) } as never, {})
    ).toBe(messages().board.stickyNote);
  });

  it('survives a reload: the whiteboard page carries and persists the list', async () => {
    registerStickyNoteKind();
    registerWhiteboardConfig();
    expect(pagePersistedStateKeys()).toContain('stickyNotes');
    const config = await loadCanvasConfig('whiteboard');
    const state = config.createInitialState({ stickyNotes: [note()] }) as Record<string, unknown>;
    expect(state.stickyNotes).toEqual([note()]);
    expect(config.createInitialState({}).stickyNotes).toEqual([]);
  });

  it('gives the page actions to add, update and remove a note', async () => {
    registerStickyNoteKind();
    registerWhiteboardConfig();
    const config = await loadCanvasConfig('whiteboard');
    let state = config.createInitialState({ stickyNotes: [note()] }) as Record<string, unknown>;
    const actions = config.createActions(
      () => state,
      (partial: unknown) => {
        state =
          typeof partial === 'function' ? partial(state) : { ...state, ...(partial as object) };
      },
      () => {},
      () => {},
      {}
    ) as Record<string, (...a: unknown[]) => void>;
    actions.updateStickyNote!('n1', { text: 'Changed' });
    expect((state.stickyNotes as StickyNote[])[0]!.text).toBe('Changed');
    actions.removeStickyNote!('n1');
    expect(state.stickyNotes).toEqual([]);
  });
});

describe('sticky tool', () => {
  const ctx = () => {
    const c = {
      camera: { x: 0, y: 0, zoom: 1 },
      readOnly: false,
      addElement: vi.fn(() => 'new-id'),
      select: vi.fn(),
      editText: vi.fn(),
      setActiveTool: vi.fn(),
      setPreview: vi.fn(),
    };
    return c as typeof c & BoardToolContext;
  };
  const at = (x: number, y: number) => ({
    world: { x, y },
    screen: { x, y },
    shift: false,
    alt: false,
    mod: false,
    pressure: 0.5,
    targetId: null,
  });

  it('places a 200x200 yellow note centred on the click and opens its editor', () => {
    const c = ctx();
    stickyNoteTool.onPointerDown!(at(300, 400), c);
    stickyNoteTool.onPointerUp!(at(300, 400), c);
    expect(c.addElement).toHaveBeenCalledWith('stickyNote', {
      x: 300,
      y: 400,
      width: 200,
      height: 200,
      color: 'yellow',
      text: '',
    });
    expect(c.select).toHaveBeenCalledWith(['new-id']);
    expect(c.setActiveTool).toHaveBeenCalledWith(BOARD_SELECT_TOOL_ID);
    expect(c.editText).toHaveBeenCalledWith('new-id');
  });

  it('a cancelled gesture adds nothing and clears the preview', () => {
    const c = ctx();
    stickyNoteTool.onPointerDown!(at(10, 10), c);
    stickyNoteTool.onPointerMove!(at(12, 12), c);
    expect(c.setPreview).toHaveBeenCalled();
    stickyNoteTool.onPointerCancel!(at(12, 12), c);
    expect(c.addElement).not.toHaveBeenCalled();
    expect(c.setPreview).toHaveBeenLastCalledWith(null);
  });
});
