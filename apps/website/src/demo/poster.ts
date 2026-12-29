// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The poster the demo opens with, the one of the screenshot on the start page. A stored document
 * like a host would keep it: positions and sizes in px of a 1080 × 1350 page.
 */
import { BLANK_PAGE_ID, type GgraphicDocument } from '@ggraphic/editor/embed';

import photo from './seedlings.jpg';

/** The website's font, as static cuts: the PDF export draws a variable font in its default weight. */
export const FONT = 'Schibsted Grotesk';

const text = { x: 97, align: 'left', fontFamily: FONT, letterSpacing: -0.03 };

const TEXTS = {
  en: { headline: 'This\nSaturday\n++we plant.++', subline: '10 am, community garden' },
  de: { headline: 'Samstag\nwird\n++gepflanzt.++', subline: '10 Uhr, Gemeinschaftsgarten' },
};

export const posterIn = (locale: keyof typeof TEXTS): GgraphicDocument => ({
  formatId: 'post-portrait',
  pages: [
    {
      configId: BLANK_PAGE_ID,
      state: {
        backgroundColor: '#0d1f12',
        userImageInstances: [
          {
            id: 'photo',
            src: photo,
            fileName: 'seedlings.jpg',
            x: 0,
            y: 0,
            width: 1080,
            height: 1350,
            rotation: 0,
            scale: 1,
            opacity: 1,
          },
        ],
        shapeInstances: [
          {
            id: 'shade',
            type: 'rect',
            x: 540,
            y: 980,
            width: 1080,
            height: 740,
            fill: '#0d1f12',
            rotation: 0,
            scaleX: 1,
            scaleY: 1,
            opacity: 1,
            shade: 'bottom',
          },
        ],
        additionalTexts: [
          {
            ...text,
            id: 'headline',
            type: 'header',
            text: TEXTS[locale].headline,
            y: 735,
            width: 886,
            fontSize: 140,
            fontWeight: 800,
            lineHeight: 0.98,
            fill: '#ffffff',
            markerFill: '#ff3d96',
            markerColor: '#0a0a0a',
          },
          {
            ...text,
            id: 'subline',
            type: 'body',
            text: TEXTS[locale].subline,
            y: 1172,
            width: 886,
            fontSize: 48,
            fontWeight: 400,
            letterSpacing: 0,
            lineHeight: 1.12,
            fill: '#ffffff',
          },
        ],
        layerOrder: ['photo', 'shade', 'headline', 'subline'],
      },
    },
  ],
});
