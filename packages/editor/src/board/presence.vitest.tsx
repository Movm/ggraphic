// SPDX-License-Identifier: AGPL-3.0-only
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CURSOR_THROTTLE_MS, useBoardPresence } from './presence.js';

import type { HocuspocusProvider } from '@hocuspocus/provider';

/** The slice of an awareness the hook uses: local field writes, states, change events. */
function fakeProvider(selfId = 1) {
  const states = new Map<number, Record<string, unknown>>([[selfId, { user: { name: 'Me' } }]]);
  const listeners = new Set<() => void>();
  const writes: unknown[] = [];
  const awareness = {
    clientID: selfId,
    getStates: () => states,
    on: (_: string, fn: () => void) => listeners.add(fn),
    off: (_: string, fn: () => void) => listeners.delete(fn),
    setLocalStateField: (key: string, value: unknown) => {
      if (key !== 'boardCursor') return;
      writes.push(value);
      states.set(selfId, { ...states.get(selfId), boardCursor: value });
      listeners.forEach((fn) => fn());
    },
  };
  const setRemote = (id: number, state: Record<string, unknown> | null) => {
    if (state) states.set(id, state);
    else states.delete(id);
    listeners.forEach((fn) => fn());
  };
  return { provider: { awareness } as unknown as HocuspocusProvider, writes, setRemote };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('useBoardPresence publishing', () => {
  it('sends at most two updates for twenty moves inside one throttle window', () => {
    const { provider, writes } = fakeProvider();
    const { rerender } = renderHook(
      ({ at }: { at: { x: number; y: number } | null }) => useBoardPresence(provider, at),
      { initialProps: { at: null as { x: number; y: number } | null } }
    );
    writes.length = 0;
    for (let i = 1; i <= 20; i++) {
      rerender({ at: { x: i, y: i } });
      vi.advanceTimersByTime(2);
    }
    vi.advanceTimersByTime(CURSOR_THROTTLE_MS);
    expect(writes.length).toBeLessThanOrEqual(2);
    // The trailing update carries the last position.
    expect(writes.at(-1)).toEqual({ x: 20, y: 20 });
  });

  it('clears the field at once when the pointer leaves', () => {
    const { provider, writes } = fakeProvider();
    const { rerender } = renderHook(
      ({ at }: { at: { x: number; y: number } | null }) => useBoardPresence(provider, at),
      { initialProps: { at: { x: 1, y: 1 } as { x: number; y: number } | null } }
    );
    rerender({ at: { x: 2, y: 2 } });
    rerender({ at: null });
    expect(writes.at(-1)).toBeNull();
    // A pending trailing update must not resurrect the cursor.
    vi.advanceTimersByTime(CURSOR_THROTTLE_MS * 2);
    expect(writes.at(-1)).toBeNull();
  });

  it('clears the field on unmount', () => {
    const { provider, writes } = fakeProvider();
    const { unmount } = renderHook(() => useBoardPresence(provider, { x: 1, y: 1 }));
    unmount();
    expect(writes.at(-1)).toBeNull();
  });

  it('does nothing without a provider', () => {
    const { result } = renderHook(() => useBoardPresence(null, { x: 1, y: 1 }));
    expect(result.current).toEqual([]);
  });
});

describe('useBoardPresence reading', () => {
  it('lists remote cursors with name and colour, never the own client', () => {
    const { provider, setRemote } = fakeProvider(1);
    const { result } = renderHook(() => useBoardPresence(provider, { x: 1, y: 1 }));
    vi.advanceTimersByTime(CURSOR_THROTTLE_MS);
    act(() =>
      setRemote(2, {
        user: { id: 'u2', name: 'Ada', color: '#ff0000' },
        boardCursor: { x: 10, y: 20 },
      })
    );
    expect(result.current).toEqual([
      { clientId: 2, userName: 'Ada', color: '#ff0000', x: 10, y: 20 },
    ]);
  });

  it('drops a cursor that goes to null or whose client leaves', () => {
    const { provider, setRemote } = fakeProvider(1);
    const { result } = renderHook(() => useBoardPresence(provider, null));
    act(() => setRemote(2, { user: { name: 'Ada' }, boardCursor: { x: 1, y: 2 } }));
    expect(result.current).toHaveLength(1);
    act(() => setRemote(2, { user: { name: 'Ada' }, boardCursor: null }));
    expect(result.current).toHaveLength(0);
    act(() => setRemote(3, { user: { name: 'Bo' }, boardCursor: { x: 1, y: 2 } }));
    expect(result.current).toHaveLength(1);
    act(() => setRemote(3, null));
    expect(result.current).toHaveLength(0);
  });
});
