/**
 * Prints a working password reset link token for an account, without sending an email — for
 * trying the reset screens locally and for the phone app's PR screenshots
 * (scripts/pr-screenshots-app.mjs opens nislope://reset-password/<token>).
 *
 *   pnpm --silent --filter @nislope/api reset:link maya@nislope.app
 *
 * Needs DATABASE_URL and JWT_SECRET (the same ones the API uses, or the link won't check out).
 * The token works like an emailed one: 30 minutes, once. The Demo account has none.
 */
import '../src/env.js';
import { isDemoAccount } from '../src/auth/demo.js';
import { signResetLink } from '../src/auth/passwordReset.js';
import { loadEnv } from '../src/config.js';
import { createDb } from '../src/db.js';

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Usage: reset:link <email>');
  process.exit(2);
}
if (isDemoAccount(email)) {
  console.error("The Demo account's password is never reset.");
  process.exit(1);
}
const env = loadEnv();
const db = createDb(env.DATABASE_URL);
try {
  const account = await db.user.findUnique({ where: { email } });
  if (!account) {
    console.error(`No account found for ${email}.`);
    process.exitCode = 1;
  } else {
    console.log(signResetLink(account, env.JWT_SECRET));
  }
} finally {
  await db.$disconnect();
}
