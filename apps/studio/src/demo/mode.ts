// SPDX-License-Identifier: AGPL-3.0-only
/**
 * True only in `vite build --mode demo`: the public demo on the ggraphic website. Vite replaces
 * the mode with a literal, so the normal build drops everything behind this flag.
 */
export const IS_DEMO = import.meta.env.MODE === 'demo';
