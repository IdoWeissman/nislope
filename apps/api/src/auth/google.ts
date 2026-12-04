import { OAuth2Client } from 'google-auth-library';
import type { Env } from '../config.js';

/** What Google confirmed about the person signing in. */
export interface GoogleAccount {
  /** Google's stable account id (`sub`). Emails can change; this can't. */
  subject: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  /** When Google issued the ID token: how fresh this sign-in is. */
  issuedAt: Date;
}

/**
 * What a client sends after Google sign-in: the web button's one-time `code` (popup code flow),
 * or the phone app's `idToken` (native Google Sign-In, issued for our web client id).
 */
export interface GoogleCredential {
  code?: string | null;
  idToken?: string | null;
}

export interface GoogleSignIn {
  /** The client id the web button and the phone app use. Public. */
  clientId: string;
  /** Checks the credential with Google. Throws when Google doesn't vouch for it. */
  verify(credential: GoogleCredential): Promise<GoogleAccount>;
}

/** Google sign-in from the environment, or null when GOOGLE_OAUTH_CLIENT_ID isn't set. */
export function googleFromEnv(env: Env): GoogleSignIn | null {
  const clientId = env.GOOGLE_OAUTH_CLIENT_ID;
  if (!clientId) return null;
  if (!env.GOOGLE_OAUTH_CLIENT_SECRET) {
    console.warn(
      '[google] GOOGLE_OAUTH_CLIENT_ID is set without GOOGLE_OAUTH_CLIENT_SECRET: the web button will fail.',
    );
  }
  // 'postmessage' is the redirect URI of Google's popup code flow (Google Identity Services).
  const client = new OAuth2Client(clientId, env.GOOGLE_OAUTH_CLIENT_SECRET, 'postmessage');

  return {
    clientId,
    async verify({ code, idToken }) {
      let token = idToken ?? null;
      if (code) {
        if (!env.GOOGLE_OAUTH_CLIENT_SECRET)
          throw new Error('GOOGLE_OAUTH_CLIENT_SECRET is not set');
        token = (await client.getToken(code)).tokens.id_token ?? null;
      }
      if (!token) throw new Error('No ID token');
      // Checks Google's signature, expiry, issuer and that the token was issued for our client.
      const ticket = await client.verifyIdToken({ idToken: token, audience: clientId });
      const p = ticket.getPayload();
      if (!p?.sub || !p.email || !p.iat) throw new Error('Incomplete ID token');
      return {
        subject: p.sub,
        email: p.email,
        emailVerified: p.email_verified === true,
        name: p.name ?? null,
        issuedAt: new Date(p.iat * 1000),
      };
    },
  };
}
