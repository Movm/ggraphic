// SPDX-License-Identifier: AGPL-3.0-only
// Font files imported as bundler assets. What comes back depends on the bundler, so it is `unknown`
// here and narrowed once in `registerFontFaces.ts`.
declare module '*.woff2' {
  const asset: unknown;
  export default asset;
}
