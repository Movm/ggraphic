// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { startsWithSvgRoot } from './svgRoot.js';

describe('startsWithSvgRoot', () => {
  it.each([
    '<svg/>',
    '<svg>',
    '  \n<SVG width="1">',
    '\uFEFF<?xml version="1.0"?>\n<!-- logo -->\n<!DOCTYPE svg>\n<svg width="1">',
    '<!-- a --><!-- b -->\n<svg >',
    '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/x.dtd"><!-- c --><svg>',
    '<!DOCTYPE svg [<!ENTITY ns "http://www.w3.org/2000/svg">]><svg xmlns="&ns;">',
    '<!DOCTYPE svg [<!ENTITY a "x[0]">] ><svg>',
    '<!-- <html> --><svg>',
  ])('accepts %j', (text) => {
    expect(startsWithSvgRoot(text)).toBe(true);
  });

  it.each([
    '',
    'svg',
    '<svg',
    '<svgfoo>',
    '<html><svg></svg></html>',
    '<!doctype html><html>',
    '<!-- a --> x --><svg>',
    '<!-- never closed <svg>',
    '<?xml version="1.0" <svg>',
    '<!DOCTYPE svg [ <svg>',
    '<!DOCTYPE a><!DOCTYPE b><svg>',
  ])('rejects %j', (text) => {
    expect(startsWithSvgRoot(text)).toBe(false);
  });

  it.each([
    ['comments', '<!---->'],
    ['unclosed comments', '<!--'],
    ['xml declarations', '<?xml'],
    ['doctypes', '<!DOCTYPE ['],
    ['closing brackets', '<!DOCTYPE [' + '] '.repeat(100_000)],
    ['spaces', ' '],
  ])('stays fast on many %s', (_name, part) => {
    const text = part.repeat(Math.ceil(200_000 / part.length));
    const start = Date.now();
    expect(startsWithSvgRoot(text)).toBe(false);
    expect(Date.now() - start).toBeLessThan(500);
  });
});
