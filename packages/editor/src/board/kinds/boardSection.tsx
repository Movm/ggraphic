// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The board section: a titled, tinted area that groups what lies inside it. A host element kind
 * (`registerElementKind`) the editor ships, brand-neutral, with the `section` tool that draws it.
 * `registerBoardSectionKind` puts the kind, its renderer and the tool in their registries; the
 * `whiteboard` page config (`../whiteboardConfig.ts`) carries the list under `boardSections` and
 * supplies the actions.
 *
 * `x` / `y` are the centre, as for a sticky note, and `color` is one of its colour ids.
 *
 * What a section holds is never stored (ADR-7): when a drag of the section starts, the elements
 * fully inside its rectangle are worked out from where they were last drawn (`elementsInside`),
 * and they follow the section for the length of that drag. They follow the way the members of a
 * multi-selection do: Konva drags their nodes along (the Transformer's own proxy), and each one
 * writes its place back through its own drag-end. Those run in one task, so the history's save
 * coalescing (`useCanvasUndoRedo`: the debounce for the plain updates, one tick for the immediate
 * saves) makes the whole move one history step, and one undo reverts it. The carried nodes are
 * marked as group-dragged (`GROUP_DRAG_ATTR`), so they do not snap on their own. A locked
 * element has no draggable node and stays where it is. Another section, a connector (it follows
 * the elements it is bound to) and the section itself are never carried. The carry reads drawn
 * positions, so a culled child that a peer moved since it was last drawn may not be carried (a
 * known gap, the same as a connector's).
 *
 * A section is drawn behind everything: the kind declares `layer: 'back'`, which every insert
 * (the tool, Duplizieren, Einfügen) honours: the new one goes above the sections already at the
 * back, so a smaller section drawn later sits on a larger one. Bringing it forward by hand is
 * not prevented. It is not a connector target.
 */

import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Group, Rect, Text, Transformer } from 'react-konva';
import { PiSelectionPlus } from 'react-icons/pi';

import { BOARD_COLORS } from '../boardColors.js';
import { kindActionArgs } from '../kindActions.js';
import { BOARD_SELECT_TOOL_ID, registerBoardTool, type BoardTool } from '../tools.js';
import { fillOf, type StickyColorId } from './stickyNote.js';
import { withoutLayer } from '../../configs/factory/actionFactories.js';
import { LOCKED_TRANSFORMER, useIsItemLocked } from '../../components/canvasItemLock.js';
import {
  createSelectableWrapper,
  registerKindRenderers,
  type RenderCtx,
} from '../../components/kindRenderers.js';
import { messages } from '../../i18n/messages.js';
import { useCanvasStore } from '../../stores/CanvasStoreProvider.js';
import { captureFocusOrigin, returnFocus } from '../../utils/editorFocus.js';
import { findKindItem, hostElementKind, registerElementKind } from '../../utils/elementKinds.js';
import { followStage } from '../../utils/followStage.js';
import { lockedIdsOf } from '../../utils/layerLock.js';
import { GROUP_DRAG_ATTR, findDragNodes } from '../../utils/multiSelect.js';
import { ELEMENT_TRANSFORMER } from '../../utils/orientation.js';
import { stageCssScale } from '../../utils/stageCssScale.js';
import { useTextEditorOpener } from '../../utils/textEditorOpeners.js';

import type Konva from 'konva';
import type { Rect as Box } from '../camera.js';
import type { BoardPointerEvent, BoardToolContext } from '../tools.js';

/** Where the sections of a page are stored (F0). */
export const SECTION_STATE_KEY = 'boardSections';

/** One section; `x` / `y` are its centre, as for a sticky note. */
export interface BoardSection {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  color: StickyColorId;
}

declare module '../../utils/canvasItem.js' {
  interface HostElementKinds {
    boardSection: {
      stateKey: 'boardSections';
      data: BoardSection;
      payload: Record<string, never>;
    };
  }
}

declare module '../../hooks/useCanvasElementHandlers.js' {
  interface HostCanvasActions {
    updateBoardSection?(id: string, patch: Partial<BoardSection>): void;
    removeBoardSection?(id: string): void;
  }
}

const DEFAULT_WIDTH = 600;
const DEFAULT_HEIGHT = 400;
const MIN_SIDE = 120;
/** A press that moves less than this (world units) places a default-sized section. */
const DRAG_THRESHOLD = 8;
const TITLE_HEIGHT = 56;
const TITLE_PADDING = 16;
const TITLE_FONT_SIZE = 28;
const FONT_FAMILY = 'sans-serif';
const DEFAULT_COLOR: StickyColorId = 'white';
/** Kinds a section never carries: other sections, and connectors (they follow their ends). */
const NOT_CARRIED = new Set(['boardSection', 'connector']);

const rectOf = (s: BoardSection): Box => ({
  x: s.x - s.width / 2,
  y: s.y - s.height / 2,
  width: s.width,
  height: s.height,
});

/** The ids of the items lying completely inside the section; one that only overlaps is not in. */
export function elementsInside(
  section: BoardSection,
  items: Array<{ id: string; rect: Box }>
): string[] {
  const box = rectOf(section);
  return items
    .filter(({ id, rect }) => {
      if (id === section.id) return false;
      return (
        rect.x >= box.x &&
        rect.y >= box.y &&
        rect.x + rect.width <= box.x + box.width &&
        rect.y + rect.height <= box.y + box.height
      );
    })
    .map((item) => item.id);
}

type Setter<S> = (partial: Partial<S> | ((prev: S) => S)) => void;

/** The page actions of the kind: update by id and remove (sections are added by the tool). */
export function createBoardSectionActions<S extends { boardSections: BoardSection[] }>(
  getState: () => S,
  setState: Setter<S>,
  saveToHistory: (state: S) => void,
  debouncedSaveToHistory: (state: S) => void
) {
  return {
    updateBoardSection: (id: string, patch: Partial<BoardSection>) => {
      setState((prev) => ({
        ...prev,
        boardSections: prev.boardSections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }));
      debouncedSaveToHistory(getState());
    },
    removeBoardSection: (id: string) => {
      setState((prev) =>
        withoutLayer({ ...prev, boardSections: prev.boardSections.filter((s) => s.id !== id) }, id)
      );
      saveToHistory(getState());
    },
  };
}

interface NodeProps {
  section: BoardSection;
  selected: boolean;
  /** The ids a drag of this section carries, from where the page's elements were last drawn. */
  carried: () => string[];
  onSelect: () => void;
  onChange: (patch: Partial<BoardSection>) => void;
  onGeometry: (id: string, x: number, y: number, w: number, h: number) => void;
}

function BoardSectionNode({
  section,
  selected,
  carried,
  onSelect,
  onChange,
  onGeometry,
}: NodeProps) {
  const locked = useIsItemLocked();
  const groupRef = useRef<Konva.Group>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const [editing, setEditing] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const dragRef = useRef<{ last: { x: number; y: number }; nodes: Konva.Node[] } | null>(null);
  const left = section.x - section.width / 2;
  const top = section.y - section.height / 2;
  const fill = useMemo(() => fillOf(section.color), [section.color]);

  useEffect(() => () => stopRef.current?.(), []);
  useEffect(() => {
    onGeometry(section.id, left, top, section.width, section.height);
  }, [onGeometry, section.id, left, top, section.width, section.height]);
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
    area.value = section.title;
    area.setAttribute('aria-label', messages().common.editText);
    Object.assign(area.style, {
      position: 'absolute',
      fontFamily: FONT_FAMILY,
      fontWeight: 'bold',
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
      area.style.width = `${section.width * scale}px`;
      area.style.height = `${TITLE_HEIGHT * scale}px`;
      area.style.padding = `${TITLE_PADDING * scale}px`;
      area.style.fontSize = `${TITLE_FONT_SIZE * scale}px`;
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
      if (area.value !== section.title) onChange({ title: area.value });
      setEditing(false);
      area.parentNode?.removeChild(area);
      returnFocus(origin);
    };
    area.addEventListener('blur', close);
    area.addEventListener('keydown', (e) => {
      // Enter confirms a title, which is one line; Escape and Tab leave and keep what was typed.
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault();
        area.blur();
      }
    });
  }, [section.title, section.width, fill, locked, onChange]);

  useTextEditorOpener(section.id, edit);

  const commitTransform = () => {
    const node = groupRef.current;
    if (!node) return;
    const width = Math.max(MIN_SIDE, section.width * node.scaleX());
    const height = Math.max(MIN_SIDE, section.height * node.scaleY());
    node.scale({ x: 1, y: 1 });
    onChange({ x: node.x() + width / 2, y: node.y() + height / 2, width, height });
  };

  // The members of the drag are fixed when it starts and follow it the way Konva's Transformer
  // makes the members of a multi-selection follow: moved by the step, then dragged along.
  const startCarrying = () => {
    const group = groupRef.current;
    const layer = group?.getLayer();
    if (!group || !layer) return;
    const nodes = findDragNodes(layer, carried()).filter((node) => node !== group);
    nodes.forEach((node) => node.setAttr(GROUP_DRAG_ATTR, true));
    dragRef.current = { last: group.getAbsolutePosition(), nodes };
  };
  // After the drag-ends of the carried nodes, which run in the same task.
  const stopCarrying = () => {
    const nodes = dragRef.current?.nodes ?? [];
    dragRef.current = null;
    queueMicrotask(() => nodes.forEach((node) => node.setAttr(GROUP_DRAG_ATTR, false)));
  };
  const carry = (e: Konva.KonvaEventObject<DragEvent>) => {
    const group = groupRef.current;
    const drag = dragRef.current;
    if (!group || !drag) return;
    const pos = group.getAbsolutePosition();
    const dx = pos.x - drag.last.x;
    const dy = pos.y - drag.last.y;
    drag.last = pos;
    for (const node of drag.nodes) {
      if (node.isDragging()) continue;
      const at = node.getAbsolutePosition();
      node.setAbsolutePosition({ x: at.x + dx, y: at.y + dy });
      node.startDrag(e);
    }
  };

  return (
    <>
      <Group
        ref={groupRef}
        id={section.id}
        x={left}
        y={top}
        draggable={!editing && !locked}
        visible={!editing}
        onMouseDown={onSelect}
        onTouchStart={onSelect}
        onDblClick={edit}
        onDblTap={edit}
        onDragStart={startCarrying}
        onDragMove={carry}
        onDragEnd={(e) => {
          stopCarrying();
          onChange({ x: e.target.x() + section.width / 2, y: e.target.y() + section.height / 2 });
        }}
        onTransformEnd={commitTransform}
      >
        <Rect
          width={section.width}
          height={section.height}
          fill={fill}
          opacity={BOARD_COLORS.sectionFillOpacity}
        />
        <Rect
          width={section.width}
          height={section.height}
          stroke={BOARD_COLORS.sectionStroke}
          strokeWidth={2}
          listening={false}
        />
        <Text
          width={section.width}
          height={TITLE_HEIGHT}
          padding={TITLE_PADDING}
          text={section.title}
          fontSize={TITLE_FONT_SIZE}
          fontStyle="bold"
          fontFamily={FONT_FAMILY}
          fill={BOARD_COLORS.stickyText}
          ellipsis
          wrap="none"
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

const SelectableBoardSection = createSelectableWrapper(BoardSectionNode);

function Renderer({ item, ctx }: { item: { id: string; data: BoardSection }; ctx: RenderCtx }) {
  const store = useCanvasStore();
  const { handlers } = ctx;
  const carried = () => {
    const locked = new Set(lockedIdsOf(ctx.state));
    const items = Object.values(store.getState().elementPositions)
      .filter((box) => {
        const kind = findKindItem(ctx.state, box.id)?.type;
        return kind !== undefined && !NOT_CARRIED.has(kind) && !locked.has(box.id);
      })
      .map((box) => ({
        id: box.id,
        rect: { x: box.x, y: box.y, width: box.width, height: box.height },
      }));
    return elementsInside(item.data, items);
  };
  return (
    <SelectableBoardSection
      elementId={item.id}
      section={item.data}
      carried={carried}
      onSelect={() => handlers.handleElementSelect(item.id)}
      onChange={(patch) => handlers.actions.updateBoardSection?.(item.id, patch)}
      onGeometry={ctx.registerGeometry}
    />
  );
}

function renderBoardSection(item: { id: string; data: BoardSection }, ctx: RenderCtx) {
  return <Renderer key={item.id} item={item} ctx={ctx} />;
}

let pressed: { x: number; y: number } | null = null;

/** The box a drag from `from` to `to` draws; a press without a drag is a default-sized one. */
function drawnBox(from: { x: number; y: number }, to: { x: number; y: number }) {
  const moved = Math.hypot(to.x - from.x, to.y - from.y) >= DRAG_THRESHOLD;
  if (!moved) {
    return {
      x: from.x - DEFAULT_WIDTH / 2,
      y: from.y - DEFAULT_HEIGHT / 2,
      width: DEFAULT_WIDTH,
      height: DEFAULT_HEIGHT,
    };
  }
  return {
    x: Math.min(from.x, to.x),
    y: Math.min(from.y, to.y),
    width: Math.max(MIN_SIDE, Math.abs(to.x - from.x)),
    height: Math.max(MIN_SIDE, Math.abs(to.y - from.y)),
  };
}

/** The `section` tool: a drag draws a section, a click places a default-sized one; its title opens. */
export const boardSectionTool: BoardTool = {
  id: 'section',
  label: () => messages().board.tools.section,
  icon: PiSelectionPlus,
  shortcut: 'f',
  cursor: 'crosshair',
  writes: true,
  onPointerDown(e: BoardPointerEvent) {
    pressed = e.world;
  },
  onPointerMove(e: BoardPointerEvent, ctx: BoardToolContext) {
    if (!pressed) return;
    const box = drawnBox(pressed, e.world);
    ctx.setPreview(
      createElement(Rect, {
        ...box,
        stroke: BOARD_COLORS.previewStroke,
        strokeWidth: 1.5 / ctx.camera.zoom,
        dash: [6 / ctx.camera.zoom, 4 / ctx.camera.zoom],
        fill: BOARD_COLORS.previewFill,
        listening: false,
      })
    );
  },
  onPointerUp(e: BoardPointerEvent, ctx: BoardToolContext) {
    const from = pressed ?? e.world;
    pressed = null;
    ctx.setPreview(null);
    const box = drawnBox(from, e.world);
    const id = ctx.addElement('boardSection', {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
      width: box.width,
      height: box.height,
      title: '',
      color: DEFAULT_COLOR,
    });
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
 * Registers the kind, its renderer and the `section` tool; calling it again changes nothing.
 * Run it before the first document load: a kind registered later has its list neither lifted
 * nor persisted by pages opened before.
 */
export function registerBoardSectionKind(): void {
  if (hostElementKind('boardSection')) return;
  registerElementKind({
    kind: 'boardSection',
    stateKey: SECTION_STATE_KEY,
    layer: 'back',
    actions: { update: 'updateBoardSection', remove: 'removeBoardSection' },
    createActions: (...args) =>
      createBoardSectionActions(...kindActionArgs<{ boardSections: BoardSection[] }>(...args)),
    bounds: rectOf,
    name: () => messages().board.boardSection,
    layerContent: (section) => section.title.trim(),
    duplicate: (section, id, offset) => ({
      ...section,
      id,
      x: section.x + offset.x,
      y: section.y + offset.y,
    }),
    orient: (patch, section) =>
      patch.translate ? { x: section.x + patch.translate.x, y: section.y + patch.translate.y } : {},
    nudge: (section, delta) => ({ x: section.x + delta.x, y: section.y + delta.y }),
    editableText: true,
    describe: (section) => `section "${section.title}"`,
  });
  registerKindRenderers({ boardSection: renderBoardSection });
  registerBoardTool(boardSectionTool);
}
