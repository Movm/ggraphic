// SPDX-License-Identifier: AGPL-3.0-only
// Through the real client, so every answer is checked against the schemas the Studio parses with.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { api, setTransport } from '../api/client';
import { newDocument } from '../editor/document';
import { studioCatalog } from '../editor/templates/catalog';

import { demoBrand } from './brand';
import { createDemoServer, DEMO_TEMPLATE_IDS } from './server';

const create = (templateId = 'studio-photo-text-marker') =>
  api.createProject('demo', {
    name: 'Poster',
    document: newDocument('post-portrait', templateId) as unknown as Record<string, unknown>,
  });

beforeEach(() => {
  let n = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:demo/${++n}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  setTransport(createDemoServer());
});

describe('the demo server', () => {
  it('logs visitors in as an editor, who cannot change the brand or the templates', async () => {
    const session = await api.getSession();
    expect(session.loginRequired).toBe(false);
    expect(session.organisations.map((o) => o.role)).toEqual(['editor']);
    expect((await api.getBrandPack('demo')).pack).toMatchObject({
      name: demoBrand.name,
      colors: demoBrand.colors,
      fonts: demoBrand.fonts,
    });
    await expect(api.setTemplateHidden('demo', 'studio-quote', true)).rejects.toThrow();
    await expect(api.deleteBrandAsset('demo', 'x')).rejects.toThrow();
  });

  it('offers its own templates and hides every other one', async () => {
    const all = studioCatalog().entries.map((e) => e.id);
    const hidden = await api.listHiddenTemplates('demo');
    expect(all.filter((id) => !hidden.includes(id)).sort()).toEqual([...DEMO_TEMPLATE_IDS].sort());
  });

  it('opens a photo template with a photo in it', async () => {
    const { document } = await create();
    const [page] = document['pages'] as { state: { userImageInstances: { src: string }[] } }[];
    expect(page!.state.userImageInstances.length).toBeGreaterThan(0);
    expect(page!.state.userImageInstances.every((image) => image.src !== '')).toBe(true);
  });

  it('saves, refuses an old version, trashes and restores', async () => {
    const { id, version } = await create();
    const saved = await api.updateProject(id, { version, name: 'Renamed' });
    expect(saved).toMatchObject({ name: 'Renamed', version: version + 1 });
    await expect(api.updateProject(id, { version, name: 'Late' })).rejects.toMatchObject({
      isVersionConflict: true,
    });
    await api.putThumbnail(id, new Blob());
    expect((await api.listProjects('demo'))[0]!.thumbnailUrl).toMatch(/^blob:/);

    await api.deleteProject(id);
    expect(await api.listProjects('demo')).toEqual([]);
    await expect(api.getProject(id)).rejects.toMatchObject({ code: 'trashed' });
    expect(await api.listTrash('demo')).toMatchObject([{ id, daysLeft: 30 }]);
    await api.restoreProject(id);
    expect((await api.getProject(id)).name).toBe('Renamed');
    await api.purgeProject(id);
    await expect(api.getProject(id)).rejects.toMatchObject({ status: 404 });
  });

  it('keeps an upload in the tab', async () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    expect((await api.upload('demo', file, 'a.png')).url).toMatch(/^blob:/);
  });
});
