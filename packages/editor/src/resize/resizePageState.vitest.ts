// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import {
  resizePageState,
  resizeScale,
  scaleHostInstance,
  type ResizeScale,
} from './resizePageState.js';
import { ELEMENT_KINDS, registerElementKind } from '../utils/elementKinds.js';

const FROM = { width: 1000, height: 1000 };
// Wider target: the height decides, factor 0.5, content centred horizontally (250 px each side).
const TO = { width: 1000, height: 500 };

const base = { id: 'a', x: 100, y: 200, rotation: 15 };

describe('resizeScale', () => {
  it('uses the smaller ratio and centres the content', () => {
    expect(resizeScale(FROM, TO)).toMatchObject({ factor: 0.5, offsetX: 250, offsetY: 0 });
    expect(resizeScale({ width: 1000, height: 500 }, { width: 500, height: 1000 })).toMatchObject({
      factor: 0.5,
      offsetX: 0,
      offsetY: 375,
    });
  });

  it('refuses sizes that are not positive', () => {
    expect(() => resizeScale({ width: 0, height: 10 }, TO)).toThrow(RangeError);
    expect(() => resizeScale(FROM, { width: Number.NaN, height: 10 })).toThrow(RangeError);
  });
});

describe('resizePageState', () => {
  it('every core kind is covered by the table', () => {
    // A kind added to ELEMENT_KINDS without a rule fails to compile; this holds the list the test
    // below walks to the same set.
    expect(ELEMENT_KINDS.map((k) => k.kind).sort()).toEqual(
      [
        'additional-text',
        'asset',
        'chart',
        'circle-badge',
        'frame',
        'icon',
        'illustration',
        'pill-badge',
        'shape',
        'user-image',
      ].sort()
    );
  });

  it('returns a state without elements as it is', () => {
    const state = { headline: 'Hallo' };
    expect(resizePageState(state, FROM, TO)).toBe(state);
  });

  it('does not mutate its input', () => {
    const state = { shapeInstances: [{ ...base, type: 'rect', width: 100, height: 40 }] };
    const copy = structuredClone(state);
    resizePageState(state, FROM, TO);
    expect(state).toEqual(copy);
  });

  it('shape: box, stroke, shadow, dash and radius grow; notch and spacing keep their share', () => {
    const out = resizePageState(
      {
        shapeInstances: [
          {
            ...base,
            type: 'rounded-rect',
            width: 200,
            height: 100,
            fill: '#000',
            scaleX: 1,
            scaleY: 1,
            opacity: 1,
            strokeWidth: 4,
            shadowBlur: 10,
            shadowOffsetX: 6,
            dash: [8, 4],
            cornerRadius: [10, 20, 30, 40],
            notch: 0.1,
            patternSpacing: 0.04,
          },
        ],
      },
      FROM,
      TO
    );
    expect((out['shapeInstances'] as unknown[])[0]).toMatchObject({
      x: 300,
      y: 100,
      width: 100,
      height: 50,
      rotation: 15,
      scaleX: 1,
      strokeWidth: 2,
      shadowBlur: 5,
      shadowOffsetX: 3,
      dash: [4, 2],
      cornerRadius: [5, 10, 15, 20],
      // 0.1 of 1000 px = 100 px -> 50 px on a 1000 px canvas.
      notch: 0.05,
      patternSpacing: 0.02,
    });
  });

  it('frame: box, border, shadow, image offset and radius grow, image scale stays', () => {
    const out = resizePageState(
      {
        frameInstances: [
          {
            ...base,
            clipType: 'circle',
            width: 200,
            height: 200,
            scaleX: 1,
            scaleY: 1,
            opacity: 1,
            imageSrc: 'x',
            imageOffsetX: 20,
            imageOffsetY: -10,
            imageScale: 1.5,
            borderColor: '#fff',
            borderWidth: 8,
            cornerRadius: 12,
            borderDash: [6, 3],
            shadowBlur: 4,
          },
        ],
      },
      FROM,
      TO
    );
    expect((out['frameInstances'] as unknown[])[0]).toMatchObject({
      x: 300,
      y: 100,
      width: 100,
      height: 100,
      imageOffsetX: 10,
      imageOffsetY: -5,
      imageScale: 1.5,
      borderWidth: 4,
      cornerRadius: 6,
      borderDash: [3, 1.5],
      shadowBlur: 2,
    });
  });

  it('additional text: position, width and every font-size-like field grow', () => {
    const out = resizePageState(
      {
        additionalTexts: [
          {
            ...base,
            text: 'Hi',
            type: 'body',
            width: 400,
            fontSize: 60,
            maxFontSize: 80,
            letterSpacing: 2,
            strokeWidth: 2,
            shadowBlur: 8,
            fontFamily: 'X',
            fill: '#000',
            lineHeight: 1.2,
            marker: { fill: '#ff0', color: '#000', padX: 10, padY: 4 },
          },
        ],
      },
      FROM,
      TO
    );
    const text = (out['additionalTexts'] as Record<string, unknown>[])[0]!;
    expect(text).toMatchObject({
      x: 300,
      y: 100,
      width: 200,
      fontSize: 30,
      maxFontSize: 40,
      letterSpacing: 1,
      strokeWidth: 1,
      shadowBlur: 4,
      lineHeight: 1.2,
      marker: { padX: 5, padY: 2 },
    });
  });

  it.each([
    [
      'illustrationInstances',
      { illustrationId: 'cat', source: 'kawaii', color: '#f0f', mood: 'happy', opacity: 1 },
    ],
    ['assetInstances', { assetId: 'a1', opacity: 1 }],
    [
      'circleBadgeInstances',
      { radius: 80, backgroundColor: '#0f0', textColor: '#fff', textLines: [], opacity: 1 },
    ],
    [
      'pillBadgeInstances',
      { text: 'T', fontSize: 70, paddingX: 40, paddingY: 16, cornerRadius: 50 },
    ],
    ['chartInstances', { chartType: 'bar', width: 400, height: 300, data: [] }],
  ])('%s: position moves, the instance scale grows, nothing else is touched', (key, extra) => {
    const out = resizePageState({ [key]: [{ ...base, scale: 2, ...extra }] }, FROM, TO);
    const item = (out[key] as Record<string, unknown>[])[0]!;
    expect(item).toMatchObject({ ...extra, x: 300, y: 100, scale: 1, rotation: 15 });
  });

  it('icon: the icon state moves and scales, the id list stays', () => {
    const out = resizePageState(
      { selectedIcons: ['i1'], iconStates: { i1: { x: 100, y: 200, scale: 1, rotation: 0 } } },
      FROM,
      TO
    );
    expect(out['iconStates']).toEqual({ i1: { x: 300, y: 100, scale: 0.5, rotation: 0 } });
    expect(out['selectedIcons']).toEqual(['i1']);
  });

  it('user image: a picture on the page scales like any box', () => {
    const out = resizePageState(
      {
        userImageInstances: [
          {
            ...base,
            src: 's',
            fileName: 'f',
            width: 300,
            height: 200,
            scale: 1,
            opacity: 1,
            cornerRadius: 20,
            blur: 4,
          },
        ],
      },
      FROM,
      TO
    );
    expect((out['userImageInstances'] as unknown[])[0]).toMatchObject({
      x: 300,
      y: 100,
      width: 150,
      height: 100,
      cornerRadius: 10,
      blur: 2,
    });
  });

  it('user image: a full-bleed photo fills the new canvas, cropped to cover', () => {
    const out = resizePageState(
      {
        userImageInstances: [
          {
            id: 'bg',
            src: 's',
            fileName: 'f',
            x: 0,
            y: 0,
            width: 1000,
            height: 1000,
            rotation: 0,
            scale: 1,
            opacity: 1,
          },
        ],
      },
      FROM,
      TO
    );
    expect((out['userImageInstances'] as unknown[])[0]).toMatchObject({
      x: 0,
      y: 0,
      width: 1000,
      height: 500,
      fit: 'cover',
    });
  });

  it('template image background: the offset follows the slot, font overrides scale', () => {
    const out = resizePageState(
      {
        currentImageSrc: 'blob:x',
        imageOffset: { x: -100, y: -50 },
        imageScale: 1.4,
        customPrimaryFontSize: 80,
        customSecondaryFontSize: null,
      },
      FROM,
      TO
    );
    expect(out).toMatchObject({
      imageOffset: { x: -100, y: -25 },
      imageScale: 1.4,
      customPrimaryFontSize: 40,
      customSecondaryFontSize: null,
    });
  });

  it('a host kind scales by default and by its own rule when it has one', () => {
    expect(
      scaleHostInstance(
        { id: 'h', x: 100, y: 200, width: 40, fontSize: 20, tag: 'x' },
        resizeScale(FROM, TO)
      )
    ).toEqual({
      id: 'h',
      x: 300,
      y: 100,
      width: 20,
      fontSize: 10,
      tag: 'x',
    });
    registerElementKind({
      kind: 'test-stamp',
      stateKey: 'stampInstances',
      actions: { update: 'updateStamp', remove: 'removeStamp' },
      name: () => 'Stamp',
      scale: (data: { x: number; y: number; size: number }, c: ResizeScale) => ({
        ...data,
        x: c.offsetX + data.x * c.factor,
        y: c.offsetY + data.y * c.factor,
        size: data.size * c.factor * 2,
      }),
    } as never);
    const out = resizePageState(
      { stampInstances: [{ id: 's', x: 100, y: 200, size: 10 }] },
      FROM,
      TO
    );
    expect((out['stampInstances'] as unknown[])[0]).toEqual({ id: 's', x: 300, y: 100, size: 10 });
  });
});
