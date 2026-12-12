// SPDX-License-Identifier: AGPL-3.0-only
import { bindPatch } from '../../brand/bindPick.js';
import { useDocumentBrand } from '../../brand/documentBrand.js';
import { SwatchGrid, withRecentColors } from '../../components/color/SwatchGrid.js';
import { CustomColorSwatch } from '../../components/CustomColorSwatch.js';
import { useRecentColors } from '../../hostServices.js';
import { asColorOptions } from '../../utils/colorOptions.js';
import { useMessages } from '../../i18n/messages.js';
import { cn } from '../../utils/cn.js';
import { PiTrash, PiCopy } from 'react-icons/pi';

import { SidebarSlider } from '../components/SidebarSlider.js';
import { ACTION_BTN, ACTION_BTN_DANGER, SECTION_HEADER, SECTION_TITLE } from '../sidebarStyles.js';

import type {
  IllustrationInstance,
  KawaiiMood,
  KawaiiInstance,
} from '../../utils/illustrations/types.js';

const MOOD_OPTIONS: { id: KawaiiMood; label: string }[] = [
  { id: 'happy', label: '😊' },
  { id: 'blissful', label: '😌' },
  { id: 'lovestruck', label: '😍' },
  { id: 'shocked', label: '😲' },
  { id: 'sad', label: '😢' },
];

export interface IllustrationSettingsProps {
  selectedIllustration: IllustrationInstance;
  onUpdateIllustration: (id: string, partial: Partial<IllustrationInstance>) => void;
  onRemoveIllustration: (id: string) => void;
  onDuplicateIllustration?: (id: string) => void;
}

/** Mood, colour and opacity of the illustration selected on the canvas. */
export function IllustrationSettings({
  selectedIllustration,
  onUpdateIllustration,
  onRemoveIllustration,
  onDuplicateIllustration,
}: IllustrationSettingsProps) {
  const t = useMessages();
  const brand = useDocumentBrand();
  const recent = useRecentColors();
  const isKawaiiSelected = selectedIllustration.source === 'kawaii';
  const kawaiiInstance = isKawaiiSelected ? (selectedIllustration as KawaiiInstance) : null;

  return (
    <div className="flex flex-col gap-[var(--spacing-small)] p-[var(--spacing-small)] bg-background-alt rounded-[var(--border-radius-md)] mt-auto">
      <div className={SECTION_HEADER}>
        <span className={SECTION_TITLE}>
          {isKawaiiSelected ? t.sidebar.illustration.editCharacter : t.sidebar.illustration.edit}
        </span>
        {onDuplicateIllustration && (
          <button
            className={ACTION_BTN}
            onClick={() => onDuplicateIllustration(selectedIllustration.id)}
            title={t.commands.duplicate}
          >
            <PiCopy size={12} />
          </button>
        )}
        <button
          className={ACTION_BTN_DANGER}
          onClick={() => onRemoveIllustration(selectedIllustration.id)}
          title={t.sidebar.imageAdjust.remove}
        >
          <PiTrash size={12} />
        </button>
      </div>

      {/* Mood selector (only Kawaii) */}
      {kawaiiInstance && (
        <div className="flex flex-col gap-xs">
          <span className="text-[length:var(--font-size-sm)] text-foreground-muted mb-xs">
            {t.sidebar.illustration.mood}
          </span>
          <div className="flex gap-xs flex-wrap">
            {MOOD_OPTIONS.map((mood) => (
              <button
                key={mood.id}
                className={cn(
                  'w-8 h-8 rounded-[var(--border-radius-md)] border border-[var(--border-default,rgba(0,0,0,0.1))] bg-background cursor-pointer text-lg flex items-center justify-center transition-all duration-150 p-0 hover:border-primary-600',
                  kawaiiInstance.mood === mood.id &&
                    'border-primary-600 bg-[var(--primary-50,#e8f5e9)]'
                )}
                onClick={() => onUpdateIllustration(kawaiiInstance.id, { mood: mood.id })}
                title={mood.id}
              >
                {mood.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Color grid (All) */}
      {selectedIllustration && (
        <div className="flex flex-col gap-xs">
          <span className="text-[length:var(--font-size-sm)] text-foreground-muted mb-xs">
            {t.sidebar.chart.color}
          </span>
          <SwatchGrid
            size="sm"
            label={t.sidebar.chart.color}
            options={withRecentColors(asColorOptions(brand.palette), recent.colors, brand)}
            value={selectedIllustration.color}
            onPick={(color, ref) => {
              onUpdateIllustration(selectedIllustration.id, {
                color,
                ...bindPatch(selectedIllustration.bind, 'color', color, ref),
              });
              recent.push(color);
            }}
            trailing={
              <CustomColorSwatch
                value={selectedIllustration.color}
                presets={brand.palette.map((color) => color.color)}
                onPick={(color) =>
                  onUpdateIllustration(selectedIllustration.id, {
                    color,
                    ...bindPatch(selectedIllustration.bind, 'color', color),
                  })
                }
                onCommit={(color) => recent.push(color)}
                className="size-7"
                outlineOffset={3}
              />
            }
          />
        </div>
      )}

      {/* Opacity slider (Both) */}
      <div className="flex flex-col gap-xs">
        <SidebarSlider
          value={selectedIllustration.opacity}
          onValueChange={(opacity) => onUpdateIllustration(selectedIllustration.id, { opacity })}
          min={0.1}
          max={1}
          step={0.05}
          label={t.sidebar.illustration.transparency}
          unit="%"
        />
      </div>
    </div>
  );
}
