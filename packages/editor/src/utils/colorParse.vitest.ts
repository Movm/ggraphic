// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { normalizeHex, parseColorInput, sameColor } from './colorParse.js';

describe('normalizeHex', () => {
  it('expands short hex and upper-cases', () => {
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('#43a047')).toBe('#43A047');
  });
  it('requires the hash and a valid length', () => {
    expect(normalizeHex('43a047')).toBeNull();
    expect(normalizeHex('#56af3')).toBeNull();
    expect(normalizeHex('#gggggg')).toBeNull();
  });
});

describe('parseColorInput', () => {
  it('accepts hex without hash, trimmed', () => {
    expect(parseColorInput(' 43a047 ')).toBe('#43A047');
  });
  it('accepts rgb() and clamps', () => {
    expect(parseColorInput('rgb(38, 198, 218)')).toBe('#26C6DA');
    expect(parseColorInput('rgb(300,0,0)')).toBe('#FF0000');
  });
  it('rejects words', () => {
    expect(parseColorInput('blau')).toBeNull();
  });
});

describe('sameColor', () => {
  it('ignores case', () => {
    expect(sameColor('#43a047', '#43A047')).toBe(true);
  });
  it('is false for null or different colours', () => {
    expect(sameColor(null, '#000000')).toBe(false);
    expect(sameColor(undefined, null)).toBe(false);
    expect(sameColor('#000000', '#000001')).toBe(false);
  });
});
