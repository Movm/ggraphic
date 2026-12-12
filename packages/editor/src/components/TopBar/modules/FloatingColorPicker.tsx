// SPDX-License-Identifier: AGPL-3.0-only
import { TILE, useBarTiles } from '../barTiles.js';
import { COLOR_STRIP_TOGGLE } from '../../color/ColorStrip.js';
import { useMessages } from '../../../i18n/messages.js';

interface FloatingColorPickerProps {
  currentColor: string;
  /** Opens the colour panel; the choice itself happens there. */
  onOpen: () => void;
  /** 'font' renders an "A" glyph with a colored underline (text elements); 'swatch' a filled chip. */
  variant?: 'font' | 'swatch';
  /** Set where the button opens something that stays: the phone's colour strip. */
  expanded?: boolean;
}

/** The colour button of the context bar: it shows the colour and opens the panel. */
export function FloatingColorPicker({
  currentColor,
  onOpen,
  variant = 'swatch',
  expanded,
}: FloatingColorPickerProps) {
  const t = useMessages();
  const tiles = useBarTiles();
  // The strip closes on a tap outside it; a tap on this button is the toggle, not "outside".
  const toggle =
    expanded === undefined ? {} : { 'aria-expanded': expanded, [COLOR_STRIP_TOGGLE]: '' as const };
  const title = variant === 'font' ? t.topBar.changeTextColor : t.topBar.changeColor;

  if (tiles) {
    // Als Kachel: Farbe oben, „Farbe“ darunter; der sichtbare Name ist der Name.
    return (
      <div className="flex items-center shrink-0">
        <button
          className={TILE}
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          title={title}
          type="button"
          aria-haspopup="dialog"
          {...toggle}
        >
          {variant === 'font' ? (
            <span className="flex flex-col items-center" aria-hidden>
              <span className="text-[15px] font-bold leading-none">A</span>
              <span
                className="mt-[2px] h-[3px] w-[15px] rounded-[1px]"
                style={{ backgroundColor: currentColor }}
              />
            </span>
          ) : (
            <span
              className="size-[18px] rounded-md border border-[var(--editor-border-strong)]"
              style={{ backgroundColor: currentColor }}
              aria-hidden
            />
          )}
          {t.topBar.tiles.color}
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center shrink-0">
      {variant === 'font' ? (
        <button
          className="inline-flex flex-col items-center justify-center size-8 max-canvas-mobile:size-11 shrink-0 rounded-md border-none bg-transparent cursor-pointer text-[var(--editor-text)] transition-colors duration-150 hover:bg-[var(--editor-surface-hover)]"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          title={title}
          type="button"
          aria-haspopup="dialog"
          {...toggle}
          aria-label={title}
        >
          <span className="text-[15px] font-bold leading-none">A</span>
          <span
            className="mt-[2px] h-[3px] w-[15px] rounded-[1px]"
            style={{ backgroundColor: currentColor }}
          />
        </button>
      ) : (
        <button
          className="size-8 max-canvas-mobile:size-11 shrink-0 rounded-md border border-[var(--editor-border-strong)] cursor-pointer p-0 transition-transform duration-150 hover:-translate-y-0.5 active:scale-90"
          style={{ backgroundColor: currentColor }}
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          title={title}
          type="button"
          aria-haspopup="dialog"
          {...toggle}
          aria-label={title}
        />
      )}
    </div>
  );
}
