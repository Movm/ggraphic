// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The sticky note: a coloured square of text on a board. It is a host element kind
 * (`registerElementKind`) the editor ships, brand-neutral, with the tool that places it.
 * `registerStickyNoteKind` puts the kind, its renderer and the `sticky` tool in their registries;
 * the `whiteboard` page config (`../whiteboardConfig.ts`) carries the list under `stickyNotes` and
 * supplies the actions, so a note survives a reload and is edited by its id like any element.
 *
 * `x` / `y` are the centre, as for a shape. The colour ids and the state key are stored in
 * documents and never change; the fill each id draws with is `BOARD_COLORS.sticky`, which a theme
 * overrides per id with the CSS variable `--editor-board-sticky-<id>`.
 */

import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Group, Rect, Text, Transformer } from 'react-konva';
import { PiNote } from 'react-icons/pi';
import { v4 as uuid } from 'uuid';

import { BOARD_COLORS } from '../boardColors.js';
import { BOARD_SELECT_TOOL_ID, registerBoardTool, type BoardTool } from '../tools.js';
import { withoutLayer } from '../../configs/factory/actionFactories.js';
import { LOCKED_TRANSFORMER, useIsItemLocked } from '../../components/canvasItemLock.js';
import {
  createSelectableWrapper,
  registerKindRenderers,
  type RenderCtx,
} from '../../components/kindRenderers.js';
import { messages } from '../../i18n/messages.js';
import { captureFocusOrigin, returnFocus } from '../../utils/editorFocus.js';
import { hostElementKind, registerElementKind } from '../../utils/elementKinds.js';
import { followStage } from '../../utils/followStage.js';
import { ELEMENT_TRANSFORMER } from '../../utils/orientation.js';
import { stageCssScale } from '../../utils/stageCssScale.js';
import { useTextEditorOpener } from '../../utils/textEditorOpeners.js';

import type Konva from 'konva';
import type { BoardPointerEvent, BoardToolContext } from '../tools.js';

/** The colour ids of a note, in the order a picker lists them; stored in documents (F0). */
export const STICKY_COLORS = [
  'yellow',
  'peach',
  'pink',
  'green',
  'blue',
  'purple',
  'white',
] as const;
export type StickyColorId = (typeof STICKY_COLORS)[number];

/** Where the notes of a page are stored (F0). */
export const STICKY_STATE_KEY = 'stickyNotes';

/** One note; `x` / `y` are its centre, as for a shape. */
export interface StickyNote {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: StickyColorId;
  text: string;
}

declare module '../../utils/canvasItem.js' {
  interface HostElementKinds {
    stickyNote: { stateKey: 'stickyNotes'; data: StickyNote; payload: { color: StickyColorId } };
  }
}

declare module '../../hooks/useCanvasElementHandlers.js' {
  interface HostCanvasActions {
    addStickyNote?(color?: StickyColorId, placement?: { center?: { x: number; y: number } }): void;
    updateStickyNote?(id: string, patch: Partial<StickyNote>): void;
    removeStickyNote?(id: string): void;
  }
}

const NOTE_SIZE = 200;
const MIN_SIDE = 80;
const PADDING = 16;
const FONT_SIZE = 24;
const FONT_FAMILY = 'sans-serif';
const DEFAULT_COLOR: StickyColorId = 'yellow';

/** A new note with the default look, centred on (`x`, `y`). */
function newNote(x: number, y: number, color: StickyColorId = DEFAULT_COLOR): StickyNote {
  return { id: uuid(), x, y, width: NOTE_SIZE, height: NOTE_SIZE, color, text: '' };
}

type Setter<S> = (partial: Partial<S> | ((prev: S) => S)) => void;

/**
 * The page actions of the kind: add, update by id, remove. The same shape as the core's
 * element actions (`createShapeActions`), so history and layer order behave alike.
 */
export function createStickyNoteActions<S extends { stickyNotes: StickyNote[] }>(
  getState: () => S,
  setState: Setter<S>,
  saveToHistory: (state: S) => void,
  debouncedSaveToHistory: (state: S) => void,
  center: { x: number; y: number }
) {
  return {
    addStickyNote: (color?: StickyColorId, placement?: { center?: { x: number; y: number } }) => {
      const at = placement?.center ?? center;
      setState((prev) => ({
        ...prev,
        stickyNotes: [...prev.stickyNotes, newNote(at.x, at.y, color)],
      }));
      saveToHistory(getState());
    },
    updateStickyNote: (id: string, patch: Partial<StickyNote>) => {
      setState((prev) => ({
        ...prev,
        stickyNotes: prev.stickyNotes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      }));
      debouncedSaveToHistory(getState());
    },
    removeStickyNote: (id: string) => {
      setState((prev) =>
        withoutLayer({ ...prev, stickyNotes: prev.stickyNotes.filter((n) => n.id !== id) }, id)
      );
      saveToHistory(getState());
    },
  };
}

