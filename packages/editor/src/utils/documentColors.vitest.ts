// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { documentColors, replaceColorInState } from './documentColors.js';

describe('documentColors', () => {
  it('zählt Farben über Seiten und Elementarten, ohne Schriftnamen', () => {
    const pages = [
      {
        state: {
          additionalTexts: [{ fill: '#1B5E20', fontFamily: 'Raleway' }, { fill: '#1B5E20' }],
          shapeInstances: [{ fill: '#fff' }],
          backgroundColor: '#F5F1E9',
        },
      },
      { state: {} },
    ];
    expect(documentColors(pages)).toEqual([
      { color: '#1B5E20', count: 2 },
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

describe('replaceColorInState', () => {
  const page = () => ({
    additionalTexts: [
      {
        id: 't',
        fill: '#1B5E20',
        bind: {
          fill: { ref: 'primary', value: '#1B5E20' },
          stroke: { ref: 'x', value: '#111111' },
        },
      },
    ],
    shapeInstances: [
      { id: 's', fill: '#1B5E20' },
      { id: 'o', fill: '#111111' },
    ],
    backgroundColor: '#1B5E20',
  });

  it('ersetzt jedes Feld mit der Farbe und löst dessen Bindung', () => {
    const next = replaceColorInState(page(), '#1B5E20', '#FF0000') as ReturnType<typeof page>;
    expect(next.additionalTexts[0]?.fill).toBe('#FF0000');
    expect(next.additionalTexts[0]?.bind).toEqual({ stroke: { ref: 'x', value: '#111111' } });
    expect(next.shapeInstances.map((s) => s.fill)).toEqual(['#FF0000', '#111111']);
    expect(next.backgroundColor).toBe('#FF0000');
  });

  it('lässt keine leere Bindung zurück, auch nicht an der Seite', () => {
    const next = replaceColorInState(
      { backgroundColor: '#1B5E20', bind: { backgroundColor: { ref: 'p', value: '#1B5E20' } } },
      '#1B5E20',
      '#FF0000'
    );
    expect(next).toEqual({ backgroundColor: '#FF0000' });
  });

  it('lässt den Eingang unverändert', () => {
    const input = page();
    replaceColorInState(input, '#1B5E20', '#FF0000');
    expect(input).toEqual(page());
  });

  it('liefert null, wenn die Seite die Farbe nicht hat', () => {
    expect(replaceColorInState(page(), '#ABCDEF', '#FF0000')).toBeNull();
  });

  it('vergleicht ohne Schreibweise', () => {
    const next = replaceColorInState(
      { shapeInstances: [{ fill: '#43A047' }] },
      '#43a047',
      '#000000'
    );
    expect(next).toEqual({ shapeInstances: [{ fill: '#000000' }] });
  });

  it('bindet die Felder an die Rolle der neuen Farbe, wenn sie aus einer Markenfarbe kommt', () => {
    const next = replaceColorInState(page(), '#1B5E20', '#FF0000', 'brand.primary') as ReturnType<
      typeof page
    >;
    expect(next.additionalTexts[0]?.bind).toEqual({
      fill: { ref: 'brand.primary', value: '#FF0000' },
      stroke: { ref: 'x', value: '#111111' },
    });
    expect(next.shapeInstances[0]).toEqual({
      id: 's',
      fill: '#FF0000',
      bind: { fill: { ref: 'brand.primary', value: '#FF0000' } },
    });
    expect(next.shapeInstances[1]).toEqual({ id: 'o', fill: '#111111' });
  });

  it('ersetzt eine Farbe durch sich selbst nicht und löst nichts', () => {
    expect(replaceColorInState(page(), '#1B5E20', '#1b5e20')).toBeNull();
    expect(replaceColorInState(page(), '#1B5E20', '#1B5E20', 'accent')).toBeNull();
  });
});
