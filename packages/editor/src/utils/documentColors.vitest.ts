// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { documentColors } from './documentColors.js';

describe('documentColors', () => {
  it('zählt Farben über Seiten und Elementarten, ohne Schriftnamen', () => {
    const pages = [
      {
        state: {
          additionalTexts: [{ fill: '#005538', fontFamily: 'Raleway' }, { fill: '#005538' }],
          shapeInstances: [{ fill: '#fff' }],
          backgroundColor: '#F5F1E9',
        },
      },
      { state: {} },
    ];
    expect(documentColors(pages)).toEqual([
      { color: '#005538', count: 2 },
      { color: '#FFFFFF', count: 1 },
      { color: '#F5F1E9', count: 1 },
    ]);
  });

  it('sortiert nach Häufigkeit, bei Gleichstand nach erstem Vorkommen', () => {
    const pages = [
      {
        state: { shapeInstances: [{ fill: '#111111' }, { fill: '#222222' }, { fill: '#222222' }] },
      },
    ];
    expect(documentColors(pages).map((c) => c.color)).toEqual(['#222222', '#111111']);
  });
});
