import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { ANDROID_APPS, assetLinks } from '../src/assetLinks.js';
import { loadEnv } from '../src/config.js';
import { createDb } from '../src/db.js';

// These tests never touch the database: Prisma connects lazily.
const RAW_ENV = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/unused',
  JWT_SECRET: 'test-secret-test-secret-test-secret-123',
  WEB_ORIGIN: 'http://localhost:5173',
};
const env = loadEnv(RAW_ENV);

let server: App;

beforeAll(async () => {
  server = await createApp(env, createDb(env.DATABASE_URL));
});
afterAll(() => server.stop());

describe('api', () => {
  it('responds on /health', async () => {
    const res = await request(server.app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', commit: null });
  });

  it('reports the deployed commit on /health when Render provides it', async () => {
    const deployed = loadEnv({ ...RAW_ENV, RENDER_GIT_COMMIT: 'abc123' });
    const app = await createApp(deployed, createDb(deployed.DATABASE_URL));
    try {
      const res = await request(app.app).get('/health');
      expect(res.body).toEqual({ status: 'ok', commit: 'abc123' });
    } finally {
      await app.stop();
    }
  });

  it('serves the Android App Links statement as JSON', async () => {
    const res = await request(server.app).get('/.well-known/assetlinks.json');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.body).toEqual(assetLinks());
  });

  it('lists the Play and dev apps with well-formed SHA-256 fingerprints', () => {
    // 32 bytes as upper-case hex pairs with colons: what Android compares against the certificate.
    const sha256 = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
    expect(assetLinks().map((s) => s.target.package_name)).toEqual([
      'app.nislope',
      'app.nislope.dev',
    ]);
    for (const app of ANDROID_APPS) for (const f of app.fingerprints) expect(f).toMatch(sha256);
  });

  it('lists only apps with fingerprints, for every URL', () => {
    expect(
      assetLinks([
        { packageName: 'app.a', fingerprints: ['AA:BB'] },
        { packageName: 'app.b', fingerprints: [] },
      ]),
    ).toEqual([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'app.a',
          sha256_cert_fingerprints: ['AA:BB'],
        },
      },
    ]);
  });

  it('returns null for `me` when signed out', async () => {
    const res = await request(server.app).post('/graphql').send({ query: '{ me { id } }' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ me: null });
  });

  it('rejects trips query when signed out', async () => {
    const res = await request(server.app).post('/graphql').send({ query: '{ trips { id } }' });
    expect(res.body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
  });

  it('announces no app versions unless they are set', async () => {
    const res = await request(server.app)
      .post('/graphql')
      .send({ query: '{ appVersions { latest minimum whatsNew } }' });
    expect(res.body.data).toEqual({ appVersions: { latest: null, minimum: null, whatsNew: [] } });
  });
});

