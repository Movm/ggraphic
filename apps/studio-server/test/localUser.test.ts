// SPDX-License-Identifier: AGPL-3.0-only
// LOGIN_REQUIRED=false. Needs a real Postgres.
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { endPasswordlessSessions } from '../src/auth/localUser.ts';
import { createDb } from '../src/db/client.ts';
import { runMigrations } from '../src/db/migrate.ts';
import {
  DEFAULT_ORG,
  PASSWORD,
  resetDb,
  setupAdmin,
  testConfig,
  TEST_SETUP_TOKEN,
} from './helpers.ts';

const hasDb = Boolean(process.env['DATABASE_URL']);

describe.skipIf(!hasDb)('Studio without a login (Postgres)', () => {
  const config = testConfig({ loginRequired: false });
  const { pool, db } = createDb(config.databaseUrl);
  const local = createApp({ config, db });
  const withLogin = () => createApp({ config: { ...config, loginRequired: true }, db });
  const accountCount = async () =>
    (await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM accounts')).rows[0]!.n;

  beforeAll(async () => {
    await runMigrations(pool);
  });
  beforeEach(async () => {
    await resetDb(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it('opens straight into the default organisation, always as the same person', async () => {
    const [first, second] = await Promise.all([
      request(local).get('/api/auth/session').expect(200),
      request(local).get('/api/auth/session').expect(200),
    ]);
    expect(first.body).toMatchObject({ setupRequired: false, loginRequired: false });
    expect(first.body.organisations).toMatchObject([{ id: DEFAULT_ORG, role: 'owner' }]);
    expect(second.body.account.id).toBe(first.body.account.id);
    expect(await accountCount()).toBe(1);
  });

  it('uses the account that already exists', async () => {
    const admin = await setupAdmin(withLogin());
    const res = await request(local).get('/api/auth/session').expect(200);
    expect(res.body.account.id).toBe(admin.accountId);
    expect(await accountCount()).toBe(1);
  });

  it.each([
    ['another host name', { Host: 'studio.example.org' }],
    ['a name that only starts like localhost', { Host: 'localhost.example.org' }],
    ['a LAN address', { Host: '192.168.1.20:8080' }],
    ['a proxied request', { Host: 'localhost:8080', 'X-Forwarded-For': '203.0.113.7' }],
  ])('refuses %s', async (_name, headers) => {
    const res = await request(local).get('/api/auth/session').set(headers).expect(403);
    expect(res.body.error).toBe('local_only');
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await accountCount()).toBe(0);
  });

  it('keeps /healthz open for the health check', async () => {
    await request(local).get('/healthz').set('Host', 'studio:8080').expect(200);
  });

  it('hands everything to the account created when a login is turned on later', async () => {
    const agent = request.agent(local);
    const before = await agent.get('/api/auth/session').expect(200);
    const project = await agent
      .post(`/api/orgs/${DEFAULT_ORG}/projects`)
      .set('x-csrf-token', before.body.csrfToken)
      .send({ name: 'Mine' });
    expect(project.status).toBeLessThan(300);

    const app = withLogin();
    await endPasswordlessSessions(db);
    const old = await request(app)
      .get('/api/auth/session')
      .set('Cookie', String(before.headers['set-cookie']).split(';')[0]!);
    expect(old.body).toMatchObject({ setupRequired: true, account: null });
    for (const password of ['', 'x']) {
      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: 'local@localhost', password });
      expect([400, 401]).toContain(login.status);
    }

    await request(app)
      .post('/api/auth/setup')
      .send({ email: 'me@example.org', displayName: 'Me', password: PASSWORD, setupToken: 'wrong' })
      .expect(403);
    const admin = await setupAdmin(app, 'me@example.org');
    expect(admin.accountId).toBe(before.body.account.id);
    expect(await accountCount()).toBe(1);
    const list = await admin.get(`/api/orgs/${DEFAULT_ORG}/projects`).expect(200);
    expect(list.body.projects).toHaveLength(1);
    await request(app)
      .post('/api/auth/setup')
      .send({
        email: 'b@example.org',
        displayName: 'B',
        password: PASSWORD,
        setupToken: TEST_SETUP_TOKEN,
      })
      .expect(409);
  });
});
