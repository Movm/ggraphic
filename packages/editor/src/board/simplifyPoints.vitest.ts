// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { PEN_MAX_POINTS, collectPoint, capPoints, simplifyPoints } from './simplifyPoints.js';

describe('simplifyPoints', () => {
  it('reduces 100 collinear points to the 2 end points', () => {
    const pts: number[] = [];
    for (let i = 0; i < 100; i++) pts.push(i, i * 2);
    expect(simplifyPoints(pts, 0.75)).toEqual([0, 0, 99, 198]);
  });

  it('keeps a corner', () => {
    const pts: number[] = [];
    for (let i = 0; i <= 50; i++) pts.push(i, 0);
    for (let i = 1; i <= 50; i++) pts.push(50, i);
    const out = simplifyPoints(pts, 0.75);
    expect(out).toEqual([0, 0, 50, 0, 50, 50]);
  });

  it('is never longer than its input and keeps the ends', () => {
    const pts: number[] = [];
    for (let i = 0; i < 200; i++) pts.push(i, Math.sin(i / 5) * 40);
    const out = simplifyPoints(pts, 0.5);
    expect(out.length).toBeLessThanOrEqual(pts.length);
    expect(out.slice(0, 2)).toEqual(pts.slice(0, 2));
    expect(out.slice(-2)).toEqual(pts.slice(-2));
  });

  it('returns short input unchanged', () => {
    expect(simplifyPoints([], 1)).toEqual([]);
    expect(simplifyPoints([1, 2], 1)).toEqual([1, 2]);
    expect(simplifyPoints([1, 2, 3, 4], 1)).toEqual([1, 2, 3, 4]);
  });

  it('does not overflow the stack on very long input', () => {
    const pts: number[] = [];
    for (let i = 0; i < 100_000; i++) pts.push(i, Math.sin(i / 300) * 100);
    expect(() => simplifyPoints(pts, 0.1)).not.toThrow();
  });
});

describe('capPoints', () => {
  it('reduces 10000 points to at most PEN_MAX_POINTS, keeping both ends', () => {
    const pts: number[] = [];
    for (let i = 0; i < 10_000; i++) pts.push(i, i % 7);
    const out = capPoints(pts, PEN_MAX_POINTS);
    expect(out.length / 2).toBeLessThanOrEqual(PEN_MAX_POINTS);
    expect(out.slice(0, 2)).toEqual([0, 0]);
    expect(out.slice(-2)).toEqual(pts.slice(-2));
  });

  it('leaves a short list alone', () => {
    expect(capPoints([1, 2, 3, 4], 10)).toEqual([1, 2, 3, 4]);
  });
});

describe('collectPoint', () => {
  it('skips a point closer than the minimum distance to the last kept one', () => {
    const pts: number[] = [];
    expect(collectPoint(pts, 0, 0, 1)).toBe(true);
    expect(collectPoint(pts, 0.5, 0.5, 1)).toBe(false);
    expect(collectPoint(pts, 2, 0, 1)).toBe(true);
    expect(pts).toEqual([0, 0, 2, 0]);
  });

  it('ignores points beyond the cap', () => {
    const pts: number[] = [];
    for (let i = 0; i < 10; i++) collectPoint(pts, i * 10, 0, 1, 5);
    expect(pts.length / 2).toBe(5);
  });
});
