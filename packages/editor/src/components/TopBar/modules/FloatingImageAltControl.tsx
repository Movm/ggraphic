// SPDX-License-Identifier: AGPL-3.0-only
import React, { useId, useState } from 'react';
import { PiTextAlignLeft } from 'react-icons/pi';

import { TILE, TileCaption, useBarTiles } from '../barTiles.js';
import { useMessages } from '../../../i18n/messages.js';
import { MOBILE_INPUT_TEXT } from '../../../sidebar/sidebarStyles.js';
import { Popover, PopoverContent, PopoverTrigger } from '../../../ui/popover.js';

interface FloatingImageAltControlProps {
  /** The picture's alt text; blank means decoration. */
  alt: string;
  onAltChange: (alt: string) => void;
}

const TRIGGER_BTN =
  'inline-flex items-center gap-1.5 h-8 max-canvas-mobile:h-11 shrink-0 rounded-md border-none bg-transparent px-2 cursor-pointer whitespace-nowrap text-[13px] font-medium text-[var(--editor-text)] transition-colors duration-150 hover:bg-[var(--editor-surface-hover)] hover:text-[var(--editor-active-fg)] data-[state=open]:bg-[var(--editor-active-bg)] data-[state=open]:text-[var(--editor-active-fg)]';

/**
 * The picture's alt text: a button that opens one labelled field. With text, a tagged PDF writes
 * the picture as a `/Figure` with that text as `/Alt`; empty, as decoration. The field keeps its
 * own draft, so a toolbar report that lags a keystroke cannot move the caret; mount it per
 * picture (`key`).
 */
export function FloatingImageAltControl({ alt, onAltChange }: FloatingImageAltControlProps) {
  const t = useMessages();
  const tiles = useBarTiles();
  const fieldId = useId();
  const hintId = useId();
  const [draft, setDraft] = useState(alt);
  const label = t.topBar.imageAlt;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className={tiles ? TILE : TRIGGER_BTN} title={label} type="button">
          {tiles && <PiTextAlignLeft size={18} aria-hidden="true" />}
          {tiles ? <TileCaption>{label}</TileCaption> : label}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="z-[10001] w-72 flex flex-col gap-1.5 p-3"
        align="center"
        aria-label={label}
      >
        <label htmlFor={fieldId} className="text-xs font-semibold text-[var(--editor-text)]">
          {label}
        </label>
        <textarea
          id={fieldId}
          aria-describedby={hintId}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            onAltChange(e.target.value);
          }}
          rows={4}
          className={`w-full resize-y rounded-lg border border-[var(--editor-border)] bg-[var(--editor-surface)] p-2 text-sm ${MOBILE_INPUT_TEXT} text-[var(--editor-text)] leading-snug`}
        />
        <p id={hintId} className="m-0 text-xs text-[var(--editor-text-muted)]">
          {t.topBar.imageAltHint}
        </p>
      </PopoverContent>
    </Popover>
  );
}
