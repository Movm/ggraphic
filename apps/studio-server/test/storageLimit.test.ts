// SPDX-License-Identifier: AGPL-3.0-only
// The storage limit of an organisation. Needs a real Postgres (DATABASE_URL); skipped otherwise.
import { existsSync, readdirSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { createDb } from '../src/db/client.ts';
import { runMigrations } from '../src/db/migrate.ts';
import { assetDir } from '../src/routes/brand.ts';
import {
  type Client,
  otherOrganisation,
  PNG_1X1,
  resetDb,
  setupAdmin,
  testConfig,
  WOFF2,
} from './helpers.ts';

const hasDb = Boolean(process.env['DATABASE_URL']);
const FONT = { family: 'Example', weight: '400', style: 'normal', licence: 'OFL-1.1' };

describe.skipIf(!hasDb)('storage limit of an organisation (Postgres)', () => {
  // Room for exactly two of the test images.
  let config = testConfig();
  const { pool, db } = createDb(config.databaseUrl);
  let app = createApp({ config, db });
  let owner: Client;

  beforeAll(async () => {
    await runMigrations(pool);
  });
  beforeEach(async () => {
    await resetDb(pool);
    config = testConfig({ orgStorageMaxBytes: 2 * PNG_1X1.length });
    app = createApp({ config, db });
    owner = await setupAdmin(app);
  });
  afterAll(async () => {
    await pool.end();
  });

  const upload = (who: Client) =>
    who.post(`/api/orgs/${who.orgId}/uploads`).attach('file', PNG_1X1, 'x.png');
  const uploadLogo = () =>
    owner.post(`/api/orgs/${owner.orgId}/brand-pack/logo`).attach('file', PNG_1X1, 'x.png');
  const uploadFont = () => {
    let req = owner.post(`/api/orgs/${owner.orgId}/brand-pack/fonts`);
    for (const [name, value] of Object.entries(FONT)) req = req.field(name, value);
    return req.attach('file', WOFF2, 'x.woff2');
  };
  const filesIn = (dir: string) => (existsSync(dir) ? readdirSync(dir).length : 0);

  it('takes files up to the limit and answers 507 after it, leaving nothing behind', async () => {
    await upload(owner).expect(201);
    await upload(owner).expect(201);
    const res = await upload(owner).expect(507);
    expect(res.body.error).toBe('storage_full');
    expect(filesIn(config.uploadDir)).toBe(2);
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM uploads');
    expect(rows[0].n).toBe(2);
  });

  it('counts uploads, logos and fonts together, and a deleted logo no longer', async () => {
    await upload(owner).expect(201);
    const logo = await uploadLogo().expect(201);
    expect((await uploadFont().expect(507)).body.error).toBe('storage_full');
    expect((await uploadLogo().expect(507)).body.error).toBe('storage_full');
    await upload(owner).expect(507);
    expect(filesIn(assetDir(config))).toBe(1);

    await owner.delete(`/api/orgs/${owner.orgId}/brand-pack/assets/${logo.body.id}`).expect(204);
    await upload(owner).expect(201);
  });

  it('counts each organisation on its own', async () => {
    const other = await otherOrganisation(app, pool, 'other@example.org');
    await upload(owner).expect(201);
    await upload(owner).expect(201);
    await upload(owner).expect(507);
    await upload(other).expect(201);
  });

  it('holds when many uploads arrive at once', async () => {
    const answers = await Promise.all(Array.from({ length: 8 }, () => upload(owner)));
    expect(answers.map((res) => res.status).sort()).toEqual([
      201, 201, 507, 507, 507, 507, 507, 507,
    ]);
    expect(filesIn(config.uploadDir)).toBe(2);
  });

  it('has no limit unless one is set', async () => {
    await resetDb(pool);
    owner = await setupAdmin(createApp({ config: { ...config, orgStorageMaxBytes: null }, db }));
    for (let i = 0; i < 4; i++) await upload(owner).expect(201);
  });
});
