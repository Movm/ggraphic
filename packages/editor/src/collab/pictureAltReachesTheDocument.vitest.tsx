// SPDX-License-Identifier: AGPL-3.0-only
/**
 * #258: the alt text of a picture is page state like its source. A template picture keeps it
 * under the key its element names as `altKey` (here `currentImageAlt` of `fixture-poster`, whose
 * `createInitialState` does not read it back), an own image in `UserImageInstance.alt`. Two real
 * mounted canvases on two Y.Docs: the text reaches the other client and survives a reload, and a
 * replaced picture loses it on every view.
 */
import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  PAGE_ID,
  expectEveryView,
  linkedDocs,
  mountClient,
  pageState,
  replicaOf,
  v4Doc,
  type LiveClient,
} from './__tests__/elementStorageKit.js';
import { pagePersistedStateKeys, pagePersistedStateKeysOf } from './pageElementStateKeys.js';
import { loadCanvasConfig } from '../configs/configLoader.js';

const PHOTO = 'https://example.org/wald.jpg';
const OWN = { id: 'u1', src: 'https://example.org/feld.jpg', x: 0, y: 0, width: 100, height: 100 };

const alt = (state: Record<string, unknown>) => state.currentImageAlt ?? '';
const ownAlt = (state: Record<string, unknown>) =>
  (state.userImageInstances as { id: string; alt?: string }[] | undefined)?.find(
    (u) => u.id === OWN.id
  )?.alt ?? '';

async function twoClients() {
  const state = {
    currentImageSrc: PHOTO,
    hasBackgroundImage: true,
    userImageInstances: [OWN],
  };
  const { a, b, flush } = linkedDocs((clientID) =>
    v4Doc([{ id: PAGE_ID, configId: 'fixture-poster', state }], clientID)
  );
  const clientA = await mountClient(a);
  const clientB = await mountClient(b);
  await flush();
  return { a, flush, clientA, clientB, both: [clientA, clientB] as LiveClient[] };
}

const describePicture = (client: LiveClient, id: string, text: string) =>
  act(async () => {
    client.ref.current!.handleImageAltChange!(id, text);
  });

describe('picture alt text in the shared document (#258)', () => {
  it("the page's writers include the alt keys its pictures name (CanvasEditorShell)", async () => {
    const config = await loadCanvasConfig('fixture-poster');
    expect(pagePersistedStateKeys()).not.toContain('currentImageAlt');
    expect(pagePersistedStateKeysOf(config.elements as never)).toEqual([
      ...pagePersistedStateKeys(),
      'currentImageAlt',
    ]);
  });

  it("a template picture's altKey value reaches the other client and survives a reload", async () => {
    const { a, flush, clientA, both } = await twoClients();

    await describePicture(clientA, 'background-image', 'Ein Wald im Nebel');
    await flush();

    expectEveryView(both, alt, 'Ein Wald im Nebel');
    const reloaded = await mountClient(replicaOf(a));
    expect(alt(reloaded.live.state)).toBe('Ein Wald im Nebel');
  });

  it("an own image's alt reaches the other client and survives a reload", async () => {
    const { a, flush, clientA, both } = await twoClients();

    await describePicture(clientA, OWN.id, 'Ein Feld');
    await flush();

    expectEveryView(both, ownAlt, 'Ein Feld');
    const reloaded = await mountClient(replicaOf(a));
    expect(ownAlt(reloaded.live.state)).toBe('Ein Feld');
  });

  it('replacing the template picture clears its alt text on every view', async () => {
    const { a, flush, clientA, both } = await twoClients();
    await describePicture(clientA, 'background-image', 'Ein Wald im Nebel');
    await flush();

    await act(async () => {
      const setSrc = clientA.live.actions.setCurrentImageSrc as (
        file: File | null,
        url?: string
      ) => void;
      setSrc(new File(['x'], 'neu.jpg', { type: 'image/jpeg' }), 'https://example.org/neu.jpg');
    });
    await flush();

    expectEveryView(both, alt, '');
    expect(alt(pageState(a))).toBe('');
  });

  it('undo and redo of a photo swap keep each text on its own photo (#266)', async () => {
    const { a, flush, clientA, both } = await twoClients();
    await describePicture(clientA, 'background-image', 'Ein Wald im Nebel');
    await flush();

    // `setCurrentImageSrc` hands `saveToHistory` an entry it built itself from the state before
    // the swap: the new photo with the old text.
    await act(async () => {
      const setSrc = clientA.live.actions.setCurrentImageSrc as (
        file: File | null,
        url?: string
      ) => void;
      setSrc(new File(['x'], 'neu.jpg', { type: 'image/jpeg' }), 'https://example.org/neu.jpg');
    });
    await flush();
    expect(alt(clientA.live.state)).toBe('');

    await act(async () => {
      clientA.ref.current!.undo!();
    });
    await flush();
    expect(clientA.live.state.currentImageSrc).toBe(PHOTO);
    expectEveryView(both, alt, 'Ein Wald im Nebel');

    await act(async () => {
      clientA.ref.current!.redo!();
    });
    await flush();
    expect(clientA.live.state.currentImageSrc).toBe('https://example.org/neu.jpg');
    expectEveryView(both, alt, '');
    expect(alt(pageState(a))).toBe('');
  });

  it('replacing an own image clears its alt on every view', async () => {
    const { flush, clientA, both } = await twoClients();
    await describePicture(clientA, OWN.id, 'Ein Feld');
    await flush();

    await act(async () => {
      const update = clientA.live.actions.updateUserImage as (
        id: string,
        partial: { src: string }
      ) => void;
      update(OWN.id, { src: 'https://example.org/see.jpg' });
    });
    await flush();

    expectEveryView(both, ownAlt, '');
  });
});
