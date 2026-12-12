// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Recent colours" remembers a deliberate pick, not every 250 ms tick of a drag in the native
 * picker: the sidebar rows apply live in `onPick` and remember in `onCommit`.
 */
import { act, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CanvasEditorProvider } from '../../CanvasEditorProvider.js';
import { OutlineSettings } from './effects/OutlineSettings.js';
import { ShadowSettings } from './effects/ShadowSettings.js';
import { GradientSettings } from './effects/GradientSettings.js';
import { messages } from '../../i18n/catalogue.js';

const push = vi.fn();
const service = { useRecentColors: () => ({ colors: [] as string[], push }) };

beforeEach(() => {
  vi.useFakeTimers();
  push.mockClear();
});
afterEach(() => vi.useRealTimers());

function drag(onChange: ReturnType<typeof vi.fn>) {
  const input = screen.getAllByLabelText(messages().common.ownColor)[0] as HTMLInputElement;
  input.value = '#112233';
  act(() => {
    input.dispatchEvent(new Event('input', { bubbles: true }));
    vi.advanceTimersByTime(300);
  });
  expect(onChange).toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
  act(() => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(push).toHaveBeenCalledTimes(1);
  expect(push).toHaveBeenCalledWith('#112233');
}

describe.each([
  [
    'outline',
    (onChange: () => void) => (
      <OutlineSettings stroke="#000000" strokeWidth={2} onChange={onChange} />
    ),
  ],
  [
    'shadow',
    (onChange: () => void) => (
      <ShadowSettings shadowColor="#000000" shadowBlur={4} onChange={onChange} />
    ),
  ],
  [
    'gradient',
    (onChange: () => void) => (
      <GradientSettings
        currentColor="#000000"
        gradient={{
          type: 'linear',
          angle: 0,
          stops: [
            { offset: 0, color: '#000000' },
            { offset: 1, color: '#ffffff' },
          ],
        }}
        onChange={onChange}
      />
    ),
  ],
] as const)('%s colour row', (_name, ui) => {
  it('remembers the dragged colour once, when the pick settles', () => {
    const onChange = vi.fn();
    render(
      <CanvasEditorProvider services={{ recentColors: service }}>
        {ui(onChange)}
      </CanvasEditorProvider>
    );
    drag(onChange);
  });
});

describe('every sidebar colour row', () => {
  const ROWS = [
    'effects/GradientSettings.tsx',
    'effects/OutlineSettings.tsx',
    'effects/ShadowSettings.tsx',
    'tools/BlobCreatorTool.tsx',
    'tools/GradientTextTool.tsx',
    'tools/TextPathCreatorTool.tsx',
    'ChartSettingsSection.tsx',
    'IllustrationSettings.tsx',
    'ImageAdjustSection.tsx',
  ];
  it.each(ROWS)('%s gives each CustomColorSwatch an onCommit', (file) => {
    const code = readFileSync(resolve(__dirname, file), 'utf8');
    const swatches = code.match(/<CustomColorSwatch\b[\s\S]*?\/>/g) ?? [];
    expect(swatches.length).toBeGreaterThan(0);
    for (const swatch of swatches) expect(swatch).toContain('onCommit');
  });
});
