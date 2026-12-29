// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { rewriteUrls, stripCssComments } from './scopeCss.js';

function msFor(run: () => unknown): number {
  const start = performance.now();
  run();
  return performance.now() - start;
}

describe('rewriteUrls', () => {
  it.each([
    ['fill:url(#a)', 'fill:url(#i0-a)'],
    [`url( '#a' ) url("#b")`, `url('#i0-a') url("#i0-b")`],
    ['url("#a(1")', 'url("#i0-a(1")'],
    ['url(https://example.org/#a)', 'url(https://example.org/#a)'],
    [`url('#a")`, `url('#a")`],
  ])('%s', (value, expected) => {
    expect(rewriteUrls(value, 'i0-')).toBe(expected);
  });

  it('stays fast on many unclosed references', () => {
    expect(msFor(() => rewriteUrls('url(#'.repeat(10_000), 'i0-'))).toBeLessThan(500);
  });
});

describe('stripCssComments', () => {
  it.each([
    ['a/* x */b/**/c', 'abc'],
    ['/* a /* b */ c', ' c'],
    ['a{} /* never closed', 'a{} /* never closed'],
    ['/*/ a', '/*/ a'],
  ])('%s', (css, expected) => {
    expect(stripCssComments(css)).toBe(expected);
  });

  it('stays fast on many unclosed comments', () => {
    expect(msFor(() => stripCssComments('/*a'.repeat(66_000)))).toBeLessThan(500);
  });
});
