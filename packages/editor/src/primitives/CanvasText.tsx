// SPDX-License-Identifier: AGPL-3.0-only
/**
 * CanvasText - Draggable, transformable, editable text layer
 *
 * Konva Best Practice for Font Size Changes:
 * - During transform: Only update Konva node visually (no React state)
 * - On transformEnd: Commit to state via callback
 * - This prevents re-renders during drag for smooth UX
 */

import { useRef, useEffect, useState, useCallback, memo, type RefObject } from 'react';
import { Text as KonvaText, Transformer } from 'react-konva';

import { LOCKED_TRANSFORMER, useIsItemLocked } from '../components/canvasItemLock.js';
import { overlayBoxForNode, useCanvasTextEditor } from '../components/CanvasTextOverlay.js';
import { useGeometryReporter, type GeometryReporter } from '../hooks/useGeometryReporter.js';
import { useFontGeneration } from '../hooks/useFontGeneration.js';
import { useSnapScheduler } from '../hooks/useSnapScheduler.js';
import { setLiveFontSize } from '../hooks/useLiveFontSize.js';
import { gradientFillProps, type GradientFill } from '../utils/gradientFill.js';
import { isGroupDrag } from '../utils/multiSelect.js';
import { ELEMENT_TRANSFORMER, normalizeRotation } from '../utils/orientation.js';
import { boxFrame, createBoxFrame, frameBounds, snapByBounds } from '../utils/snapping.js';
import { usesRichText } from '../utils/textRouting.js';
import { konvaFontStyle, runMeasurer, widestWord } from '../utils/textUtils.js';

import { resolveFontFamily } from '../utils/fontAliases.js';
import { CanvasRichText } from './CanvasRichText.js';

import type { FontWeight } from '../configs/types.js';
import type { TransformConfig, TransformAnchor } from '../types/editorTypes.js';
import type { SnapTarget, SnapLine } from '../utils/snapping.js';
import type { TextAccent, TextMarker } from '../utils/textUtils.js';
import type Konva from 'konva';

// Rahmen für Snap und Geometrie-Meldung, pro Aufruf neu beschrieben (synchron, ohne Allokation).
const dragFrame = createBoxFrame();

export interface CanvasTextProps {
  id?: string;
  text: string;
  x: number;
  y: number;
  width?: number;
  fontSize?: number;
  fontFamily?: string;
  fontStyle?: 'normal' | 'italic' | 'bold' | 'bold italic';
  /** Numeric weight; wins over the bold part of `fontStyle`. */
  fontWeight?: FontWeight;
  /** em; the px value is `letterSpacing * fontSize`. */
  letterSpacing?: number;
  /** A line through the whole text. */
  strikethrough?: boolean;
  fill?: string;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
  stroke?: string;
  strokeWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  shadowOpacity?: number;
  fillGradient?: GradientFill | null;
  align?: 'left' | 'center' | 'right';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  lineHeight?: number;
  wrap?: 'word' | 'char' | 'none';
  padding?: number;
  draggable?: boolean;
  selected?: boolean;
  editable?: boolean;
  /**
   * Der Text trägt Markdown-lite und wird mit dem Rich-Text-Editor
   * bearbeitet — siehe `TextElementConfig.richText`.
   */
  richText?: boolean;
  /** Stil der `==Akzent==`-Läufe; siehe `TextAccent`. */
  accent?: TextAccent | null;
  /** Stil der `++Marker++`-Läufe; siehe `TextMarker`. */
  marker?: TextMarker | null;
  opacity?: number;
  transformConfig?: Partial<TransformConfig>;
  onSelect?: () => void;
  onDeselect?: () => void;
  onTextChange?: (text: string) => void;
  /** Vorschau des Entwurfs beim Tippen; siehe `TextEditSession.onTextPreview`. */
  onTextPreview?: (draft: string | null) => number | null;
  onDragEnd?: (x: number, y: number) => void;
  onTransformEnd?: (
    x: number,
    y: number,
    width: number,
    scaleX: number,
    scaleY: number,
    rotation: number
  ) => void;
  onFontSizeChange?: (fontSize: number) => void;
  snapToCenter?: boolean;
  stageWidth?: number;
  stageHeight?: number;
  onSnapChange?: (snapH: boolean, snapV: boolean) => void;
  getSnapTargets?: (excludeId: string) => SnapTarget[];
  onPositionChange?: (id: string, x: number, y: number, width: number, height: number) => void;
  /** Meldet die gerenderte Geometrie als Snap-Ziel — unabhaengig davon, ob je gezogen wurde. */
  onGeometryChange?: GeometryReporter;
  onSnapLinesChange?: (lines: SnapLine[]) => void;
}

