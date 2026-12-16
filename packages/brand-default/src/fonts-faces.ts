// SPDX-License-Identifier: AGPL-3.0-only
// The brand fonts through the FontFace API instead of stylesheets, for hosts whose bundler leaves
// `url()` in imported CSS unresolved (Expo DOM components on Metro). Import this OR `./fonts`.
import { BRAND_FONT_FACES } from './fontFaces.js';
import { registerFontFaces } from './registerFontFaces.js';

registerFontFaces(BRAND_FONT_FACES);
