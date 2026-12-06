// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';

import { useTrackUnsplashDownload } from '../../../hooks/useTrackUnsplashDownload.js';

import { UnsplashSearch } from './UnsplashSearch.js';

import type { StockImage } from '../../../common/imageSourceTypes.js';
import type { UserImagePlacement } from '../../../utils/userImageUtils.js';

export interface UnsplashToolProps {
  onPlaceImageUrl?: (url: string, fileName: string, options?: UserImagePlacement) => void;
}

/**
 * Unsplash search as a tool. A picked photo is placed by its hotlinked
 * Unsplash URL and keeps its credit — API Terms §6 forbid re-hosting the
 * unaltered photo, so it never goes through the uploads / Mediathek.
 */
export function UnsplashTool({ onPlaceImageUrl }: UnsplashToolProps) {
  const trackDownload = useTrackUnsplashDownload();
  const [placedId, setPlacedId] = useState<string | null>(null);

  const handlePick = (image: StockImage) => {
    if (!image.url || !onPlaceImageUrl) return;
    trackDownload(image.filename, image.attribution);
    onPlaceImageUrl(image.url, image.filename, { attribution: image.attribution });
    setPlacedId(image.filename);
  };

  return <UnsplashSearch onPick={handlePick} pickedId={placedId} />;
}
