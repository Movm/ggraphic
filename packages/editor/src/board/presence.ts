// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Live cursors of a board: each client publishes where its pointer is, in world coordinates, in
 * the awareness field `boardCursor` (F0: `{ x, y }`, or `null` when the pointer is not over the
 * board), and reads the others'. The name and colour of a cursor are the awareness `user` record's.
 * Read-only viewers publish too: a cursor is not a write to the document.
 */

import { useEffect, useRef } from 'react';

import { useAwarenessState } from '../collab/useAwarenessState.js';
import { messages } from '../i18n/catalogue.js';

import type { Point } from './camera.js';
import type { HocuspocusProvider } from '@hocuspocus/provider';

/** The awareness field the cursor is published in (F0). */
export const BOARD_CURSOR_FIELD = 'boardCursor';

/** The most often a cursor goes out; the last position of a burst follows as a trailing update. */
export const CURSOR_THROTTLE_MS = 50;

export interface RemoteCursor {
  clientId: number;
  userName: string;
  color: string;
  /** World coordinates. */
  x: number;
  y: number;
}

interface AwarenessRecord {
  user?: { name?: string; color?: string };
  [BOARD_CURSOR_FIELD]?: { x?: unknown; y?: unknown } | null;
}

function readCursors(
  states: Map<number, Record<string, unknown>>,
  localClientId: number
): RemoteCursor[] {
  const result: RemoteCursor[] = [];
  states.forEach((value, clientId) => {
    if (clientId === localClientId) return;
    const record = value as AwarenessRecord | null;
    const at = record?.[BOARD_CURSOR_FIELD];
    if (!at || typeof at.x !== 'number' || typeof at.y !== 'number') return;
    result.push({
      clientId,
      userName: record?.user?.name || messages().common.anonymous,
      color: record?.user?.color || '#888',
      x: at.x,
      y: at.y,
    });
  });
  return result;
}

function sameCursors(a: RemoteCursor[], b: RemoteCursor[]): boolean {
  return (
    a.length === b.length &&
    a.every((c, i) => {
      const o = b[i]!;
      return (
        c.clientId === o.clientId &&
        c.x === o.x &&
        c.y === o.y &&
        c.userName === o.userName &&
        c.color === o.color
      );
    })
  );
}

/**
 * Publishes `cursorWorld` (null: the pointer is off the board) and returns the other clients'
 * cursors. A move goes out at once when the last one is older than `CURSOR_THROTTLE_MS`, else a
 * trailing update carries the latest position when the window ends; leaving goes out at once and
 * cancels a pending one.
 */
export function useBoardPresence(
  provider: HocuspocusProvider | null,
  cursorWorld: Point | null
): RemoteCursor[] {
  const lastSent = useRef(Number.NEGATIVE_INFINITY);
  const published = useRef<Point | null | undefined>(undefined);
  const x = cursorWorld?.x;
  const y = cursorWorld?.y;
  const present = cursorWorld !== null;

  useEffect(() => {
    const awareness = provider?.awareness;
    if (!awareness) return undefined;
    const send = (value: Point | null) => {
      // Only positions are throttled; a clear is never held back and does not start a window.
      if (value) lastSent.current = Date.now();
      published.current = value;
      awareness.setLocalStateField(BOARD_CURSOR_FIELD, value);
    };
    if (!present) {
      if (published.current !== null) send(null);
      return undefined;
    }
    const at = { x: x!, y: y! };
    const wait = lastSent.current + CURSOR_THROTTLE_MS - Date.now();
    if (wait <= 0) {
      send(at);
      return undefined;
    }
    const timer = setTimeout(() => send(at), wait);
    return () => clearTimeout(timer);
  }, [provider, present, x, y]);

  // The cursor goes away with the surface.
  useEffect(() => {
    const awareness = provider?.awareness;
    return () => {
      if (!awareness) return;
      published.current = null;
      awareness.setLocalStateField(BOARD_CURSOR_FIELD, null);
    };
  }, [provider]);

  return useAwarenessState(provider, readCursors, sameCursors);
}
