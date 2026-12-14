/** A version like 0.5.0 as numbers, or null when it isn't one. */
function parse(version: string): number[] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  return m ? m.slice(1).map(Number) : null;
}

/** Negative when a is older than b, positive when newer, 0 when the same or either isn't a version. */
export function compareVersions(a: string, b: string): number {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export type UpdateState =
  /** Below the server's minimum: the app asks for the update before going on. */
  | 'required'
  /** Below the latest release: a banner offers it. */
  | 'available'
  | 'current';

/**
 * What this app should say about updating, from its own version and the server's `appVersions`.
 * Anything unknown (no answer yet, no versions announced, a version that doesn't parse) is
 * 'current': the app never blocks or nags on a guess.
 */
export function updateState(
  current: string,
  versions: { latest?: string | null; minimum?: string | null } | null | undefined,
): UpdateState {
  if (versions?.minimum && compareVersions(current, versions.minimum) < 0) return 'required';
  if (versions?.latest && compareVersions(current, versions.latest) < 0) return 'available';
  return 'current';
}
