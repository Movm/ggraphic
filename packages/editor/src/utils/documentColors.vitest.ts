// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { documentColors, replaceColorInState } from './documentColors.js';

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

describe('replaceColorInState', () => {
  const page = () => ({
    additionalTexts: [
      {
        id: 't',
        fill: '#005538',
        bind: {
          fill: { ref: 'primary', value: '#005538' },
          stroke: { ref: 'x', value: '#111111' },
        },
      },
    ],
    shapeInstances: [
      { id: 's', fill: '#005538' },
      { id: 'o', fill: '#111111' },
    ],
    backgroundColor: '#005538',
  });

  it('ersetzt jedes Feld mit der Farbe und löst dessen Bindung', () => {
    const next = replaceColorInState(page(), '#005538', '#FF0000') as ReturnType<typeof page>;
    expect(next.additionalTexts[0]?.fill).toBe('#FF0000');
    expect(next.additionalTexts[0]?.bind).toEqual({ stroke: { ref: 'x', value: '#111111' } });
    expect(next.shapeInstances.map((s) => s.fill)).toEqual(['#FF0000', '#111111']);
    expect(next.backgroundColor).toBe('#FF0000');
  });

  it('lässt keine leere Bindung zurück, auch nicht an der Seite', () => {
    const next = replaceColorInState(
      { backgroundColor: '#005538', bind: { backgroundColor: { ref: 'p', value: '#005538' } } },
      '#005538',
      '#FF0000'
    );
    expect(next).toEqual({ backgroundColor: '#FF0000' });
  });

  it('lässt den Eingang unverändert', () => {
    const input = page();
    replaceColorInState(input, '#005538', '#FF0000');
    expect(input).toEqual(page());
  });

  it('liefert null, wenn die Seite die Farbe nicht hat', () => {
    expect(replaceColorInState(page(), '#ABCDEF', '#FF0000')).toBeNull();
  });

  it('vergleicht ohne Schreibweise', () => {
    const next = replaceColorInState(
      { shapeInstances: [{ fill: '#56AF31' }] },
      '#56af31',
      '#000000'
    );
    expect(next).toEqual({ shapeInstances: [{ fill: '#000000' }] });
  });
});