describe('app versions', () => {
  it('tells signed-out apps the latest and minimum versions from the environment', async () => {
    const withVersions = loadEnv({
      ...RAW_ENV,
      APP_LATEST_VERSION: '0.5.0',
      APP_MIN_VERSION: '0.3.0',
      // No notes here, whatever releases the repository has written.
      RELEASE_NOTES_DIR: mkdtempSync(join(tmpdir(), 'release-notes-')),
    });
    const app = await createApp(withVersions, createDb(withVersions.DATABASE_URL));
    try {
      const res = await request(app.app)
        .post('/graphql')
        .send({ query: '{ appVersions { latest minimum whatsNew } }' });
      expect(res.body.data).toEqual({
        appVersions: { latest: '0.5.0', minimum: '0.3.0', whatsNew: [] },
      });
    } finally {
      await app.stop();
    }
  });

  it("reads what's new from the latest version's store release notes", async () => {
    const dir = mkdtempSync(join(tmpdir(), 'release-notes-'));
    writeFileSync(
      join(dir, '0.5.0.txt'),
      '<en-US>\n• Place details in the app.\n\n• Faster start.\n</en-US>\n',
    );
    const env = loadEnv({ ...RAW_ENV, APP_LATEST_VERSION: '0.5.0', RELEASE_NOTES_DIR: dir });
    const app = await createApp(env, createDb(env.DATABASE_URL));
    try {
      const res = await request(app.app)
        .post('/graphql')
        .send({ query: '{ appVersions { whatsNew } }' });
      expect(res.body.data.appVersions.whatsNew).toEqual([
        'Place details in the app.',
        'Faster start.',
      ]);
    } finally {
      await app.stop();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("answers in the app's language, or in English when a release has no Hebrew notes", async () => {
    const dir = mkdtempSync(join(tmpdir(), 'release-notes-'));
    writeFileSync(
      join(dir, '0.6.0.txt'),
      '<en-US>\n• Spending stats.\n</en-US>\n<iw-IL>\n• סיכום הוצאות.\n</iw-IL>\n',
    );
    writeFileSync(join(dir, '0.5.0.txt'), '<en-US>\n• Faster start.\n</en-US>\n');
    const whatsNew = async (version: string, language: string) => {
      const env = loadEnv({ ...RAW_ENV, APP_LATEST_VERSION: version, RELEASE_NOTES_DIR: dir });
      const app = await createApp(env, createDb(env.DATABASE_URL));
      try {
        const res = await request(app.app)
          .post('/graphql')
          .set('Accept-Language', language)
          .send({ query: '{ appVersions { whatsNew } }' });
        return res.body.data.appVersions.whatsNew;
      } finally {
        await app.stop();
      }
    };
    try {
      expect(await whatsNew('0.6.0', 'en')).toEqual(['Spending stats.']);
      expect(await whatsNew('0.6.0', 'he')).toEqual(['סיכום הוצאות.']);
      expect(await whatsNew('0.5.0', 'he')).toEqual(['Faster start.']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('gives an app that only heard from Google Play the notes of the release after its own', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'release-notes-'));
    for (const version of ['0.9.0', '0.10.0', '0.11.0'])
      writeFileSync(
        join(dir, `${version}.txt`),
        `<en-US>\n• New in ${version}.\n</en-US>\n<iw-IL>\n• חדש ב-${version}.\n</iw-IL>\n`,
      );
    const env = loadEnv({ ...RAW_ENV, RELEASE_NOTES_DIR: dir });
    const app = await createApp(env, createDb(env.DATABASE_URL));
    const after = async (version: string, language = 'en') => {
      const res = await request(app.app)
        .post('/graphql')
        .set('Accept-Language', language)
        .send({
          query: 'query ($v: String!) { appVersions { latest whatsNewAfter(version: $v) } }',
          variables: { v: version },
        });
      return res.body.data.appVersions;
    };
    try {
      expect(await after('0.8.0')).toEqual({ latest: null, whatsNewAfter: ['New in 0.9.0.'] });
      expect((await after('0.9.0')).whatsNewAfter).toEqual(['New in 0.10.0.']);
      expect((await after('0.9.0', 'he')).whatsNewAfter).toEqual(['חדש ב-0.10.0.']);
      expect((await after('0.11.0')).whatsNewAfter).toEqual([]);
      expect((await after('../0.8.0')).whatsNewAfter).toEqual([]);
    } finally {
      await app.stop();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("finds the repository's release notes by default", async () => {
    const env = loadEnv({ ...RAW_ENV, APP_LATEST_VERSION: '0.4.0' });
    const app = await createApp(env, createDb(env.DATABASE_URL));
    try {
      const res = await request(app.app)
        .post('/graphql')
        .send({ query: '{ appVersions { whatsNew } }' });
      expect(res.body.data.appVersions.whatsNew).toContain('Filter and search expenses.');
    } finally {
      await app.stop();
    }
  });

  it('refuses a version that is not major.minor.patch', () => {
    expect(() => loadEnv({ ...RAW_ENV, APP_MIN_VERSION: 'v0.5' })).toThrow(
      'Invalid environment configuration',
    );
  });
});
