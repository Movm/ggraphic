// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CanvasEditorProvider, type CanvasEditorServices } from '../../../CanvasEditorProvider.js';
import { UserUploadsProvider } from '../../../sidebar/UserUploadsProvider.js';
import { axe } from '../../../test-utils';

import { BackgroundImagePicker } from './FloatingBackgroundControls.js';

import type { StockImage } from '../../../common/imageSourceTypes.js';
import type { UseCanvasUnsplashSearch } from '../../../hostServices.js';

vi.mock('../../../utils/mediaPlacement.js', () => ({
  fetchShareImageFile: vi.fn(
    async (_url: string, name: string) => new File(['x'], name, { type: 'image/jpeg' })
  ),
}));

const photo: StockImage = {
  filename: 'windrad-unsplash.jpg',
  url: 'https://images.unsplash.com/photo-1?ixid=x',
  alt_text: 'Windrad',
  attribution: {
    photographer: 'Annie Spratt',
    profileUrl: 'https://unsplash.com/@annie',
    photoUrl: 'https://unsplash.com/photos/1',
    downloadLocation: 'https://api.unsplash.com/photos/1/download',
  },
};

/** A host search hook that answers every query with one photo. */
const useFakeUnsplashSearch: UseCanvasUnsplashSearch = () => {
  const [lastQuery, setLastQuery] = useState('');
  return {
    searchResults: lastQuery ? [photo] : [],
    totalResults: lastQuery ? 1 : 0,
    isLoadingSearch: false,
    searchError: null,
    limit: null,
    remaining: null,
    lastQuery,
    searchUnsplash: (query) => {
      setLastQuery(query.trim());
      return Promise.resolve();
    },
    loadMoreResults: () => Promise.resolve(),
  };
};

function renderPicker(services: CanvasEditorServices) {
  const onImageChange = vi.fn();
  const view = render(
    <CanvasEditorProvider services={services}>
      <UserUploadsProvider>
        <BackgroundImagePicker
          label="Ersetzen"
          currentImageSrc="/bild.jpg"
          onImageChange={onImageChange}
        />
      </UserUploadsProvider>
    </CanvasEditorProvider>
  );
  return { ...view, onImageChange };
}

const openPicker = () =>
  userEvent.click(screen.getByRole('button', { name: 'Ersetzen (Hintergrundbild)' }));

describe('BackgroundImagePicker', () => {
  const trackUnsplashDownloadLive = vi.fn(async () => {});
  const unsplash = (): CanvasEditorServices => ({
    searchUnsplashImages: vi.fn(),
    useUnsplashSearch: useFakeUnsplashSearch,
    trackUnsplashDownloadLive,
  });

  beforeEach(() => trackUnsplashDownloadLive.mockClear());

  it('zeigt ohne Unsplash-Suche keine Reiter', async () => {
    renderPicker({});
    await openPicker();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Eigene Bilder durchsuchen' })).toBeTruthy();
  });

  it('setzt ein Unsplash-Foto mit Nachweis und meldet den Download', async () => {
    const { onImageChange, baseElement } = renderPicker(unsplash());
    await openPicker();
    await userEvent.click(screen.getByRole('tab', { name: 'Unsplash' }));
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Fotos auf Unsplash suchen' }),
      'Windrad'
    );
    const pick = await screen.findByRole(
      'button',
      { name: 'Foto einfügen: Windrad' },
      { timeout: 2000 }
    );
    expect(await axe(baseElement)).toHaveNoViolations();

    await userEvent.click(pick);

    await waitFor(() => expect(onImageChange).toHaveBeenCalledOnce());
    const [file, url, attribution] = onImageChange.mock.calls[0];
    expect(file).toBeInstanceOf(File);
    // Hotlinked, not re-hosted: the Unsplash URL itself.
    expect(url).toBe(photo.url);
    expect(attribution).toEqual(photo.attribution);
    expect(trackUnsplashDownloadLive).toHaveBeenCalledWith(photo.attribution?.downloadLocation);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
