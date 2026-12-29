// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';

import { plainTextLines } from './plainTextLayout.js';

describe('plainTextLines', () => {
  it('breaks inside a word per grapheme, so a decomposed accent stays whole', () => {
    // "é" as e + U+0301: two code points, one grapheme. Ten px a grapheme.
    const e = 'é';
    const lines = plainTextLines(e.repeat(3), 20, (_text, graphemes) => graphemes * 10);
    expect(lines).toEqual([e.repeat(2), e]);
  });

  it('hands the measure the grapheme count of the line', () => {
    const counts: number[] = [];
    plainTextLines('éé', 1000, (_text, graphemes) => {
      counts.push(graphemes);
      return 0;
    });
    expect(counts).toEqual([2]);
  });
});

describe('without Intl.Segmenter (Firefox before 125)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('still loads and falls back to code points', async () => {
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined });
    vi.resetModules();
    const { splitGraphemes } = await import('./plainTextLayout.js');
    expect(splitGraphemes('A😀b')).toEqual(['A', '😀', 'b']);
  });
});
