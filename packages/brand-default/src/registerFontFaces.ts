// SPDX-License-Identifier: AGPL-3.0-only
import { BRAND_FONT_UNICODE_RANGES, type BrandFontFace } from './fontFaces.js';

/**
 * The URL a bundler hands back for a `.woff2` import: a string (Vite, webpack, Next, and Metro on
 * web, which emits non-image assets as a path string), or an object carrying it (`{ default }` from
 * an interop wrapper, `{ uri }` from Metro's sized assets). Anything else is a bundler this
 * package has not met, and a missing font is better reported than guessed at.
 */
export function assetUrl(asset: unknown): string {
  if (typeof asset === 'string') return asset;
  if (typeof asset === 'object' && asset !== null) {
    if ('default' in asset) return assetUrl(asset.default);
    if ('uri' in asset && typeof asset.uri === 'string') return asset.uri;
  }
  throw new Error(`@ggraphic/brand-default: unsupported font asset (${typeof asset})`);
}

/**
 * Adds each face to `document.fonts`. A face is fetched when text first uses it, as with the
 * stylesheet, so the unused subsets (latin-ext, vietnamese) cost nothing. Does nothing without a
 * document (server rendering).
 */
export function registerFontFaces(
  faces: readonly BrandFontFace[],
  fontSet: FontFaceSet | null = typeof document === 'undefined' ? null : document.fonts
): void {
  if (!fontSet) return;
  for (const face of faces) {
    const unicodeRange = BRAND_FONT_UNICODE_RANGES[face.family]?.[face.subset];
    if (!unicodeRange)
      throw new Error(
        `@ggraphic/brand-default: no unicode range for ${face.family} ${face.subset}`
      );
    fontSet.add(
      new FontFace(face.family, `url(${JSON.stringify(assetUrl(face.file))})`, {
        weight: face.weight,
        style: face.style,
        display: 'swap',
        unicodeRange,
      })
    );
  }
}
