function parse(version: string): number[] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  return m ? m.slice(1).map(Number) : null;
}

export function isOlder(version: string, than: string): boolean {
  const x = parse(version);
  const y = parse(than);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d < 0;
  }
  return false;
}

export type UpdateState = 'required' | 'available' | 'current';

export function updateState(
  current: string,
  versions: { latest?: string | null; minimum?: string | null } | null | undefined,
  playBuild: number | null = null,
): UpdateState {
  if (versions?.minimum && isOlder(current, versions.minimum)) return 'required';
  if (playBuild !== null) return 'available';
  if (versions?.latest && isOlder(current, versions.latest)) return 'available';
  return 'current';
}
