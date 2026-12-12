// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { hueFamily } from './colorFamily.js';
import { STANDARD_COLORS } from './standardColors.js';

describe('hueFamily', () => {
  it.each([
    ['#0BA1DD', 'blue'],
    ['#1B5E20', 'green'],
    ['#2E2E3D', 'gray'],
    ['#000000', 'black'],
    ['#FFFFFF', 'white'],
    ['#F5F1E9', 'white'],
    ['#E4007C', 'pink'],
    ['#E53935', 'red'],
    ['#8E24AA', 'purple'],
    ['#7A4A1E', 'brown'],
  ])('%s is %s', (hex, family) => {
    expect(hueFamily(hex)).toBe(family);
  });
});

describe('STANDARD_COLORS', () => {
  it('has 14 unique entries', () => {
    expect(STANDARD_COLORS).toHaveLength(14);
    expect(new Set(STANDARD_COLORS.map((c) => c.id)).size).toBe(14);
  });
});
