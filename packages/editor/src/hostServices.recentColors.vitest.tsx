// SPDX-License-Identifier: AGPL-3.0-only
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { pushRecentColor, useRecentColors } from './hostServices.js';

describe('pushRecentColor', () => {
  it('stellt die Farbe nach vorn und ignoriert die Schreibweise', () => {
    expect(pushRecentColor(['#AAAAAA', '#BBBBBB'], '#bbbbbb')).toEqual(['#BBBBBB', '#AAAAAA']);
  });

  it('hält höchstens acht Farben', () => {
    const nine = Array.from({ length: 9 }, (_, i) => `#00000${i}`);
    expect(pushRecentColor(nine, '#ABCDEF')).toHaveLength(8);
    expect(pushRecentColor(nine, '#ABCDEF')[0]).toBe('#ABCDEF');
  });

  it('verwirft Werte, die keine Farbe sind', () => {
    expect(pushRecentColor(['#AAAAAA'], 'Raleway')).toEqual(['#AAAAAA']);
  });
});

describe('useRecentColors ohne Host', () => {
  it('teilt den Zustand zwischen zwei Aufrufen', () => {
    const first = renderHook(() => useRecentColors());
    const second = renderHook(() => useRecentColors());
    act(() => first.result.current.push('#123456'));
    expect(second.result.current.colors[0]).toBe('#123456');
  });
});

describe('the services entry', () => {
  it('exports the recent-colours API a host implements', async () => {
    const entry = await import('./entries/services.js');
    expect(entry.pushRecentColor).toBe(pushRecentColor);
  });
});