export const isWidthOnlyScale = (node: Konva.Node) =>
  Math.abs(node.scaleY() - 1) < 1e-3 && Math.abs(node.scaleX() - 1) >= 1e-3;

/**
 * A side handle sets the width (the text re-wraps), a corner handle scales the text: the font
 * size follows the drag and is written on release.
 */
export const DEFAULT_TEXT_ANCHORS: TransformAnchor[] = [
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
  'middle-left',
  'middle-right',
];

const SIDE_ANCHORS: ReadonlySet<string> = new Set(['middle-left', 'middle-right']);

/**
 * The Transformer's box check for a text, plain or rich. Besides the configured bounds, a side
 * handle cannot make the box narrower than `minContentWidth` (the widest word plus padding, in
 * document units): Konva would break that word between two letters, without a hyphen (#164).
 * Widening is always allowed, also for a box that is already narrower (a slot whose long word
 * the layout hyphenates). A corner drag scales the font with the box, so its words shrink along
 * and only the configured bounds apply.
 */
export function textBoundBox(
  bounds: TransformConfig['bounds'],
  trRef: RefObject<Konva.Transformer | null>,
  minContentWidth: () => number
): NonNullable<Konva.TransformerConfig['boundBoxFunc']> {
  return (oldBox, newBox) => {
    const minWidth = bounds?.minWidth ?? 50;
    const maxWidth = bounds?.maxWidth ?? Infinity;
    if (newBox.width < minWidth || newBox.width > maxWidth) return oldBox;
    const tr = trRef.current;
    if (newBox.width < oldBox.width && tr && SIDE_ANCHORS.has(tr.getActiveAnchor() ?? '')) {
      // The boxes are in stage pixels; the node's own scale is 1 while a side handle drags.
      const scale = tr.nodes()[0]?.getParent()?.getAbsoluteScale().x ?? 1;
      if (newBox.width < minContentWidth() * scale) return oldBox;
    }
    return newBox;
  };
}

/** The font size a corner drag at `scaleY` gives `fontSize`; the same rule on release and live. */
export const scaledFontSize = (fontSize: number, scaleY: number) =>
  Math.max(8, Math.round(fontSize * scaleY));

