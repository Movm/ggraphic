// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A side handle cannot make a text box narrower than its widest word (#164): Konva would break
 * "Überschrift" into "Übers" / "chrift", without a hyphen. A corner drag scales the font with
 * the box and stays free.
 */
import { cleanup, render } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { CanvasStage, type CanvasStageRef } from '../CanvasStage.js';
import { CanvasText } from '../CanvasText.js';
import { measureTextWidthWithFont } from '../../utils/textUtils.js';

import type Konva from 'konva';

afterEach(cleanup);

const FONT_SIZE = 48;

function mount(text: string, width = 400) {
  const stageRef = createRef<CanvasStageRef>();
  render(
    <CanvasStage ref={stageRef} width={800} height={600} responsive={false}>
      <CanvasText
        id="t"
        text={text}
        x={20}
        y={20}
        width={width}
        fontSize={FONT_SIZE}
        selected
        transformConfig={{
          enabledAnchors: ['middle-left', 'middle-right', 'top-left', 'bottom-right'],
          rotateEnabled: false,
          keepRatio: false,
        }}
      />
    </CanvasStage>
  );
  const stage = stageRef.current!.getStage()!;
  const tr = stage.findOne<Konva.Transformer>('Transformer')!;
  const scale = stage.findOne('#t')!.getParent()!.getAbsoluteScale().x;
  /** Runs the Transformer's box check for a drag of `anchor` from 400 to `to` document units. */
  const check = (anchor: string, to: number) => {
    tr.getActiveAnchor = () => anchor;
    const box = (w: number) => ({ x: 20, y: 20, width: w * scale, height: 60, rotation: 0 });
    return tr.boundBoxFunc()!(box(400), box(to)).width / scale;
  };
  return { stage, check };
}

const measure = (text: string, style = 'normal') =>
  measureTextWidthWithFont(text, FONT_SIZE, 'Arial', style);
const word = measure('Überschrift');

describe.each([
  ['plain', 'Eine Überschrift', word],
  // A word that switches to bold midway is measured run by run.
  ['rich', 'Eine **Über**schrift', measure('Über', 'bold') + measure('schrift')],
])('%s text', (_name, text, widest) => {
  it('stops a side handle at the widest word', () => {
    const { check } = mount(text);
    expect(check('middle-right', widest - 2)).toBe(400);
    expect(check('middle-left', widest - 2)).toBe(400);
  });

  it('lets a side handle narrow the box down to the widest word', () => {
    const { check } = mount(text);
    const enough = Math.ceil(widest) + 2;
    expect(check('middle-right', enough)).toBeCloseTo(enough);
  });

  it('leaves a corner drag free: the font shrinks with the box', () => {
    const { check } = mount(text);
    expect(check('bottom-right', word - 5)).toBeCloseTo(word - 5);
  });
});

it('widening stays possible for a box already narrower than its word', () => {
  const stageRef = createRef<CanvasStageRef>();
  render(
    <CanvasStage ref={stageRef} width={800} height={600} responsive={false}>
      <CanvasText
        id="t"
        text="Überschrift"
        x={20}
        y={20}
        width={120}
        fontSize={FONT_SIZE}
        selected
      />
    </CanvasStage>
  );
  const stage = stageRef.current!.getStage()!;
  const tr = stage.findOne<Konva.Transformer>('Transformer')!;
  tr.getActiveAnchor = () => 'middle-right';
  const box = (w: number) => ({ x: 20, y: 20, width: w, height: 60, rotation: 0 });
  expect(tr.boundBoxFunc()!(box(120), box(140)).width).toBe(140);
  expect(tr.boundBoxFunc()!(box(120), box(110)).width).toBe(120);
});

it('at the widest word Konva keeps the word whole', () => {
  const { stage } = mount('Eine Überschrift', Math.ceil(word));
  const node = stage.findOne<Konva.Text>('#t')!;
  expect(node.textArr.map((line) => line.text)).toEqual(['Eine', 'Überschrift']);
});
