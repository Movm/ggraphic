// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import {
  fitBounds,
  panBy,
  screenToWorld,
  visibleWorldRect,
  worldToScreen,
  zoomAt,
  ZOOM_MAX,
  ZOOM_MIN,
  type Camera,
} from './camera.js';

const cam: Camera = { x: 120, y: -40, zoom: 0.37 };

describe('camera', () => {
  it('screenToWorld inverts worldToScreen', () => {
    const p = { x: 333.3, y: -71.9 };
    const back = screenToWorld(cam, worldToScreen(cam, p));
    expect(back.x).toBeCloseTo(p.x, 9);
    expect(back.y).toBeCloseTo(p.y, 9);
  });

  it('zoomAt keeps the world point under the screen point fixed', () => {
    const s = { x: 210, y: 95 };
    const before = screenToWorld(cam, s);
    const next = zoomAt(cam, s, 1.7);
    const after = screenToWorld(next, s);
    expect(next.zoom).toBeCloseTo(cam.zoom * 1.7, 9);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });

  it('zoomAt clamps to [ZOOM_MIN, ZOOM_MAX]', () => {
    expect(zoomAt(cam, { x: 0, y: 0 }, 100).zoom).toBe(ZOOM_MAX);
    expect(zoomAt(cam, { x: 0, y: 0 }, 0.0001).zoom).toBe(ZOOM_MIN);
  });

  it('panBy moves the camera opposite to the drag, in world units', () => {
    const next = panBy({ x: 0, y: 0, zoom: 2 }, 20, -10);
    expect(next).toEqual({ x: -10, y: 5, zoom: 2 });
  });

  it('fitBounds shows the whole rect inside the padded viewport', () => {
    const bounds = { x: 0, y: 0, width: 1500, height: 750 };
    const viewport = { width: 1000, height: 500 };
    const c = fitBounds(bounds, viewport, 40);
    const v = visibleWorldRect(c, viewport);
    expect(v.x).toBeLessThanOrEqual(bounds.x - 40 / c.zoom + 1e-9);
    expect(v.y).toBeLessThanOrEqual(bounds.y - 40 / c.zoom + 1e-9);
    expect(v.x + v.width).toBeGreaterThanOrEqual(bounds.width + 40 / c.zoom - 1e-9);
    expect(v.y + v.height).toBeGreaterThanOrEqual(bounds.height + 40 / c.zoom - 1e-9);
    // centred
    expect(v.x + v.width / 2).toBeCloseTo(750, 6);
    expect(v.y + v.height / 2).toBeCloseTo(375, 6);
  });
});
