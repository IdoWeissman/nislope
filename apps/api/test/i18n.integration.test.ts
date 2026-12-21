/**
 * The API answers in the language the web or app asks for (Accept-Language). Run with:
 *   pnpm db:seed && pnpm --filter @nislope/api test:integration
 */
import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, type App } from '../src/app.js';
import { loadEnv } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';
import { MemoryStorage } from '../src/storage.js';

const run = process.env.INTEGRATION === '1';

describe.runIf(run)('Answers in Hebrew', () => {
  let db: Db;
  let server: App;

  const signIn = (language?: string) => {
    const req = request(server.app).post('/graphql');
    if (language) req.set('Accept-Language', language);
    return req.send({
      query: 'mutation($i: SignInInput!) { signIn(input: $i) { user { id } } }',
      variables: { i: { email: 'demo@nislope.app', password: 'wrong-password' } },
    });
  };

  beforeAll(async () => {
    const env = loadEnv({ ...process.env, NODE_ENV: 'test', GOOGLE_PLACES_API_KEY: '' });
    db = createDb(env.DATABASE_URL);
    server = await createApp(env, db, new MemoryStorage(), { mailer: null });
  });
  afterAll(async () => {
    await server?.stop();
    await db?.$disconnect();
  });

  it('sends error messages in the language the client asks for', async () => {
    expect((await signIn('he')).body.errors[0].message).toBe('האימייל או הסיסמה לא נכונים.');
    expect((await signIn('en')).body.errors[0].message).toBe('Email or password is incorrect.');
    expect((await signIn()).body.errors[0].message).toBe('Email or password is incorrect.');
  });

  it('answers uploads in Hebrew too', async () => {
    const res = await request(server.app)
      .post('/api/trips/none/attachments')
      .set('Accept-Language', 'he');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('צריך להתחבר.');
  });
});
