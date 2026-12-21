// SPDX-License-Identifier: AGPL-3.0-only
// The faces of the neutral brand as bundler assets, for hosts whose bundler does not resolve
// `url()` inside imported CSS (Expo DOM components on Metro). Same families, weights, styles and
// subsets as the `@fontsource` stylesheets that `fonts.ts` imports; `fontFaces.vitest.ts` compares
// the two, so a face added to one cannot be forgotten in the other.
import bricolage_400_vietnamese from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-vietnamese-400-normal.woff2';
import bricolage_400_latinExt from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-ext-400-normal.woff2';
import bricolage_400_latin from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-400-normal.woff2';
import bricolage_500_vietnamese from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-vietnamese-500-normal.woff2';
import bricolage_500_latinExt from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-ext-500-normal.woff2';
import bricolage_500_latin from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-500-normal.woff2';
import bricolage_600_vietnamese from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-vietnamese-600-normal.woff2';
import bricolage_600_latinExt from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-ext-600-normal.woff2';
import bricolage_600_latin from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-600-normal.woff2';
import bricolage_700_vietnamese from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-vietnamese-700-normal.woff2';
import bricolage_700_latinExt from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-ext-700-normal.woff2';
import bricolage_700_latin from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff2';
import bricolage_800_vietnamese from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-vietnamese-800-normal.woff2';
import bricolage_800_latinExt from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-ext-800-normal.woff2';
import bricolage_800_latin from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2';
import instrumentSans_400_latinExt from '@fontsource/instrument-sans/files/instrument-sans-latin-ext-400-normal.woff2';
import instrumentSans_400_latin from '@fontsource/instrument-sans/files/instrument-sans-latin-400-normal.woff2';
import instrumentSans_700_latinExt from '@fontsource/instrument-sans/files/instrument-sans-latin-ext-700-normal.woff2';
import instrumentSans_700_latin from '@fontsource/instrument-sans/files/instrument-sans-latin-700-normal.woff2';
import instrumentSans_400i_latinExt from '@fontsource/instrument-sans/files/instrument-sans-latin-ext-400-italic.woff2';
import instrumentSans_400i_latin from '@fontsource/instrument-sans/files/instrument-sans-latin-400-italic.woff2';
import instrumentSans_700i_latinExt from '@fontsource/instrument-sans/files/instrument-sans-latin-ext-700-italic.woff2';
import instrumentSans_700i_latin from '@fontsource/instrument-sans/files/instrument-sans-latin-700-italic.woff2';
import fraunces_400_vietnamese from '@fontsource/fraunces/files/fraunces-vietnamese-400-normal.woff2';
import fraunces_400_latinExt from '@fontsource/fraunces/files/fraunces-latin-ext-400-normal.woff2';
import fraunces_400_latin from '@fontsource/fraunces/files/fraunces-latin-400-normal.woff2';
import fraunces_700_vietnamese from '@fontsource/fraunces/files/fraunces-vietnamese-700-normal.woff2';
import fraunces_700_latinExt from '@fontsource/fraunces/files/fraunces-latin-ext-700-normal.woff2';
import fraunces_700_latin from '@fontsource/fraunces/files/fraunces-latin-700-normal.woff2';
import fraunces_400i_vietnamese from '@fontsource/fraunces/files/fraunces-vietnamese-400-italic.woff2';
import fraunces_400i_latinExt from '@fontsource/fraunces/files/fraunces-latin-ext-400-italic.woff2';
import fraunces_400i_latin from '@fontsource/fraunces/files/fraunces-latin-400-italic.woff2';
import fraunces_700i_vietnamese from '@fontsource/fraunces/files/fraunces-vietnamese-700-italic.woff2';
import fraunces_700i_latinExt from '@fontsource/fraunces/files/fraunces-latin-ext-700-italic.woff2';
import fraunces_700i_latin from '@fontsource/fraunces/files/fraunces-latin-700-italic.woff2';
import anton_400_vietnamese from '@fontsource/anton/files/anton-vietnamese-400-normal.woff2';
import anton_400_latinExt from '@fontsource/anton/files/anton-latin-ext-400-normal.woff2';
import anton_400_latin from '@fontsource/anton/files/anton-latin-400-normal.woff2';

export type BrandFontSubset = 'latin' | 'latin-ext' | 'vietnamese';

export interface BrandFontFace {
  family: string;
  weight: string;
  style: 'normal' | 'italic';
  subset: BrandFontSubset;
  /** What the bundler returns for the `.woff2` import: a URL string, or an object carrying one. */
  file: unknown;
}

const VIETNAMESE =
  'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB';
const LATIN_EXT =
  'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF';
/** `latin-ext` of a family @fontsource has not rebuilt since adding the currency signs U+20C1–20C4. */
const LATIN_EXT_TO_20C0 = LATIN_EXT.replace('U+20AD-20C4', 'U+20AD-20C0');
const LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';

/**
 * The `unicode-range` of each family and subset, as its `@fontsource` stylesheet declares it. The
 * families drift apart when @fontsource rebuilds one before another; `fontFaces.vitest.ts` holds
 * each entry to its stylesheet.
 */
export const BRAND_FONT_UNICODE_RANGES: Record<string, Partial<Record<BrandFontSubset, string>>> = {
  'Bricolage Grotesque': { vietnamese: VIETNAMESE, 'latin-ext': LATIN_EXT, latin: LATIN },
  Fraunces: { vietnamese: VIETNAMESE, 'latin-ext': LATIN_EXT, latin: LATIN },
  Anton: { vietnamese: VIETNAMESE, 'latin-ext': LATIN_EXT_TO_20C0, latin: LATIN },
  'Instrument Sans': { 'latin-ext': LATIN_EXT_TO_20C0, latin: LATIN },
};

