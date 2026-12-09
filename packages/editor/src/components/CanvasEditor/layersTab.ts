// SPDX-License-Identifier: AGPL-3.0-only
import { PiListNumbers, PiStack } from 'react-icons/pi';

import { messages } from '../../i18n/catalogue.js';

import type { SidebarTab } from '../../sidebar/types.js';

/**
 * „Ebenen": jedes Element der aktiven Seite als Liste (`LayersSection`), der
 * Weg zu allem auf der Fläche für Tastatur und Screenreader (#4953). Wie die
 * Vorlagen hängt der Editor den Bereich selbst an, statt dass jede Config ihn
 * führt: die Liste füllt sich aus dem Bericht der aktiven Seite (Zeichenfolge
 * und Auswahl), nicht aus `state`/`actions` einer Section. Aus
 * `configs/commonSections.ts` käme mit dem Reiter jede Section in den
 * Editor-Chunk, die die Configs sonst erst beim Laden nachziehen.
 */
export const layersTab: SidebarTab = {
  id: 'layers',
  icon: PiStack,
  // Lazily, so the language registered later still applies.
  get label() {
    return messages().sidebar.layers.title;
  },
  get ariaLabel() {
    return messages().sidebar.layers.tabAriaLabel;
  },
};

/**
 * „Seitenelemente": dieselben Elemente in Lesereihenfolge, mit Lage und
 * Alt-Text (`utils/pageElements.ts`) — die Seite, wie ein Screenreader sie
 * liest. Auch über Alt+Umschalt+E erreichbar.
 */
export const pageElementsTab: SidebarTab = {
  id: 'page-elements',
  icon: PiListNumbers,
  get label() {
    return messages().sidebar.pageElements.title;
  },
  get ariaLabel() {
    return messages().sidebar.pageElements.tabAriaLabel;
  },
};

/**
 * Als letzte Bereiche. Mobil hat die feste Leiste sechs Plätze, die Ebenen
 * nehmen den letzten; die Seitenelemente öffnet dort nur das Kürzel.
 */
export function withLayersTab(tabs: readonly SidebarTab[], mobile = false): SidebarTab[] {
  return mobile ? [...tabs, layersTab] : [...tabs, layersTab, pageElementsTab];
}

/** Alt+Umschalt+E öffnet die Seitenelemente. `code`, weil Alt auf dem Mac ein Zeichen daraus macht. */
export function isPageElementsShortcut(e: KeyboardEvent): boolean {
  return e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyE';
}
