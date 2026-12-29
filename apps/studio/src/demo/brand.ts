// SPDX-License-Identifier: AGPL-3.0-only
/** The one brand of the demo: an invented association. Visitors cannot change it. */
import { defineBrand, type BrandPack } from '@ggraphic/core';

export const demoBrand: BrandPack = defineBrand({
  id: 'demo',
  name: 'Harbour Garden',
  colors: { primary: '#0B4F6C', secondary: '#E4572E', accent: '#F4B942' },
  // Both ship with the Studio.
  fonts: { headline: 'Bricolage Grotesque', body: 'Instrument Sans', serif: 'Fraunces' },
});
