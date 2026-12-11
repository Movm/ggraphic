// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Every hand-built colour swatch row renders through `SwatchGrid`. A row that
 * maps colours straight to `<button>`s loses the shared ring, roving focus and
 * the 44 px touch target, and never shows the recently used colours.
 * (`ShapesSection` has no colour row: its tiles pick a shape, not a colour.)
 */
const ROWS = [
  'sidebar/sections/effects/GradientSettings.tsx',
  'sidebar/sections/effects/OutlineSettings.tsx',
  'sidebar/sections/effects/ShadowSettings.tsx',
  'sidebar/sections/tools/BlobCreatorTool.tsx',
  'sidebar/sections/tools/GradientTextTool.tsx',
  'sidebar/sections/tools/TextPathCreatorTool.tsx',
  'sidebar/sections/ChartSettingsSection.tsx',
  'sidebar/sections/IllustrationSettings.tsx',
  'sidebar/sections/ImageAdjustSection.tsx',
  'components/TextFormatButtons.tsx',
];

const src = (file: string) => readFileSync(resolve(__dirname, '../..', file), 'utf8');

describe('swatch rows', () => {
  it.each(ROWS)('%s renders its colours through SwatchGrid', (file) => {
    const code = src(file);
    expect(code).toMatch(/import \{[^}]*\bSwatchGrid\b[^}]*\} from '[^']*color\/SwatchGrid\.js'/);
    expect(code).toContain('<SwatchGrid');
  });

  it.each(ROWS)('%s builds no swatch buttons by hand', (file) => {
    expect(src(file)).not.toMatch(/\.map\(\((?:c|color)\) => (?:\(|\{[^}]*return \()\s*<button/);
  });
});