/** The fill of a colour id: the theme's variable when set, else the neutral palette. */
export function fillOf(color: StickyColorId): string {
  try {
    const themed = getComputedStyle(document.documentElement)
      .getPropertyValue(`--editor-board-sticky-${color}`)
      .trim();
    if (themed) return themed;
  } catch {
    // No document (offscreen render): the palette below.
  }
  return BOARD_COLORS.sticky[color] ?? BOARD_COLORS.sticky[DEFAULT_COLOR];
}

interface NodeProps {
  note: StickyNote;
  selected: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<StickyNote>) => void;
  onGeometry: (id: string, x: number, y: number, w: number, h: number) => void;
}

function StickyNoteNode({ note, selected, onSelect, onChange, onGeometry }: NodeProps) {
  const locked = useIsItemLocked();
  const groupRef = useRef<Konva.Group>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const [editing, setEditing] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const left = note.x - note.width / 2;
  const top = note.y - note.height / 2;
  const fill = useMemo(() => fillOf(note.color), [note.color]);

  useEffect(() => () => stopRef.current?.(), []);
  useEffect(() => {
    onGeometry(note.id, left, top, note.width, note.height);
  }, [onGeometry, note.id, left, top, note.width, note.height]);
  useEffect(() => {
    if (selected && !editing && groupRef.current && transformerRef.current) {
      transformerRef.current.nodes([groupRef.current]);
      transformerRef.current.getLayer()?.batchDraw();
    }
  }, [selected, editing]);

  const edit = useCallback(() => {
    const group = groupRef.current;
    const stage = group?.getStage();
    if (!group || !stage || locked) return;
    const origin = captureFocusOrigin(stage.container());
    setEditing(true);

    const area = document.createElement('textarea');
    document.body.appendChild(area);
    area.value = note.text;
    area.setAttribute('aria-label', messages().common.editText);
    Object.assign(area.style, {
      position: 'absolute',
      fontFamily: FONT_FAMILY,
      color: BOARD_COLORS.stickyText,
      background: fill,
      border: 'none',
      outline: '2px solid var(--editor-accent, #2563eb)',
      resize: 'none',
      boxSizing: 'border-box',
      lineHeight: '1.2',
      zIndex: '10000',
      transformOrigin: '0 0',
    });
    const place = () => {
      const box = stage.container().getBoundingClientRect();
      const css = stageCssScale(stage, box);
      const pos = group.getAbsolutePosition();
      const scale = group.getAbsoluteScale().x * css;
      area.style.left = `${box.left + (window.scrollX || 0) + pos.x * css}px`;
      area.style.top = `${box.top + (window.scrollY || 0) + pos.y * css}px`;
      area.style.width = `${note.width * scale}px`;
      area.style.height = `${note.height * scale}px`;
      area.style.padding = `${PADDING * scale}px`;
      area.style.fontSize = `${FONT_SIZE * scale}px`;
    };
    place();
    stopRef.current?.();
    const stop = followStage(stage, place);
    stopRef.current = stop;
    area.focus();
    area.select();

    const close = () => {
      stop();
      if (stopRef.current === stop) stopRef.current = null;
      if (area.value !== note.text) onChange({ text: area.value });
      setEditing(false);
      area.parentNode?.removeChild(area);
      returnFocus(origin);
    };
    area.addEventListener('blur', close);
    area.addEventListener('keydown', (e) => {
      // Enter breaks the line, as in a note; Escape and Tab leave and keep what was typed.
      if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault();
        area.blur();
      }
    });
  }, [note.text, note.width, note.height, fill, locked, onChange]);

  useTextEditorOpener(note.id, edit);

  const commitTransform = () => {
    const node = groupRef.current;
    if (!node) return;
    const width = Math.max(MIN_SIDE, note.width * node.scaleX());
    const height = Math.max(MIN_SIDE, note.height * node.scaleY());
    node.scale({ x: 1, y: 1 });
    onChange({ x: node.x() + width / 2, y: node.y() + height / 2, width, height });
  };

  return (
    <>
      <Group
        ref={groupRef}
        id={note.id}
        x={left}
        y={top}
        draggable={!editing && !locked}
        visible={!editing}
        onMouseDown={onSelect}
        onTouchStart={onSelect}
        onDblClick={edit}
        onDblTap={edit}
        onDragEnd={(e) =>
          onChange({ x: e.target.x() + note.width / 2, y: e.target.y() + note.height / 2 })
        }
        onTransformEnd={commitTransform}
      >
        <Rect
          width={note.width}
          height={note.height}
          fill={fill}
          shadowColor="rgba(0,0,0,0.25)"
          shadowBlur={8}
          shadowOffsetY={2}
        />
        <Text
          width={note.width}
          height={note.height}
          padding={PADDING}
          text={note.text}
          fontSize={FONT_SIZE}
          fontFamily={FONT_FAMILY}
          fill={BOARD_COLORS.stickyText}
          ellipsis
          listening={false}
        />
      </Group>
      {selected && !editing && (
        <Transformer
          ref={transformerRef}
          rotateEnabled={false}
          boundBoxFunc={(oldBox, box) =>
            box.width < MIN_SIDE || box.height < MIN_SIDE ? oldBox : box
          }
          {...ELEMENT_TRANSFORMER}
          {...(locked ? LOCKED_TRANSFORMER : {})}
        />
      )}
    </>
  );
}

