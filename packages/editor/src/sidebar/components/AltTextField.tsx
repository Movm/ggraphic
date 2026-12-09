// SPDX-License-Identifier: AGPL-3.0-only
import { useAnnounce } from '../../hooks/useAnnounce.js';
import { messages, useMessages } from '../../i18n/messages.js';
import { useAutoSaveStore, useAutoSaveStoreApi } from '../../stores/useAutoSaveStore.js';
import { useId } from 'react';

import { MOBILE_INPUT_TEXT } from '../sidebarStyles.js';

/** Vorschlag aus dem Text auf der Leinwand; ohne Text gibt es keinen Vorschlag. */
export function composeAltText(canvasText: string): string {
  const text = canvasText.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return `${messages().sidebar.altText.suggestion(text)}${/[.!?]$/.test(text) ? '' : '.'}`;
}

/** One page of the design as the share panel describes it. */
export interface SharePage {
  /** Stable per page (the page id): the key the page's alt text is kept under. */
  key: string;
  /** The page's text without inline marks; the suggestion is built from it. */
  imageText: string;
  /** The page on screen, the one „share this page“ sends. */
  current?: boolean;
}

/** Without a host list the panel knows one page: its own text. */
export function singleSharePage(imageText: string): SharePage[] {
  return [{ key: 'page', imageText, current: true }];
}

/** A page with the alt text it carries: the person's edit, else the suggestion. */
export interface PageAltText {
  key: string;
  /** 1-based, as the page is labelled. */
  pageNumber: number;
  text: string;
  current: boolean;
}

/**
 * The alt text of every page. The edits live in the per-editor store, keyed by
 * page, so the sidebar and the top-bar share read and write the same values and
 * a text stays with its page when another page is edited.
 */
export function useShareAltTexts(pages: SharePage[]): {
  alts: PageAltText[];
  setAlt: (key: string, text: string) => void;
} {
  const storeApi = useAutoSaveStoreApi();
  const edited = useAutoSaveStore((s) => s.shareAltTexts);
  const alts = pages.map((page, i) => ({
    key: page.key,
    pageNumber: i + 1,
    text: edited[page.key] ?? composeAltText(page.imageText),
    current: page.current ?? pages.length === 1,
  }));
  const setAlt = (key: string, text: string) => storeApi.getState().setShareAltText(key, text);
  return { alts, setAlt };
}

/**
 * Hängt die Bildbeschreibungen als eigene Zeilen an; ein geleertes Feld hängt
 * nichts an. Mehrere Seiten tragen ihre Nummer, damit jede Beschreibung bei
 * ihrem Bild landet.
 */
export function withAltTexts(shareText: string, alts: readonly PageAltText[]): string {
  const t = messages().sidebar.altText;
  const lines = alts
    .filter((alt) => alt.text.trim())
    .map((alt) =>
      alts.length > 1
        ? t.captionPageLine(alt.pageNumber, alt.text.trim())
        : t.captionLine(alt.text.trim())
    );
  if (lines.length === 0) return shareText;
  return [shareText, ...lines].filter(Boolean).join('\n');
}

/**
 * The alt texts that go into the shared post text: only when the person ticked
 * „Bildbeschreibung im Beitragstext mitschicken" (off by default), else none.
 */
export function useCaptionAltTexts(alts: PageAltText[]): PageAltText[] {
  const include = useAutoSaveStore((s) => s.shareAltTextInCaption);
  return include ? alts : [];
}

interface AltTextFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Own copy button; off where the surrounding page copies the whole post text. */
  showCopy?: boolean;
  /** Field label; the default names one image, a page list names the page. */
  label?: string;
  /**
   * A hint shown once above a list of fields; the field then points at it and
   * draws neither its own hint nor the caption checkbox.
   */
  sharedHintId?: string;
}

/** „Bildbeschreibung im Beitragstext mitschicken“, once per panel. */
function CaptionAltToggle() {
  const t = useMessages();
  const storeApi = useAutoSaveStoreApi();
  const inCaption = useAutoSaveStore((s) => s.shareAltTextInCaption);
  return (
    <label className="flex min-h-6 items-center gap-2 text-sm text-foreground cursor-pointer">
      <input
        type="checkbox"
        checked={inCaption}
        onChange={(e) => storeApi.getState().setShareAltTextInCaption(e.target.checked)}
        className="size-4 accent-primary-600 cursor-pointer"
      />
      {t.sidebar.altText.sendWithPost}
    </label>
  );
}

export function AltTextField({
  value,
  onChange,
  showCopy = true,
  label,
  sharedHintId,
}: AltTextFieldProps) {
  const t = useMessages();
  const fieldId = useId();
  const ownHintId = useId();
  const announce = useAnnounce();

  // Ohne Clipboard-API (WebView, unsicherer Ursprung) oder bei verweigertem
  // Zugriff hört die Person, dass nichts kopiert wurde.
  const copy = () => {
    const failed = () => announce(t.sidebar.altText.copyFailed);
    if (!navigator.clipboard?.writeText) {
      failed();
      return;
    }
    navigator.clipboard.writeText(value).then(() => announce(t.sidebar.altText.copied), failed);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className="text-xs font-semibold text-foreground">
        {label ?? t.sidebar.altText.label}
      </label>
      <textarea
        id={fieldId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={sharedHintId ?? ownHintId}
        rows={4}
        className={`w-full resize-y rounded-lg border border-[var(--editor-border)] bg-[var(--editor-surface)] p-2 text-sm ${MOBILE_INPUT_TEXT} text-[var(--editor-text)] leading-snug`}
      />
      {!sharedHintId && (
        <>
          <p id={ownHintId} className="m-0 text-xs text-foreground-muted leading-snug">
            {t.sidebar.altText.hint}
          </p>
          <CaptionAltToggle />
        </>
      )}
      {showCopy && (
        <button
          type="button"
          onClick={copy}
          disabled={!value.trim()}
          className="self-start min-h-6 rounded-lg border border-editor-border bg-transparent px-3 py-1 text-sm font-medium text-foreground cursor-pointer hover:bg-editor-surface-hover disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {t.sidebar.altText.copy}
        </button>
      )}
    </div>
  );
}

/**
 * One alt-text field per page (WCAG 1.1.1): each page is its own image once
 * posted, so one text for the whole design describes none of them. A single
 * page keeps the one field it always had.
 */
export function ShareAltTextFields({
  alts,
  onChange,
  showCopy = true,
}: {
  alts: PageAltText[];
  onChange: (key: string, text: string) => void;
  showCopy?: boolean;
}) {
  const t = useMessages();
  const hintId = useId();
  if (alts.length === 1) {
    const [only] = alts as [PageAltText];
    return (
      <AltTextField
        value={only.text}
        onChange={(text) => onChange(only.key, text)}
        showCopy={showCopy}
      />
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p id={hintId} className="m-0 text-xs text-foreground-muted leading-snug">
        {t.sidebar.altText.hint}
      </p>
      {alts.map((alt) => (
        <AltTextField
          key={alt.key}
          value={alt.text}
          onChange={(text) => onChange(alt.key, text)}
          showCopy={showCopy}
          label={t.sidebar.altText.pageLabel(alt.pageNumber)}
          sharedHintId={hintId}
        />
      ))}
      <CaptionAltToggle />
    </div>
  );
}
