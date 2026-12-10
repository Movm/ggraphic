// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Series and slices are told apart by more than colour (WCAG 1.4.1): dashes on lines and area
 * outlines, fill patterns on the bars of the second and later series, the same cue in the legend,
 * and the name on every pie slice.
 */
import { render } from '@testing-library/react';
import { type ReactElement } from 'react';
import * as recharts from 'recharts';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { buildChartElement } from '../ChartPrimitive.js';
import { createChartInstance, type ChartInstance } from '../../utils/chartUtils.js';

const chart = (chartType: ChartInstance['chartType']): ChartInstance => ({
  ...createChartInstance(chartType, 1920, 1080),
  id: 'c1',
  chartType,
  width: 480,
  height: 320,
  data: [
    { name: 'K1', value: 4 },
    { name: 'K2', value: 2 },
  ],
  series: [
    { name: 'Reihe 1', values: [4, 2] },
    { name: 'Reihe 2', values: [1, 3] },
    { name: 'Reihe 3', values: [2, 5] },
  ],
  colors: ['#111111', '#225522', '#aa3333'],
  showLegend: true,
  showValues: false,
});

describe('chart cues besides colour', () => {
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      font: '',
      measureText: (text: string) => ({ width: text.length * 8 }),
    } as unknown as CanvasRenderingContext2D);
  });

  it('dashes every line after the first, in the chart and in the legend', () => {
    const { container } = render(buildChartElement(recharts, chart('line')));
    const curves = [...container.querySelectorAll('.recharts-line-curve')];
    expect(curves.map((c) => c.getAttribute('stroke-dasharray'))).toEqual([null, '10 5', '3 4']);
    const keys = [...container.querySelectorAll('g[transform^="translate"] > line')];
    expect(keys.map((k) => k.getAttribute('stroke-dasharray'))).toEqual([null, '10 5', '3 4']);
  });

  it('fills the bars of later series with a pattern the legend repeats', () => {
    const { container } = render(buildChartElement(recharts, chart('bar')));
    const fills = new Set(
      [...container.querySelectorAll('.recharts-bar-rectangle path')].map((b) =>
        b.getAttribute('fill')
      )
    );
    expect(fills).toEqual(new Set(['#111111', 'url(#gg-chart-c1-p1)', 'url(#gg-chart-c1-p2)']));
    expect(container.querySelector('pattern#gg-chart-c1-p1')).not.toBeNull();
    const swatches = [...container.querySelectorAll('g[transform^="translate"] > rect[rx="3"]')];
    expect(swatches.map((r) => r.getAttribute('fill'))).toEqual([
      '#111111',
      'url(#gg-chart-c1-p1)',
      'url(#gg-chart-c1-p2)',
    ]);
  });

  it('names every pie slice, also with the legend on and the values off', () => {
    // Recharts draws slice labels in a layer jsdom does not lay out; the label renderer is
    // called directly instead.
    const pie = buildChartElement(recharts, chart('pie')) as ReactElement<{
      children: ReactElement<{ label: ((p: object) => ReactElement) | false }>[];
    }>;
    const label = pie.props.children[0]!.props.label;
    expect(label).not.toBe(false);
    const at = { x: 0, y: 0, textAnchor: 'start' };
    const { container } = render(
      <svg>{(label as (p: object) => ReactElement)({ ...at, name: 'K1', value: 4 })}</svg>
    );
    expect(container.textContent).toBe('K1');
  });
});
