// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState, type RefObject } from 'react';

import { panBy, zoomAt, type Camera } from './camera.js';

const INITIAL: Camera = { x: 0, y: 0, zoom: 1 };
/** Exponential wheel-to-zoom rate: a typical mouse notch (100px) is ~1.35x. */
const WHEEL_ZOOM_RATE = 0.003;
const LINE_PX = 16;

/** Wheel deltas in px whatever the device reports (pixels, lines or pages). */
function wheelPixels(e: WheelEvent, pageSize: number): { dx: number; dy: number } {
  const unit = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? pageSize : 1;
  return { dx: e.deltaX * unit, dy: e.deltaY * unit };
}

/**
 * Camera state for an unbounded board. Wheel/trackpad scroll pans; ctrl/cmd + wheel (which is
 * how trackpads send pinch) and a two-finger touch pinch zoom at the pointer; space held + drag
 * (or middle-button drag) pans. Listeners sit on the container with `passive: false` so the
 * page does not scroll or zoom under the gesture.
 */
export function useBoardCamera(
  containerRef: RefObject<HTMLElement | null>,
  opts: { spacePan: boolean }
): { camera: Camera; setCamera: (c: Camera) => void } {
  const [camera, setCameraState] = useState<Camera>(INITIAL);
  // Gestures read and write the latest camera synchronously, several events per frame.
  const camRef = useRef<Camera>(INITIAL);
  const spaceHeld = useRef(false);

  const setCamera = (c: Camera) => {
    camRef.current = c;
    setCameraState(c);
  };

  const { spacePan } = opts;
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const local = (clientX: number, clientY: number) => {
      const r = el.getBoundingClientRect();
      return { x: clientX - r.left, y: clientY - r.top };
    };
    const apply = (c: Camera) => {
      camRef.current = c;
      setCameraState(c);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { dx, dy } = wheelPixels(e, el.clientHeight);
      if (e.ctrlKey || e.metaKey) {
        apply(zoomAt(camRef.current, local(e.clientX, e.clientY), Math.exp(-dy * WHEEL_ZOOM_RATE)));
      } else {
        apply(panBy(camRef.current, -dx, -dy));
      }
    };

    const pointers = new Map<number, { x: number; y: number }>();
    let lastDistance = 0;
    let panPointer: number | null = null;

    const distance = () => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        lastDistance = distance();
        panPointer = null;
        return;
      }
      if (pointers.size === 1 && ((spacePan && spaceHeld.current) || e.button === 1)) {
        panPointer = e.pointerId;
        el.setPointerCapture?.(e.pointerId);
        e.preventDefault();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const next = { x: e.clientX, y: e.clientY };
      pointers.set(e.pointerId, next);
      if (pointers.size === 2) {
        const dist = distance();
        if (lastDistance > 0 && dist > 0) {
          const [a, b] = [...pointers.values()];
          const centre = local((a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
          apply(zoomAt(camRef.current, centre, dist / lastDistance));
        }
        lastDistance = dist;
      } else if (panPointer === e.pointerId) {
        apply(panBy(camRef.current, next.x - prev.x, next.y - prev.y));
      }
    };

    const onPointerEnd = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      lastDistance = 0;
      if (panPointer === e.pointerId) panPointer = null;
    };

    const isTyping = (t: EventTarget | null) =>
      t instanceof HTMLElement &&
      (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTyping(e.target)) spaceHeld.current = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceHeld.current = false;
    };
    const onBlur = () => {
      spaceHeld.current = false;
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerEnd);
    el.addEventListener('pointercancel', onPointerEnd);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerEnd);
      el.removeEventListener('pointercancel', onPointerEnd);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      spaceHeld.current = false;
    };
  }, [containerRef, spacePan]);

  return { camera, setCamera };
}
