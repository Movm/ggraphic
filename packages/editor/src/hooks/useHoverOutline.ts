// SPDX-License-Identifier: AGPL-3.0-only
import Konva from 'konva';
import { useEffect } from 'react';

const HOVER_STROKE = 'rgb(0, 161, 255)';

const isBackground = (node: Konva.Node) =>
  node.id() === 'background-image' || node.hasName('canvas-background');

/** The movable element a pointer target belongs to, if any. */
function elementOf(target: Konva.Node, stage: Konva.Stage): Konva.Node | null {
  let node: Konva.Node | null = target;
  while (node && node !== stage) {
    if (node instanceof Konva.Transformer || node.getParent() instanceof Konva.Transformer) {
      return null;
    }
    if (node.draggable()) return isBackground(node) ? null : node;
    node = node.getParent();
  }
  return null;
}

const isSelected = (stage: Konva.Stage, node: Konva.Node) =>
  stage.find<Konva.Transformer>('Transformer').some((tr) => tr.nodes().includes(node));

/**
 * Canva-style hover feedback: a thin outline around the element under the
 * pointer plus a move cursor, so it is clear what a press will grab. One Rect,
 * moved imperatively on pointer-target changes — no React render. Named
 * `selection-chrome`, so every export hides it like the Transformers.
 *
 * The outline follows the element, not only the pointer: after every redraw it is checked
 * again, so it goes when its element is selected, leaves or stops being an element of its own,
 * and moves when the element changes size. Without that, ending a crop by keyboard (Done, Esc,
 * Enter) left it around the full, uncropped photo the pointer had rested on (#165).
 */
export function useHoverOutline(
  stageRef: React.RefObject<Konva.Stage | null>,
  enabled: boolean
): void {
  useEffect(() => {
    const stage = stageRef.current;
    const layer = stage?.getLayers()[0];
    if (!stage || !layer || !enabled) return;

    const outline = new Konva.Rect({
      name: 'selection-chrome',
      stroke: HOVER_STROKE,
      strokeWidth: 1.5,
      strokeScaleEnabled: false,
      listening: false,
      visible: false,
    });
    layer.add(outline);
    const container = stage.container();
    /** The node under the pointer that the outline was drawn for. */
    let target: Konva.Node | null = null;

    const hide = () => {
      target = null;
      container.style.cursor = '';
      if (!outline.visible()) return;
      outline.visible(false);
      layer.batchDraw();
    };

    const onOver = (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (Konva.isDragging() || Konva.isTransforming()) return;
      const element = elementOf(e.target, stage);
      if (!element) {
        hide();
        return;
      }
      container.style.cursor = 'move';
      if (isSelected(stage, element)) {
        target = null;
        if (outline.visible()) {
          outline.visible(false);
          layer.batchDraw();
        }
        return;
      }
      target = e.target;
      outline.setAttrs({ ...element.getClientRect({ relativeTo: layer }), visible: true });
      outline.moveToTop();
      layer.batchDraw();
    };

    // After each redraw: the element under the pointer is derived again from the node the
    // pointer was over, as the next `mouseover` would. Only a real change is written, so the
    // check does not schedule a draw of its own when nothing moved.
    const recheck = () => {
      if (!outline.visible() || !target) return;
      const element = target.getStage() === stage ? elementOf(target, stage) : null;
      if (!element || !element.isVisible() || isSelected(stage, element)) {
        outline.visible(false);
        target = null;
        layer.batchDraw();
        return;
      }
      const box = element.getClientRect({ relativeTo: layer });
      const same =
        box.x === outline.x() &&
        box.y === outline.y() &&
        box.width === outline.width() &&
        box.height === outline.height();
      if (!same) {
        outline.setAttrs(box);
        layer.batchDraw();
      }
    };
    const layers = stage.getLayers();
    layers.forEach((l) => l.on('draw.hoverOutline', recheck));

    stage.on('mouseover.hoverOutline', onOver);
    stage.on('mouseleave.hoverOutline dragstart.hoverOutline mousedown.hoverOutline', hide);
    stage.on('transformstart.hoverOutline', hide);
    return () => {
      stage.off('.hoverOutline');
      layers.forEach((l) => l.off('.hoverOutline'));
      container.style.cursor = '';
      outline.destroy();
    };
  }, [stageRef, enabled]);
}
