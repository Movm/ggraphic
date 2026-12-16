// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Fährt der Zeiger über ein verschiebbares Element, zeigt `useHoverOutline`
 * (Canva-Muster) einen dünnen Rahmen darum und den Verschiebe-Cursor — damit
 * klar ist, was ein Druck greift. Der Hintergrund bekommt keinen Rahmen, ein
 * schon ausgewähltes Element auch nicht (dort steht der Transformer). Der
 * Rahmen heißt `selection-chrome`, also darf er in keinem Export landen.
 */
import { render } from '@testing-library/react';
import Konva from 'konva';
import { createRef } from 'react';
import { Group, Rect } from 'react-konva';
import { describe, expect, it, vi } from 'vitest';

import { CanvasStage, type CanvasStageRef } from '../../primitives/CanvasStage.js';

function mount(listening = true) {
  const stageRef = createRef<CanvasStageRef>();
  render(
    <CanvasStage ref={stageRef} width={400} height={300} responsive={false} listening={listening}>
      <Rect id="background-image" x={0} y={0} width={400} height={300} fill="#eee" draggable />
      <Rect name="canvas-background" x={0} y={0} width={400} height={300} draggable />
      <Group id="motiv-group" x={100} y={50} draggable>
        <Rect id="motiv" x={10} y={20} width={80} height={40} fill="#1D3557" />
      </Group>
      <Rect id="free" x={250} y={150} width={60} height={30} fill="#e6007e" draggable />
    </CanvasStage>
  );
  const stage = stageRef.current!.getStage()!;
  const layer = stage.getLayers()[0]!;
  const outline = () =>
    layer.find<Konva.Rect>('.selection-chrome').find((n) => n.stroke() === 'rgb(0, 161, 255)');
  const cursor = () => stage.container().style.cursor;
  return { stageRef, stage, layer, outline, cursor };
}

const hover = (node: Konva.Node) =>
  node.fire('mouseover', { evt: new MouseEvent('mouseover') }, true);

describe('useHoverOutline', () => {
  it('rahmt das Element unter dem Zeiger ein und zeigt den Verschiebe-Cursor', () => {
    const { stage, layer, outline, cursor } = mount();
    const free = stage.findOne('#free')!;

    hover(free);

    const rect = outline()!;
    expect(rect.visible()).toBe(true);
    expect(cursor()).toBe('move');
    const expected = free.getClientRect({ relativeTo: layer });
    expect({ x: rect.x(), y: rect.y(), width: rect.width(), height: rect.height() }).toEqual(
      expected
    );
  });

  it('nimmt den verschiebbaren Vorfahren, nicht die getroffene Form', () => {
    const { stage, layer, outline } = mount();
    const group = stage.findOne('#motiv-group')!;

    hover(stage.findOne('#motiv')!);

    const rect = outline()!;
    expect(rect.visible()).toBe(true);
    expect(rect.x()).toBe(group.getClientRect({ relativeTo: layer }).x);
    expect(rect.x()).toBe(110);
  });

  it('zeigt über dem Hintergrund keinen Rahmen und keinen Cursor', () => {
    const { stage, outline, cursor } = mount();
    hover(stage.findOne('#free')!);

    hover(stage.findOne('#background-image')!);
    expect(outline()!.visible()).toBe(false);
    expect(cursor()).toBe('');

    hover(stage.findOne('#free')!);
    hover(stage.findOne('.canvas-background')!);
    expect(outline()!.visible()).toBe(false);
    expect(cursor()).toBe('');
  });

  it('versteckt den Rahmen bei mousedown und beim Verlassen der Bühne', () => {
    const { stage, outline, cursor } = mount();
    const free = stage.findOne('#free')!;

    hover(free);
    free.fire('mousedown', { evt: new MouseEvent('mousedown') }, true);
    expect(outline()!.visible()).toBe(false);

    hover(free);
    stage.fire('mouseleave', { evt: new MouseEvent('mouseleave') });
    expect(outline()!.visible()).toBe(false);
    expect(cursor()).toBe('');
  });

  it('rahmt ein ausgewähltes Element nicht ein, behält aber den Cursor', () => {
    const { stage, layer, outline, cursor } = mount();
    const free = stage.findOne('#free')!;
    layer.add(new Konva.Transformer({ nodes: [free] }));

    hover(free);
    expect(outline()!.visible()).toBe(false);
    expect(cursor()).toBe('move');
  });

  it('legt ohne listening keinen Rahmen an', () => {
    const { outline } = mount(false);
    expect(outline()).toBeUndefined();
  });

  it('blendet den Rahmen beim Export aus', () => {
    const { stageRef, stage, outline } = mount();
    hover(stage.findOne('#free')!);
    const rect = outline()!;

    const seen: boolean[] = [];
    vi.spyOn(stage, 'toDataURL').mockImplementation(() => {
      seen.push(rect.visible());
      return 'blob:fixture-image';
    });

    stageRef.current!.toDataURL({ pixelRatio: 1 });
    expect(seen).toEqual([false]);
    expect(rect.visible()).toBe(true);
  });

  describe('folgt dem Element nach jedem Zeichnen (#165)', () => {
    const boxOf = (rect: Konva.Rect) => ({
      x: rect.x(),
      y: rect.y(),
      width: rect.width(),
      height: rect.height(),
    });

    it('verschwindet, wenn der Zuschneide-Modus per Tastatur endet', () => {
      const { stage, layer, outline } = mount();
      // Im Zuschneide-Modus ist das volle Foto ein eigenes, verschiebbares Element.
      const group = stage.findOne<Konva.Group>('#motiv-group')!;
      const pan = stage.findOne<Konva.Rect>('#motiv')!;
      group.draggable(false);
      pan.draggable(true);
      hover(pan);
      expect(outline()!.visible()).toBe(true);

      // Fertig per Enter: kein Zeiger-Ereignis, das Foto gehört wieder zur ausgewählten Gruppe.
      pan.draggable(false);
      group.draggable(true);
      layer.add(new Konva.Transformer({ nodes: [group] }));
      layer.draw();

      expect(outline()!.visible()).toBe(false);
    });

    it('verschwindet, wenn das Element ohne Klick ausgewählt wird', () => {
      const { stage, layer, outline } = mount();
      const free = stage.findOne('#free')!;
      hover(free);
      layer.add(new Konva.Transformer({ nodes: [free] }));
      layer.draw();
      expect(outline()!.visible()).toBe(false);
    });

    it('verschwindet, wenn das Element entfernt wird', () => {
      const { stage, layer, outline } = mount();
      const free = stage.findOne('#free')!;
      hover(free);
      free.destroy();
      layer.draw();
      expect(outline()!.visible()).toBe(false);
    });

    it('wächst mit, wenn sich das Element ändert', () => {
      const { stage, layer, outline } = mount();
      const free = stage.findOne<Konva.Rect>('#free')!;
      hover(free);
      free.width(120);
      layer.draw();
      expect(boxOf(outline()!)).toEqual(free.getClientRect({ relativeTo: layer }));
    });

    it('zeichnet nicht neu, wenn sich nichts geändert hat', () => {
      const { stage, layer } = mount();
      hover(stage.findOne('#free')!);
      layer.draw();
      const batch = vi.spyOn(layer, 'batchDraw');
      layer.draw();
      expect(batch).not.toHaveBeenCalled();
    });
  });
});
