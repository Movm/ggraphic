// SPDX-License-Identifier: AGPL-3.0-only
import type { SidebarTab as ChromeSidebarTab } from '@ggraphic/editor-chrome';

export { type BackgroundColorOption } from '@ggraphic/core';

/**
 * The sidebar tab ids the editor itself knows.
 *
 * Unified tabs (used in heterogeneous multi-page):
 * - 'text': Text editing section
 * - 'elements': Decorative elements (icons, shapes, illustrations)
 * - 'share': Export and sharing options
 *
 * Legacy tabs (template-specific, being migrated):
 * - 'assets': Elements section (→ 'elements')
 * - 'position': template-specific position controls
 * - 'fontsize': Deprecated - merged into 'text'
 */
export type CoreSidebarTabId =
  // Unified tab IDs (used in heterogeneous multi-page mode)
  | 'text'
  | 'elements'
  | 'share'
  | 'uploads'
  | 'tools'
  | 'chat'
  // Editor-level: every element of the active page (components/CanvasEditor/layersTab.ts)
  | 'layers'
  // Editor-level: the same elements in reading order (utils/pageElements.ts)
  | 'page-elements'
  // Editor-level, opened from the context bar's "Effekte" (sidebar/sections/EffectsSection.tsx)
  | 'effects'
  // Editor-level, opened from the context bar's colour button (components/color/ColorPanel.tsx)
  | 'color'
  // Legacy/template-specific tab IDs (for backwards compatibility)
  | 'fontsize'
  | 'assets'
  | 'position'
  | 'settings'
  | 'frame-settings'
  | 'chart-settings'
  | 'image-adjust'
  | 'design';

/**
 * A sidebar tab id: one the editor knows, or one a host's config brings with
 * its own section. `string & {}` keeps the core ids as completions.
 */
export type SidebarTabId = CoreSidebarTabId | (string & {});

export type SidebarTab = ChromeSidebarTab<SidebarTabId>;