function CanvasTextInner({
  id,
  text,
  x,
  y,
  width,
  fontSize = 24,
  fontFamily = 'Arial',
  fontStyle = 'normal',
  fontWeight,
  letterSpacing,
  strikethrough,
  fill = '#000000',
  rotation,
  scaleX,
  scaleY,
  stroke,
  strokeWidth,
  shadowColor,
  shadowBlur,
  shadowOffsetX,
  shadowOffsetY,
  shadowOpacity,
  fillGradient,
  align = 'left',
  accent = null,
  marker = null,
  verticalAlign = 'top',
  lineHeight = 1.2,
  wrap = 'word',
  padding = 0,
  draggable = true,
  selected = false,
  editable = false,
  opacity = 1,
  transformConfig,
  onSelect,
  onDeselect,
  onTextChange,
  onTextPreview,
  onDragEnd,
  onTransformEnd,
  onFontSizeChange,
  snapToCenter = true,
  stageWidth,
  stageHeight,
  onSnapChange,
  getSnapTargets,
  onPositionChange,
  onGeometryChange,
  onSnapLinesChange,
}: CanvasTextProps) {
  const locked = useIsItemLocked();
  const textRef = useRef<Konva.Text>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const { open, isEditing } = useCanvasTextEditor(id, editable);
  // Konva paints gradients in the node's local box; measure the rendered text
  // box (auto-width/height depend on wrapping) so non-vertical gradient angles
  // don't collapse to a single stop.
  const [measuredRect, setMeasuredRect] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    if (fillGradient && textRef.current) {
      const rect = textRef.current.getSelfRect();
      setMeasuredRect({ width: rect.width, height: rect.height });
    }
  }, [
    fillGradient,
    text,
    fontSize,
    fontFamily,
    fontStyle,
    fontWeight,
    letterSpacing,
    width,
    lineHeight,
  ]);

  const gradientProps =
    fillGradient && measuredRect && measuredRect.height > 0
      ? gradientFillProps(fillGradient, {
          x: 0,
          y: 0,
          width: measuredRect.width,
          height: measuredRect.height,
        })
      : null;
  const snap = useSnapScheduler({
    onSnapChange: onSnapChange ?? (() => {}),
    onSnapLinesChange: onSnapLinesChange ?? (() => {}),
  });

  useEffect(() => {
    if (selected && trRef.current && textRef.current && !isEditing) {
      trRef.current.nodes([textRef.current]);
      trRef.current.getLayer()?.batchDraw();
    } else if (!selected && trRef.current) {
      trRef.current.nodes([]);
    }
  }, [selected, isEditing]);

  const reportGeometry = useGeometryReporter(id, onGeometryChange);

  // Nach jedem Layout-Durchgang die tatsaechlich gerenderte Box melden. Bei Text
  // ist die Hoehe erst nach dem Umbruch bekannt, deshalb vom Knoten gelesen und
  // nicht aus den Props gerechnet.
  useEffect(() => {
    const node = textRef.current;
    if (!node) return;
    const box = frameBounds(
      boxFrame(
        dragFrame,
        node.x(),
        node.y(),
        node.width() * node.scaleX(),
        node.height() * node.scaleY(),
        node.rotation(),
        'top-left'
      )
    );
    reportGeometry(box.x, box.y, box.width, box.height);
  }, [
    reportGeometry,
    text,
    x,
    y,
    rotation,
    width,
    fontSize,
    fontFamily,
    fontStyle,
    fontWeight,
    letterSpacing,
    lineHeight,
    padding,
    scaleX,
    scaleY,
  ]);

  const handleDragEnd = useCallback(
    (e: Konva.KonvaEventObject<DragEvent>) => {
      const node = e.target as Konva.Text;
      const nodeWidth = node.width() * node.scaleX();
      const nodeHeight = node.height() * node.scaleY();

      snap.onDragEnd();
      onDragEnd?.(node.x(), node.y());

      if (id && onPositionChange) {
        onPositionChange(id, node.x(), node.y(), nodeWidth, nodeHeight);
        // onPositionChange schreibt die ungedrehte Box in dieselben Snap-Ziele;
        // gedreht muss danach die sichtbare Box dort stehen (der Reporter
        // meldet nur bei Prop-Änderung, ein Drag zurück an den Start ändert keine).
        if (node.rotation() !== 0 && onGeometryChange) {
          const box = frameBounds(
            boxFrame(
              dragFrame,
              node.x(),
              node.y(),
              nodeWidth,
              nodeHeight,
              node.rotation(),
              'top-left'
            )
          );
          onGeometryChange(id, box.x, box.y, box.width, box.height);
        }
      }
    },
    [id, onDragEnd, onPositionChange, onGeometryChange, snap]
  );

  const handleDragMove = useCallback(
    (e: Konva.KonvaEventObject<DragEvent>) => {
      const node = e.target as Konva.Text;
      if (isGroupDrag(node)) return;
      const nodeWidth = node.width() * node.scaleX();
      const nodeHeight = node.height() * node.scaleY();

      if (!stageWidth || !stageHeight) return;

      const snapTargets = getSnapTargets?.(id ?? '') ?? [];
      if (snapTargets.length > 0 || snapToCenter) {
        // Die Höhe ist die aktuelle des Knotens (nach dem Umbruch) — ein Property-Read.
        const result = snapByBounds(
          boxFrame(
            dragFrame,
            node.x(),
            node.y(),
            nodeWidth,
            nodeHeight,
            node.rotation(),
            'top-left'
          ),
          snapTargets,
          stageWidth,
          stageHeight,
          snap.hysteresis
        );

        node.position({ x: result.x, y: result.y });
        snap.scheduleSnap(result.snapH, result.snapV, result.snapLines);
      }
    },
    [id, snapToCenter, stageWidth, stageHeight, getSnapTargets, snap]
  );

  // A side handle only changes the width: turn that scale into width right
  // away so the text re-wraps under the pointer instead of stretching and
  // jumping on release. Corner handles keep scaling (font size on release);
  // the size they reach is published live so the size field can follow.
  const handleTransform = useCallback(() => {
    const node = textRef.current;
    if (!node) return;
    if (!isWidthOnlyScale(node)) {
      setLiveFontSize({ id: id ?? '', size: scaledFontSize(node.fontSize(), node.scaleY()) });
      return;
    }
    node.width(Math.max(1, node.width() * node.scaleX()));
    node.scaleX(1);
  }, [id]);

  const handleTransformEnd = useCallback(() => {
    const node = textRef.current;
    if (!node) return;
    setLiveFontSize(null);

    const scaleX = node.scaleX();
    const scaleY = node.scaleY();
    const currentFontSize = node.fontSize();
    const currentWidth = node.width();

    // Only update if scale changed significantly (> 3%)
    // This prevents tiny accidental resizes
    const SCALE_THRESHOLD = 0.03;
    const scaleChanged =
      Math.abs(scaleX - 1) > SCALE_THRESHOLD || Math.abs(scaleY - 1) > SCALE_THRESHOLD;

    if (scaleChanged) {
      // Calculate new dimensions - scale both fontSize AND width
      const newFontSize = scaledFontSize(currentFontSize, scaleY);
      const newWidth = Math.round(currentWidth * scaleX);

      // Reset scale and apply new dimensions
      node.scale({ x: 1, y: 1 });
      node.fontSize(newFontSize);
      node.width(newWidth);

      // Commit to React state
      onFontSizeChange?.(newFontSize);
      onTransformEnd?.(node.x(), node.y(), newWidth, 1, 1, normalizeRotation(node.rotation()));
    } else {
      // Just reset scale without changing dimensions
      node.scale({ x: 1, y: 1 });
      onTransformEnd?.(node.x(), node.y(), currentWidth, 1, 1, normalizeRotation(node.rotation()));
    }
  }, [onFontSizeChange, onTransformEnd]);

  const handleDblClick = useCallback(() => {
    const node = textRef.current;
    const anchor = node && { node, width: width ?? node.width(), height: node.height() };
    const box = anchor && overlayBoxForNode(anchor.node, anchor.width, anchor.height);
    if (!editable || !anchor || !box) return;
    open({
      id: id ?? '',
      box,
      anchor,
      text,
      fontFamily,
      fontSize,
      fontStyle: konvaFontStyle(fontStyle, fontWeight),
      fill,
      align,
      lineHeight,
      letterSpacing,
      opacity,
      accent,
      marker,
      onTextChange,
      onTextPreview,
    });
  }, [
    editable,
    open,
    id,
    text,
    width,
    fontFamily,
    fontSize,
    fontStyle,
    fontWeight,
    fill,
    align,
    lineHeight,
    letterSpacing,
    opacity,
    accent,
    marker,
    onTextChange,
    onTextPreview,
  ]);

  const enabledAnchors = transformConfig?.enabledAnchors ?? DEFAULT_TEXT_ANCHORS;

  return (
    <>
      <KonvaText
        ref={textRef}
        id={id}
        text={text}
        x={x}
        y={y}
        width={width}
        fontSize={fontSize}
        fontFamily={resolveFontFamily(fontFamily)}
        fontStyle={konvaFontStyle(fontStyle, fontWeight)}
        letterSpacing={(letterSpacing ?? 0) * fontSize}
        textDecoration={strikethrough ? 'line-through' : ''}
        fill={fill}
        {...(gradientProps ?? { fillPriority: 'color' as const })}
        rotation={rotation}
        scaleX={scaleX}
        scaleY={scaleY}
        opacity={opacity}
        stroke={stroke}
        strokeWidth={strokeWidth}
        fillAfterStrokeEnabled={!!stroke && (strokeWidth ?? 0) > 0}
        lineJoin="round"
        shadowColor={shadowColor}
        shadowBlur={shadowBlur}
        shadowOffsetX={shadowOffsetX}
        shadowOffsetY={shadowOffsetY}
        shadowOpacity={shadowOpacity}
        align={align}
        verticalAlign={verticalAlign}
        lineHeight={lineHeight}
        wrap={wrap}
        padding={padding}
        draggable={draggable && !isEditing && !locked}
        visible={!isEditing}
        onMouseDown={onSelect}
        onTouchStart={onSelect}
        onDblClick={handleDblClick}
        onDblTap={handleDblClick}
        onDragStart={snap.onDragStart}
        onDragEnd={handleDragEnd}
        onDragMove={handleDragMove}
        onTransform={handleTransform}
        onTransformEnd={handleTransformEnd}
      />
      {selected && !isEditing && (
        <Transformer
          ref={trRef}
          rotateEnabled={transformConfig?.rotateEnabled ?? false}
          keepRatio={transformConfig?.keepRatio ?? true}
          enabledAnchors={enabledAnchors}
          boundBoxFunc={textBoundBox(transformConfig?.bounds, trRef, () =>
            wrap === 'word'
              ? widestWord(
                  text,
                  runMeasurer(
                    fontSize,
                    fontFamily,
                    fontStyle,
                    0,
                    null,
                    fontWeight ?? null,
                    letterSpacing ?? null
                  )
                ) +
                2 * padding
              : 0
          )}
          {...ELEMENT_TRANSFORMER}
          {...(locked ? LOCKED_TRANSFORMER : {})}
        />
      )}
    </>
  );
}

