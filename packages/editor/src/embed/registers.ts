// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The editor's module-level registers (brand, messages, templates), filled from the props of
 * `GgraphicEditor` and `GgraphicPreview` alike, so the two agree on what is registered.
 */
import { type BrandPack } from '@ggraphic/core';

import { registerBrandPacks } from '../brand/brandRegistry.js';
import { registerMessages, type MessageLocale } from '../i18n/messages.js';
import { createPageConfig } from '../page/config.js';
import { type TemplatePack } from '../page/templatePack.js';
import {
  defineTemplate,
  getTemplate,
  registerTemplates,
  type TemplateDefinition,
} from '../templates/registry.js';

import { BLANK_PAGE_ID } from './blankPage.js';

const BLANK_PAGE = defineTemplate({
  id: BLANK_PAGE_ID,
  load: (formatId?: string) =>
    Promise.resolve(createPageConfig({ id: BLANK_PAGE_ID, formatId, seedFor: () => ({}) })),
});

/**
 * Registers what the registry does not hold yet. Template ids are stored in documents and the
 * registry never replaces one, so a second pack with an id already taken keeps the first.
 */
function registerOnce(definitions: readonly TemplateDefinition[]): void {
  const fresh = definitions.filter((d) => getTemplate(d.id) === undefined);
  if (fresh.length > 0) registerTemplates(...fresh);
}

/** What the registers were last filled from. */
let registered: { brand: BrandPack; locale: MessageLocale; templates: TemplatePack } | null = null;

/**
 * Fills the brand, message and template registers before anything renders. Idempotent: the
 * same props register nothing again, so a re-render or a second editor or preview with the same
 * props is free. The registers are module-level, so everything on one page shares one brand and
 * locale.
 */
export function syncRegisters(
  brand: BrandPack,
  locale: MessageLocale,
  templates: TemplatePack
): void {
  if (registered?.brand !== brand) registerBrandPacks([brand]);
  if (registered?.locale !== locale) registerMessages(locale);
  if (registered?.templates !== templates) registerOnce([BLANK_PAGE, ...templates.definitions]);
  registered = { brand, locale, templates };
}
