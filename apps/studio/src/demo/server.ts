// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Studio server of the public demo: answers the calls of `api/client.ts` from memory, in the
 * visitor's tab. Nothing is sent anywhere, and a reload starts afresh. The brand and the templates
 * are fixed: the account is an editor, and every template but `DEMO_TEMPLATE_IDS` is hidden.
 */
import { SAMPLE_PHOTOS } from '@ggraphic/templates-open/photos';

import { type Project, type Session, type StudioConfig, type TrashItem } from '../api/client';
import { formatSize } from '../editor/document';
import { studioCatalog } from '../editor/templates/catalog';
import { withSamplePhotos } from '../editor/templates/samplePhotos';

import { demoBrand } from './brand';

/** One per occasion; the first three also fit the square and the landscape format. */
export const DEMO_TEMPLATE_IDS: readonly string[] = [
  'studio-headline',
  'studio-number',
  'studio-quote',
  'studio-event-photo-date',
  'studio-photo-text-marker',
  'studio-quote-portrait',
  'studio-call-three-steps',
  'studio-data-bar-ranking',
];

const ORG = 'demo';
const DAY = 24 * 60 * 60 * 1000;
const TRASH_DAYS = 30;

const CONFIG: StudioConfig = {
  features: { ai: false, removeBackground: false, iconify: false },
  limits: {
    uploadBytes: 20 * 1024 * 1024,
    thumbnailBytes: 1024 * 1024,
    documentBytes: 20 * 1024 * 1024,
  },
  uploadTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
};

const SESSION: Session = {
  setupRequired: false,
  registrationOpen: false,
  loginRequired: false,
  account: { id: 'demo', email: 'demo@example.org', displayName: 'Demo', isInstanceAdmin: false },
  csrfToken: null,
  organisations: [{ id: ORG, name: demoBrand.name, role: 'editor' }],
};

interface Stored extends Project {
  deletedAt: string | null;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });
const done = () => new Response(null, { status: 204 });
const failed = (status: number, error: string) => json({ error }, status);

const projectOf = ({ deletedAt: _, ...project }: Stored): Project => project;
const summaryOf = ({ deletedAt: _, document: __, ...summary }: Stored) => summary;
const trashItemOf = (project: Stored): TrashItem => {
  const purge = Date.parse(project.deletedAt!) + TRASH_DAYS * DAY;
  return {
    id: project.id,
    organisationId: project.organisationId,
    name: project.name,
    deletedAt: project.deletedAt!,
    purgeAt: new Date(purge).toISOString(),
    daysLeft: Math.max(0, Math.ceil((purge - Date.now()) / DAY)),
  };
};

/** A template opens with its photos: an empty photo slot would be a poor first impression. */
function withPhotos(document: Record<string, unknown>, seed: string): Record<string, unknown> {
  const pages = document['pages'] as { configId: string; state: Record<string, unknown> }[];
  const size = formatSize(String(document['formatId']));
  return {
    ...document,
    pages: pages.map((page) => ({
      ...page,
      state: withSamplePhotos(page.state, SAMPLE_PHOTOS, seed, size),
    })),
  };
}

/** A fresh server with no projects. Takes what the client would give `fetch`. */
export function createDemoServer(): (path: string, init: RequestInit) => Promise<Response> {
  const projects = new Map<string, Stored>();
  let nextId = 1;

  const project = async (
    method: string,
    id: string,
    action: string | undefined,
    init: RequestInit
  ): Promise<Response> => {
    const stored = projects.get(id);
    if (!stored) return failed(404, 'not_found');
    const save = (change: Partial<Stored>) => {
      const next = { ...stored, ...change };
      projects.set(id, next);
      return next;
    };
    switch (`${method} ${action ?? ''}`) {
      case 'POST restore':
        return json(summaryOf(save({ deletedAt: null })));
      case 'DELETE purge':
        projects.delete(id);
        return done();
    }
    if (stored.deletedAt) return failed(404, 'trashed');
    switch (`${method} ${action ?? ''}`) {
      case 'GET ':
        return json(projectOf(stored));
      case 'PATCH ': {
        const { version, ...change } = JSON.parse(init.body as string) as Partial<Project>;
        if (version !== stored.version)
          return json({ error: 'version_conflict', currentVersion: stored.version }, 409);
        const updatedAt = new Date().toISOString();
        return json(projectOf(save({ ...change, version: stored.version + 1, updatedAt })));
      }
      case 'DELETE ':
        save({ deletedAt: new Date().toISOString() });
        return done();
      case 'PUT thumbnail':
        if (stored.thumbnailUrl) URL.revokeObjectURL(stored.thumbnailUrl);
        return json(summaryOf(save({ thumbnailUrl: URL.createObjectURL(init.body as Blob) })));
    }
    return failed(404, 'not_found');
  };

  const createProject = (init: RequestInit): Response => {
    const { name, document } = JSON.parse(init.body as string) as Pick<
      Project,
      'name' | 'document'
    >;
    const now = new Date().toISOString();
    const created: Stored = {
      id: String(nextId++),
      organisationId: ORG,
      name,
      document: withPhotos(document, name),
      schemaVersion: 1,
      version: 1,
      createdAt: now,
      updatedAt: now,
      thumbnailUrl: null,
      deletedAt: null,
    };
    projects.set(created.id, created);
    return json(projectOf(created), 201);
  };

  return async (path, init) => {
    const method = (init.method ?? 'GET').toUpperCase();
    const all = [...projects.values()];
    switch (`${method} ${path}`) {
      case 'GET /api/config':
        return json(CONFIG);
      case 'GET /api/auth/session':
        return json(SESSION);
      case `GET /api/orgs/${ORG}/brand-pack`:
        return json({ settings: null, assets: [], pack: demoBrand, bundledFonts: [] });
      case `GET /api/orgs/${ORG}/hidden-templates`:
        return json({
          templateIds: studioCatalog()
            .entries.map(({ id }) => id)
            .filter((id) => !DEMO_TEMPLATE_IDS.includes(id)),
        });
      case `GET /api/orgs/${ORG}/projects`:
        return json({ projects: all.filter((p) => !p.deletedAt).map(summaryOf) });
      case `POST /api/orgs/${ORG}/projects`:
        return createProject(init);
      case `GET /api/orgs/${ORG}/trash`:
        return json({ projects: all.filter((p) => p.deletedAt).map(trashItemOf) });
      case `POST /api/orgs/${ORG}/uploads`: {
        // The image stays in this tab, under an address only this tab can read.
        const file = (init.body as FormData).get('file') as File;
        const url = URL.createObjectURL(file);
        return json({ url, contentType: file.type, size: file.size }, 201);
      }
    }
    const match = /^\/api\/projects\/([^/]+)(?:\/([a-z]+))?$/.exec(path);
    return match ? project(method, match[1]!, match[2], init) : failed(404, 'not_found');
  };
}
