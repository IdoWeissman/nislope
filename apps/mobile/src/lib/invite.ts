/**
 * An invite link opened while signed out: the join screen keeps its token here while you sign in,
 * and the root layout takes it back to the join screen once you are signed in.
 */
let pending: string | null = null;

export function holdInvite(token: string) {
  pending = token;
}

/** The held invite's token, once: taking it clears it. */
export function takeInvite(): string | null {
  const token = pending;
  pending = null;
  return token;
}
