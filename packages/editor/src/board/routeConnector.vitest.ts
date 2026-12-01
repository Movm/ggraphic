// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { polylineBounds, routeConnector } from './routeConnector.js';

const left = { x: 0, y: 0, width: 100, height: 60 };
const right = { x: 300, y: 0, width: 100, height: 60 };
const none = { fromSide: null, toSide: null } as const;

describe('routeConnector', () => {
  it('straight: from the right edge to the left edge, mid-height', () => {
    expect(routeConnector(left, right, { fromSide: 'right', toSide: 'left' }, 'straight')).toEqual([
      100, 30, 300, 30,
    ]);
  });

  it('elbow right to left with a height offset: four points, right angles only', () => {
    const low = { ...right, y: 200 };
    const route = routeConnector(left, low, { fromSide: 'right', toSide: 'left' }, 'elbow');
    expect(route).toEqual([100, 30, 200, 30, 200, 230, 300, 230]);
    for (let i = 2; i < route.length; i += 2) {
      const sameX = route[i] === route[i - 2];
      const sameY = route[i + 1] === route[i - 1];
      expect(sameX || sameY).toBe(true);
    }
  });

  it('an automatic side picks the sides that face each other', () => {
    expect(routeConnector(left, right, none, 'straight')).toEqual([100, 30, 300, 30]);
    expect(routeConnector(right, left, none, 'straight')).toEqual([300, 30, 100, 30]);
    const below = { x: 0, y: 300, width: 100, height: 60 };
    expect(routeConnector(left, below, none, 'straight')).toEqual([50, 60, 50, 300]);
  });

  it('a point end is the point itself', () => {
    expect(routeConnector(left, { x: 500, y: 30 }, none, 'straight')).toEqual([100, 30, 500, 30]);
    expect(routeConnector({ x: 0, y: 0 }, { x: 40, y: 50 }, none, 'straight')).toEqual([
      0, 0, 40, 50,
    ]);
  });

  it('elbow with one horizontal and one vertical side makes one corner', () => {
    const below = { x: 400, y: 300, width: 100, height: 60 };
    expect(routeConnector(left, below, { fromSide: 'right', toSide: 'top' }, 'elbow')).toEqual([
      100, 30, 450, 30, 450, 300,
    ]);
  });

  it('elbow leaving two facing-away sides goes around, still at right angles', () => {
    const route = routeConnector(left, right, { fromSide: 'right', toSide: 'right' }, 'elbow');
    expect(route[2]).toBe(424);
  });
});

describe('polylineBounds', () => {
  it('is the box of the points grown by the margin', () => {
    expect(polylineBounds([10, 20, 110, 70], 2)).toEqual({ x: 8, y: 18, width: 104, height: 54 });
  });
});
