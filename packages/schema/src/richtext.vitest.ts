import { describe, expect, it } from 'vitest';

import { isSafeLinkHref, richTextDocSchema } from './richtext.js';

const withLink = (attrs: Record<string, unknown> | undefined) => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Wahlprogramm', marks: [{ type: 'link', attrs }] }],
    },
  ],
});

describe('link mark', () => {
  it('accepts web, mail and phone links and keeps their attrs', () => {
    for (const href of [
      'https://gruene.de/programm',
      'http://example.org',
      'mailto:anna@example.org',
      'tel:+49301234',
    ]) {
      const doc = richTextDocSchema.parse(withLink({ href, target: '_blank' }));
      expect(doc.content?.[0]?.content?.[0]?.marks?.[0]).toEqual({
        type: 'link',
        attrs: { href, target: '_blank' },
      });
    }
  });

  it('rejects scripts, data, relative and missing targets', () => {
    for (const attrs of [
      { href: 'javascript:alert(1)' },
      { href: ' JavaScript:alert(1)' },
      { href: 'data:text/html,hi' },
      { href: '/intern' },
      { href: '' },
      { href: 42 },
      {},
      undefined,
    ]) {
      expect(richTextDocSchema.safeParse(withLink(attrs)).success).toBe(false);
    }
  });

  it('rejects an overlong target', () => {
    const href = `https://example.org/${'a'.repeat(2100)}`;
    expect(richTextDocSchema.safeParse(withLink({ href })).success).toBe(false);
  });
});

describe('isSafeLinkHref', () => {
  it('says which targets a renderer may write into href', () => {
    expect(isSafeLinkHref('https://gruene.at')).toBe(true);
    expect(isSafeLinkHref('mailto:a@b.at')).toBe(true);
    expect(isSafeLinkHref('javascript:void(0)')).toBe(false);
    expect(isSafeLinkHref('https://')).toBe(false);
    expect(isSafeLinkHref(undefined)).toBe(false);
  });
});

describe('other marks', () => {
  it('still takes the plain marks without attrs', () => {
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'bold' }] }] }],
    };
    expect(richTextDocSchema.parse(doc)).toEqual(doc);
  });
});
