// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A responsive stage in a window lower than the stage chrome (an MCP Apps widget
 * iframe starts at about 100 px) used to cap its height at a negative number. The
 * stage then laid itself out with a negative scale, and Konva drew the page mirrored on
 * both axes: every export came back rotated by 180°.
 */
import { render, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { Rect } from 'react-konva';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { napi, installNapiStageBridge } from '../../testing/napiStageBridge.js';
import { CanvasStage, type CanvasStageRef } from '../CanvasStage.js';

let restoreBridge: () => void;
const innerHeight = window.innerHeight;

beforeAll(() => {
  restoreBridge = installNapiStageBridge();
});

afterAll(() => {
  restoreBridge();
});

afterEach(() => {
  Object.defineProperty(window, 'innerHeight', { value: innerHeight, configurable: true });
});

const W = 120;
const H = 150;

async function topLeftPixel(dataUrl: string) {
  const image = await napi.loadImage(dataUrl);
  const canvas = napi.createCanvas(image.width, image.height);
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  return { width: image.width, rgb: [...context.getImageData(2, 2, 1, 1).data.slice(0, 3)] };
}

describe('CanvasStage in a tiny window', () => {
  it('keeps a positive scale and exports the page upright', async () => {
    Object.defineProperty(window, 'innerHeight', { value: 60, configurable: true });
    const stageRef = createRef<CanvasStageRef>();
    render(
      <CanvasStage ref={stageRef} width={W} height={H} responsive fitToParent>
        <Rect x={0} y={0} width={W} height={H} fill="#ffffff" />
        <Rect x={0} y={0} width={30} height={30} fill="#ff0000" />
      </CanvasStage>
    );
    await waitFor(() => expect(stageRef.current?.getDisplayScale()).not.toBe(400 / W));

    expect(stageRef.current!.getDisplayScale()).toBeGreaterThan(0);
    const pixel = await topLeftPixel(stageRef.current!.toDataURL({ pixelRatio: 1 })!);
    expect(pixel.width).toBe(W);
    expect(pixel.rgb).toEqual([255, 0, 0]);
  });
});