const SelectableStickyNote = createSelectableWrapper(StickyNoteNode);

function renderStickyNote(item: { id: string; data: StickyNote }, ctx: RenderCtx) {
  const { handlers } = ctx;
  return (
    <SelectableStickyNote
      key={item.id}
      elementId={item.id}
      note={item.data}
      onSelect={() => handlers.handleElementSelect(item.id)}
      onChange={(patch) => handlers.actions.updateStickyNote?.(item.id, patch)}
      onGeometry={ctx.registerGeometry}
    />
  );
}

let pressed: { x: number; y: number } | null = null;

/** The `sticky` tool: a click places a note, selects it and opens its text editor. */
export const stickyNoteTool: BoardTool = {
  id: 'sticky',
  label: () => messages().board.tools.sticky,
  icon: PiNote,
  shortcut: 'n',
  cursor: 'crosshair',
  writes: true,
  onPointerDown(e: BoardPointerEvent) {
    pressed = e.world;
  },
  onPointerMove(e: BoardPointerEvent, ctx: BoardToolContext) {
    if (!pressed) return;
    ctx.setPreview(
      createElement(Rect, {
        x: e.world.x - NOTE_SIZE / 2,
        y: e.world.y - NOTE_SIZE / 2,
        width: NOTE_SIZE,
        height: NOTE_SIZE,
        stroke: BOARD_COLORS.previewStroke,
        strokeWidth: 1.5 / ctx.camera.zoom,
        dash: [6 / ctx.camera.zoom, 4 / ctx.camera.zoom],
        fill: BOARD_COLORS.previewFill,
        listening: false,
      })
    );
  },
  onPointerUp(e: BoardPointerEvent, ctx: BoardToolContext) {
    const at = pressed ?? e.world;
    pressed = null;
    ctx.setPreview(null);
    const { id: _id, ...note } = newNote(at.x, at.y);
    const id = ctx.addElement('stickyNote', note);
    if (!id) return;
    ctx.select([id]);
    ctx.setActiveTool(BOARD_SELECT_TOOL_ID);
    ctx.editText(id);
  },
  onPointerCancel(_e: BoardPointerEvent, ctx: BoardToolContext) {
    pressed = null;
    ctx.setPreview(null);
  },
};

/**
 * Registers the kind, its renderer and the `sticky` tool; calling it again changes nothing.
 * Run it before the first document load: a kind registered later has its list neither lifted
 * nor persisted by pages opened before.
 */
export function registerStickyNoteKind(): void {
  if (hostElementKind('stickyNote')) return;
  registerElementKind({
    kind: 'stickyNote',
    stateKey: STICKY_STATE_KEY,
    actions: { update: 'updateStickyNote', remove: 'removeStickyNote' },
    add: { action: 'addStickyNote', args: (payload) => [payload.color] },
    // The centre a tile or the layer panel places a note at: the middle of the board's reference page.
    createActions: (getState, setState, save, debounced) =>
      createStickyNoteActions(
        getState as never,
        setState as never,
        save as never,
        debounced as never,
        { x: 960, y: 540 }
      ),
    bounds: (note) => ({
      x: note.x - note.width / 2,
      y: note.y - note.height / 2,
      width: note.width,
      height: note.height,
    }),
    name: () => messages().board.stickyNote,
    layerContent: (note) => note.text.trim(),
    duplicate: (note, id, offset) => ({
      ...note,
      id,
      x: note.x + offset.x,
      y: note.y + offset.y,
    }),
    orient: (patch, note) =>
      patch.translate ? { x: note.x + patch.translate.x, y: note.y + patch.translate.y } : {},
    nudge: (note, delta) => ({ x: note.x + delta.x, y: note.y + delta.y }),
    editableText: true,
    describe: (note) => `sticky note "${note.text}"`,
  });
  registerKindRenderers({ stickyNote: renderStickyNote });
  registerBoardTool(stickyNoteTool);
}
