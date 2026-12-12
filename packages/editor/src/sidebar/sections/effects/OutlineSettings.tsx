// SPDX-License-Identifier: AGPL-3.0-only
import { Slider } from 'radix-ui';
import React from 'react';

import { useDocumentBrand } from '../../../brand/documentBrand.js';
import { SwatchGrid, withRecentColors } from '../../../components/color/SwatchGrid.js';
import { CustomColorSwatch } from '../../../components/CustomColorSwatch.js';
import { useRecentColors } from '../../../hostServices.js';
import { useMessages } from '../../../i18n/messages.js';
import { EffectCard } from './EffectCard.js';
import { colorName } from '../../../utils/colorNames.js';

interface OutlineSettingsProps {
  stroke?: string;
  strokeWidth?: number;
  onChange: (patch: { stroke?: string; strokeWidth?: number }) => void;
}

const DEFAULT_WIDTH = 2;

/** Kontur eines freien Textes, im Bereich „Effekte“. */
export function OutlineSettings({ stroke, strokeWidth, onChange }: OutlineSettingsProps) {
  const brand = useDocumentBrand();
  const { outlines } = brand.effects;
  const t = useMessages();
  const recent = useRecentColors();
  const apply = (color: string) => onChange({ stroke: color });
  const pick = (color: string) => {
    apply(color);
    recent.push(color);
  };
  const enabled = !!stroke && (strokeWidth ?? 0) > 0;

  const toggle = () => {
    if (enabled) {
      onChange({ stroke: undefined, strokeWidth: 0 });
    } else {
      onChange({ stroke: '#ffffff', strokeWidth: DEFAULT_WIDTH });
    }
  };

  return (
    <EffectCard title={t.topBar.outline} enabled={enabled} onToggle={toggle}>
      <SwatchGrid
        size="sm"
        label={t.sidebar.chart.color}
        options={withRecentColors(
          outlines.map((c) => ({ id: c, name: colorName(c, brand), value: c })),
          recent.colors,
          brand
        )}
        value={stroke}
        onPick={pick}
        trailing={
          <CustomColorSwatch
            value={stroke}
            presets={outlines}
            onPick={apply}
            onCommit={(color) => recent.push(color)}
            className="size-6"
          />
        }
      />
      <div className="flex items-center gap-2">
        <span className="text-[11px] w-12 text-[var(--editor-text-muted)]">
          {t.topBar.strength}
        </span>
        <Slider.Root
          className="relative flex items-center select-none touch-none grow h-4 max-canvas-mobile:h-11"
          value={[strokeWidth ?? DEFAULT_WIDTH]}
          onValueChange={(v) => onChange({ strokeWidth: v[0] })}
          min={0.5}
          max={12}
          step={0.5}
        >
          <Slider.Track className="relative grow rounded-full h-1 bg-[var(--editor-border-soft)]">
            <Slider.Range className="absolute rounded-full h-full bg-[var(--editor-accent)]" />
          </Slider.Track>
          <Slider.Thumb
            className="block size-3 max-canvas-mobile:size-5 bg-white rounded-full border-2 border-[var(--editor-accent)] shadow-[0_1px_3px_rgba(0,0,0,0.2)] cursor-grab focus:outline-none"
            aria-label={t.topBar.outlineWidth}
          />
        </Slider.Root>
        <span className="text-[11px] w-8 text-right tabular-nums text-[var(--editor-text-muted)]">
          {strokeWidth ?? DEFAULT_WIDTH}
        </span>
      </div>
    </EffectCard>
  );
}
