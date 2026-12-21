// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

import { BRAND_FONT_FACES, BRAND_FONT_UNICODE_RANGES } from './fontFaces.js';
import { assetUrl, registerFontFaces } from './registerFontFaces.js';

const require = createRequire(import.meta.url);
const key = (f: { family: string; weight: string; style: string; subset: string }) =>
  `${f.family}|${f.weight}|${f.style}|${f.subset}`;

/** Every @font-face the stylesheets imported by fonts.ts declare. */
function stylesheetFaces() {
  const source = readFileSync(new URL('./fonts.ts', import.meta.url), 'utf8');
  const out: { family: string; weight: string; style: string; subset: string; range: string }[] =
    [];
  for (const [, spec] of source.matchAll(/import '(@fontsource\/[^']+\.css)'/g)) {
    const css = readFileSync(require.resolve(spec!), 'utf8');
    for (const block of css.matchAll(/@font-face \{([^}]*)\}/g)) {
      const body = block[1]!;
      const get = (p: string) => new RegExp(`${p}:\\s*([^;]+);`).exec(body)![1]!.trim();
      const file = /files\/[\w-]+?-(latin-ext|latin|vietnamese)-\d+-(?:normal|italic)\.woff2/.exec(
        body
      );
      out.push({
        family: get('font-family').replace(/'/g, ''),
        weight: get('font-weight'),
        style: get('font-style'),
        subset: file![1]!,
        range: get('unicode-range'),
      });
    }
  }
  return out;
}

describe('BRAND_FONT_FACES', () => {
  it('covers exactly the faces the stylesheets of fonts.ts declare', () => {
    const css = stylesheetFaces();
    expect(css).toHaveLength(38);
    expect(BRAND_FONT_FACES.map(key).sort()).toEqual(css.map(key).sort());
    for (const face of css)
      expect(BRAND_FONT_UNICODE_RANGES[face.family]?.[face.subset as 'latin'], key(face)).toBe(
        face.range
      );
  });
});

describe('assetUrl', () => {
  it('reads a string, { default } and { uri }', () => {
    expect(assetUrl('/a.woff2')).toBe('/a.woff2');
    expect(assetUrl({ default: '/b.woff2' })).toBe('/b.woff2');
    expect(assetUrl({ uri: '/c.woff2' })).toBe('/c.woff2');
  });
  it('rejects a shape it does not know (a Metro native asset id)', () => {
    expect(() => assetUrl(12)).toThrow(/unsupported font asset/);
  });
});

describe('registerFontFaces', () => {
  it('registers one FontFace per entry with weight, style and unicode range', () => {
    const created: { family: string; source: string; descriptors: Record<string, string> }[] = [];
    vi.stubGlobal(
      'FontFace',
      class {
        constructor(family: string, source: string, descriptors: Record<string, string>) {
          created.push({ family, source, descriptors });
        }
      }
    );
    const add = vi.fn();
    registerFontFaces(
      [
        {
          family: 'Fraunces',
          weight: '700',
          style: 'italic',
          subset: 'latin',
          file: { uri: '/f.woff2' },
        },
        { family: 'Anton', weight: '400', style: 'normal', subset: 'vietnamese', file: '/a.woff2' },
      ],
      { add } as unknown as FontFaceSet
    );
    vi.unstubAllGlobals();
    expect(add).toHaveBeenCalledTimes(2);
    expect(created[0]).toEqual({
      family: 'Fraunces',
      source: 'url("/f.woff2")',
      descriptors: {
        weight: '700',
        style: 'italic',
        display: 'swap',
        unicodeRange: BRAND_FONT_UNICODE_RANGES['Fraunces']!.latin,
      },
    });
    expect(created[1]!.descriptors['unicodeRange']).toBe(
      BRAND_FONT_UNICODE_RANGES['Anton']!.vietnamese
    );
  });
  it('does nothing without a document', () => {
    expect(() => registerFontFaces(BRAND_FONT_FACES)).not.toThrow();
  });
});