export const BRAND_FONT_FACES: readonly BrandFontFace[] = [
  {
    family: 'Bricolage Grotesque',
    weight: '400',
    style: 'normal',
    subset: 'vietnamese',
    file: bricolage_400_vietnamese,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '400',
    style: 'normal',
    subset: 'latin-ext',
    file: bricolage_400_latinExt,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '400',
    style: 'normal',
    subset: 'latin',
    file: bricolage_400_latin,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '500',
    style: 'normal',
    subset: 'vietnamese',
    file: bricolage_500_vietnamese,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '500',
    style: 'normal',
    subset: 'latin-ext',
    file: bricolage_500_latinExt,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '500',
    style: 'normal',
    subset: 'latin',
    file: bricolage_500_latin,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '600',
    style: 'normal',
    subset: 'vietnamese',
    file: bricolage_600_vietnamese,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '600',
    style: 'normal',
    subset: 'latin-ext',
    file: bricolage_600_latinExt,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '600',
    style: 'normal',
    subset: 'latin',
    file: bricolage_600_latin,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '700',
    style: 'normal',
    subset: 'vietnamese',
    file: bricolage_700_vietnamese,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '700',
    style: 'normal',
    subset: 'latin-ext',
    file: bricolage_700_latinExt,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '700',
    style: 'normal',
    subset: 'latin',
    file: bricolage_700_latin,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '800',
    style: 'normal',
    subset: 'vietnamese',
    file: bricolage_800_vietnamese,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '800',
    style: 'normal',
    subset: 'latin-ext',
    file: bricolage_800_latinExt,
  },
  {
    family: 'Bricolage Grotesque',
    weight: '800',
    style: 'normal',
    subset: 'latin',
    file: bricolage_800_latin,
  },
  {
    family: 'Instrument Sans',
    weight: '400',
    style: 'normal',
    subset: 'latin-ext',
    file: instrumentSans_400_latinExt,
  },
  {
    family: 'Instrument Sans',
    weight: '400',
    style: 'normal',
    subset: 'latin',
    file: instrumentSans_400_latin,
  },
  {
    family: 'Instrument Sans',
    weight: '700',
    style: 'normal',
    subset: 'latin-ext',
    file: instrumentSans_700_latinExt,
  },
  {
    family: 'Instrument Sans',
    weight: '700',
    style: 'normal',
    subset: 'latin',
    file: instrumentSans_700_latin,
  },
  {
    family: 'Instrument Sans',
    weight: '400',
    style: 'italic',
    subset: 'latin-ext',
    file: instrumentSans_400i_latinExt,
  },
  {
    family: 'Instrument Sans',
    weight: '400',
    style: 'italic',
    subset: 'latin',
    file: instrumentSans_400i_latin,
  },
  {
    family: 'Instrument Sans',
    weight: '700',
    style: 'italic',
    subset: 'latin-ext',
    file: instrumentSans_700i_latinExt,
  },
  {
    family: 'Instrument Sans',
    weight: '700',
    style: 'italic',
    subset: 'latin',
    file: instrumentSans_700i_latin,
  },
  {
    family: 'Fraunces',
    weight: '400',
    style: 'normal',
    subset: 'vietnamese',
    file: fraunces_400_vietnamese,
  },
  {
    family: 'Fraunces',
    weight: '400',
    style: 'normal',
    subset: 'latin-ext',
    file: fraunces_400_latinExt,
  },
  { family: 'Fraunces', weight: '400', style: 'normal', subset: 'latin', file: fraunces_400_latin },
  {
    family: 'Fraunces',
    weight: '700',
    style: 'normal',
    subset: 'vietnamese',
    file: fraunces_700_vietnamese,
  },
  {
    family: 'Fraunces',
    weight: '700',
    style: 'normal',
    subset: 'latin-ext',
    file: fraunces_700_latinExt,
  },
  { family: 'Fraunces', weight: '700', style: 'normal', subset: 'latin', file: fraunces_700_latin },
  {
    family: 'Fraunces',
    weight: '400',
    style: 'italic',
    subset: 'vietnamese',
    file: fraunces_400i_vietnamese,
  },
  {
    family: 'Fraunces',
    weight: '400',
    style: 'italic',
    subset: 'latin-ext',
    file: fraunces_400i_latinExt,
  },
  {
    family: 'Fraunces',
    weight: '400',
    style: 'italic',
    subset: 'latin',
    file: fraunces_400i_latin,
  },
  {
    family: 'Fraunces',
    weight: '700',
    style: 'italic',
    subset: 'vietnamese',
    file: fraunces_700i_vietnamese,
  },
  {
    family: 'Fraunces',
    weight: '700',
    style: 'italic',
    subset: 'latin-ext',
    file: fraunces_700i_latinExt,
  },
  {
    family: 'Fraunces',
    weight: '700',
    style: 'italic',
    subset: 'latin',
    file: fraunces_700i_latin,
  },
  {
    family: 'Anton',
    weight: '400',
    style: 'normal',
    subset: 'vietnamese',
    file: anton_400_vietnamese,
  },
  {
    family: 'Anton',
    weight: '400',
    style: 'normal',
    subset: 'latin-ext',
    file: anton_400_latinExt,
  },
  { family: 'Anton', weight: '400', style: 'normal', subset: 'latin', file: anton_400_latin },
];