/**
 * Aufzählungen brauchen einen hängenden Einzug und Auszeichnung gemischte
 * Schnitte — beides kennt ein einzelner Konva.Text nicht, das zeichnet
 * {@link CanvasRichText} als Gruppe aus Marker-, Lauf- und Textknoten. Ein
 * `richText`-Feld nimmt immer diesen Weg, damit sein Editor auch ohne ersten
 * Marker der Rich-Text-Editor ist; alles andere bleibt exakt der bisherige
 * eine Textknoten.
 */
function CanvasTextSwitch(props: CanvasTextProps) {
  const fontGeneration = useFontGeneration();
  const {
    fontSize = 24,
    fontFamily = 'Arial',
    fontStyle = 'normal',
    fontWeight,
    letterSpacing,
  } = props;
  // The routing is shared with the render gate (`textRouting.ts`); only the measure differs.
  return usesRichText(
    props,
    runMeasurer(
      fontSize,
      fontFamily,
      fontStyle,
      fontGeneration,
      null,
      fontWeight ?? null,
      letterSpacing ?? null
    )
  ) ? (
    <CanvasRichText {...props} />
  ) : (
    <CanvasTextInner {...props} />
  );
}

// Memoize to prevent re-renders when parent (ZitatPureCanvas) updates due to snap state changes
export const CanvasText = memo(CanvasTextSwitch, (prevProps, nextProps) => {
  // Custom comparison: only re-render if these specific props changed
  const keysToCompare: (keyof CanvasTextProps)[] = [
    'id',
    'text',
    'x',
    'y',
    'rotation',
    'width',
    'fontSize',
    'fontFamily',
    'fontStyle',
    'fontWeight',
    'letterSpacing',
    'strikethrough',
    'fill',
    'stroke',
    'strokeWidth',
    'shadowColor',
    'shadowBlur',
    'shadowOffsetX',
    'shadowOffsetY',
    'shadowOpacity',
    'fillGradient',
    'align',
    'accent',
    'marker',
    'verticalAlign',
    'lineHeight',
    'wrap',
    'padding',
    'draggable',
    'selected',
    'editable',
    'richText',
    'opacity',
    'stageWidth',
    'stageHeight',
    'snapToCenter',
  ];

  for (const key of keysToCompare) {
    if (prevProps[key] !== nextProps[key]) {
      return false; // props changed, re-render
    }
  }

  // For callbacks and objects, assume they're stable (using useCallback in parent)
  return true; // props are equal, skip re-render
});
