import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
  /** Built web app to serve from this server (single-origin deploys), e.g. ../web/dist. */
  WEB_DIST: z.string().optional(),
  /** Base URL of this API as seen from outside (calendar feed links). */
  PUBLIC_API_URL: z.string().url().default('http://localhost:4000'),

  // S3-compatible storage (MinIO in docker-compose for development)
  S3_ENDPOINT: z.string().url().optional(),
  /** Endpoint browsers use for signed download URLs, if different (e.g. MinIO behind a proxy). */
  S3_PUBLIC_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('documents'),
  S3_ACCESS_KEY_ID: z.string().default('nislope'),
  S3_SECRET_ACCESS_KEY: z.string().default('nislope-secret'),
  /** Use an in-memory store instead of S3 (tests only). */
  STORAGE_DRIVER: z.enum(['s3', 'memory']).default('s3'),

  // Optional AI reading of booking emails, PDFs and ticket photos (Claude). Off when unset.
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  ANTHROPIC_MODEL: z.string().default('claude-haiku-5-5'),
  /** Second, stronger model for imports whose result fails verification. "none" turns it off. */
  ANTHROPIC_ESCALATION_MODEL: z.string().default('claude-sonnet-5-5'),

  // Trip assistant (RAG chat on trip screens). Needs ANTHROPIC_API_KEY; VOYAGE_API_KEY adds
  // semantic search (pgvector) on top of keyword search.
  ASSISTANT_MODEL: z.string().optional(),
  VOYAGE_API_KEY: z.string().min(1).optional(),
  VOYAGE_MODEL: z.string().default('voyage-4-lite'),
  /** Questions per user per day (UTC). */
  ASSISTANT_DAILY_QUESTIONS: z.coerce.number().int().min(0).default(20),
  /** Questions for the whole site per day (UTC): a hard ceiling on spend for public demos. */
  ASSISTANT_SITE_DAILY_QUESTIONS: z.coerce.number().int().min(0).default(300),

  // Real places and the trip map (Google Maps Platform). Off when unset.
  /** Server key: Places API (New) only. Never sent to browsers. */
  GOOGLE_PLACES_API_KEY: z.string().min(1).optional(),
  /** "demo": a few fixed Lisbon places instead of Google (CI screenshots, no key). Not in production. */
  PLACES_DRIVER: z.enum(['google', 'demo']).default('google'),
  /** Browser key: Maps JavaScript API only, restricted to the site's domains. */
  GOOGLE_MAPS_BROWSER_KEY: z.string().min(1).optional(),
  /** Map ID for advanced markers; DEMO_MAP_ID works for development. */
  GOOGLE_MAPS_MAP_ID: z.string().default('DEMO_MAP_ID'),

  // Sign in with Google (OAuth client of type "Web application"). Off when the client id is unset.
  /** Public: the web button and the phone app (as its server client id) use it too. */
  GOOGLE_OAUTH_CLIENT_ID: z.string().min(1).optional(),
  /** Server only: exchanges the web button's one-time code for Google's ID token. */
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().min(1).optional(),

  APP_LATEST_VERSION: z
    .string()
    .regex(/^\d+\.\d+\.\d+$/, 'Use a version like 0.5.0')
    .optional(),
  APP_MIN_VERSION: z
    .string()
    .regex(/^\d+\.\d+\.\d+$/, 'Use a version like 0.5.0')
    .optional(),

  RELEASE_NOTES_DIR: z
    .string()
    .min(1)
    .default(fileURLToPath(new URL('../../mobile/store/release-notes', import.meta.url))),

  RENDER_GIT_COMMIT: z.string().min(1).optional(),

  // Email reminders (Mailpit in docker-compose for development). Disabled when unset.
  SMTP_URL: z.string().url().optional(),
  MAIL_FROM: z.string().default('Nislope <reminders@nislope.local>'),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): Env {
  // An empty variable means "not set": CI runners and hosts often export KEY="" (for example
  // claude-code-action sets ANTHROPIC_API_KEY=""), which would otherwise fail validation.
  const source: NodeJS.ProcessEnv = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== undefined && value.trim() !== ''),
  );
  // On Render the public URL is provided automatically; use it unless set explicitly.
  // Neon Object Storage provides AWS-standard variables (`neon deploy` / `neon env pull`);
  // explicit S3_* settings (e.g. MinIO in docker-compose) take precedence.
  const parsed = EnvSchema.safeParse({
    ...source,
    WEB_ORIGIN: source.WEB_ORIGIN ?? source.RENDER_EXTERNAL_URL,
    PUBLIC_API_URL: source.PUBLIC_API_URL ?? source.RENDER_EXTERNAL_URL,
    S3_ENDPOINT: source.S3_ENDPOINT ?? source.AWS_ENDPOINT_URL_S3,
    S3_REGION: source.S3_REGION ?? source.AWS_REGION,
    S3_ACCESS_KEY_ID: source.S3_ACCESS_KEY_ID ?? source.AWS_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: source.S3_SECRET_ACCESS_KEY ?? source.AWS_SECRET_ACCESS_KEY,
  });
  if (
    parsed.success &&
    parsed.data.NODE_ENV === 'production' &&
    parsed.data.PLACES_DRIVER === 'demo'
  )
    throw new Error('PLACES_DRIVER=demo is for CI and development, not production');
  if (!parsed.success) {
    console.error('Invalid environment configuration:', z.treeifyError(parsed.error));
    throw new Error('Invalid environment configuration');
  }
  return parsed.data;
}
