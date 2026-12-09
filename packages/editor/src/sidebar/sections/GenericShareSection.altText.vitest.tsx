// SPDX-License-Identifier: AGPL-3.0-only
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { CanvasEditorProvider } from '../../CanvasEditorProvider.js';
import { browserFileDelivery } from '../../hostServices.js';
import { AutoSaveStoreProvider } from '../../stores/AutoSaveStoreProvider.js';
import { axe } from '../../test-utils.js';
import { GenericShareSection } from './GenericShareSection.js';

const pages = [
  { key: 'p1', imageText: 'Erste Seite', current: true },
  { key: 'p2', imageText: 'Zweite Seite' },
];

function renderSection(onShareAllPages = vi.fn().mockResolvedValue(undefined)) {
  const view = render(
    <CanvasEditorProvider
      services={{ fileDelivery: { ...browserFileDelivery, pickShareRoute: () => 'web-share' } }}
    >
      <AutoSaveStoreProvider>
        <GenericShareSection
          exportedImage={null}
          shareToken={null}
          onCaptureCanvas={() => {}}
          onDownload={() => {}}
          onNavigateToGallery={() => {}}
          canvasText="Beitrag"
          imageText="Erste Seite"
          canvasType="freeform"
          pageCount={2}
          onDownloadAllZip={async () => {}}
          onShareAllPages={onShareAllPages}
          getSharePages={() => pages}
        />
      </AutoSaveStoreProvider>
    </CanvasEditorProvider>
  );
  return { ...view, onShareAllPages };
}

const pageField = (n: number) =>
  screen.getByRole('textbox', { name: `Bildbeschreibung (Alt-Text), Seite ${n}` });

describe('GenericShareSection alt text per page', () => {
  it('has one field per page and no axe violations', async () => {
    const { container } = renderSection();
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    expect(pageField(2)).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('hands „share all pages“ a post text with each page’s own alt text', async () => {
    const { onShareAllPages } = renderSection();
    fireEvent.change(pageField(1), { target: { value: 'Foto vom Marktplatz' } });
    fireEvent.change(pageField(2), { target: { value: 'Diagramm zu Radwegen' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Bild teilen' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Alle Seiten/ }));
    await vi.waitFor(() => expect(onShareAllPages).toHaveBeenCalledTimes(1));
    expect(onShareAllPages).toHaveBeenCalledWith(
      'Beitrag\nBildbeschreibung Seite 1: Foto vom Marktplatz\nBildbeschreibung Seite 2: Diagramm zu Radwegen'
    );
  });
});
