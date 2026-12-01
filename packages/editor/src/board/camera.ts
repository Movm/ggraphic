// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Board camera: pure math between screen px (relative to the viewport's top-left) and world
 * units. `x`/`y` is the world point at the viewport's top-left corner.
 */

import type { Rect, Size } from '../utils/coverFit.js';

export type { Rect, Size };

export interface Point {
  x: number;
  y: number;
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 4;

const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

export function screenToWorld(cam: Camera, p: Point): Point {
  return { x: cam.x + p.x / cam.zoom, y: cam.y + p.y / cam.zoom };
}

export function worldToScreen(cam: Camera, p: Point): Point {
  return { x: (p.x - cam.x) * cam.zoom, y: (p.y - cam.y) * cam.zoom };
}

/** Scales by `factor` (clamped) keeping the world point under `screenPoint` where it is. */
export function zoomAt(cam: Camera, screenPoint: Point, factor: number): Camera {
  const zoom = clampZoom(cam.zoom * factor);
  const world = screenToWorld(cam, screenPoint);
  return { x: world.x - screenPoint.x / zoom, y: world.y - screenPoint.y / zoom, zoom };
}

/** Content follows the pointer: dragging right (dx > 0) moves the camera left. */
export function panBy(cam: Camera, dxScreen: number, dyScreen: number): Camera {
  return { ...cam, x: cam.x - dxScreen / cam.zoom, y: cam.y - dyScreen / cam.zoom };
}

/** The camera that shows all of `bounds` centred, with `padding` screen px around it. */
export function fitBounds(bounds: Rect, viewport: Size, padding: number): Camera {
  const availW = Math.max(1, viewport.width - 2 * padding);
  const availH = Math.max(1, viewport.height - 2 * padding);
  const zoom = clampZoom(
    Math.min(availW / Math.max(1, bounds.width), availH / Math.max(1, bounds.height))
  );
  return {
    zoom,
    x: bounds.x + bounds.width / 2 - viewport.width / 2 / zoom,
    y: bounds.y + bounds.height / 2 - viewport.height / 2 / zoom,
  };
}

export function visibleWorldRect(cam: Camera, viewport: Size): Rect {
  return {
    x: cam.x,
    y: cam.y,
    width: viewport.width / cam.zoom,
    height: viewport.height / cam.zoom,
  };
}
