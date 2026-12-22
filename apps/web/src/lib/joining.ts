/** Who's joining a plan (rules §2 · 03), shared by the website and the phone app. */
interface Person {
  id: string;
  name: string;
}

export interface Joining<P extends Person = Person> {
  joining: P[];
  notJoining: P[];
  /** The viewer's own answer: null when they haven't said. */
  viewerJoining: boolean | null;
}

/**
 * Whether a plan asks who's joining: not on a trip of one, and not where the group sleeps (a plan
 * that stands for a stay, like its check-in).
 */
export function asksWho(plan: { booking?: { type: string } | null }, members: number): boolean {
  return members > 1 && plan.booking?.type !== 'STAY';
}

/** A plan's answers once `me` says in, out or nothing: shown at once, before the server confirms. */
export function withAnswer<P extends Person>(
  plan: Joining<P>,
  me: P,
  answer: boolean | null,
): Joining<P> {
  const others = (list: P[]) => list.filter((p) => p.id !== me.id);
  return {
    joining: answer === true ? [...others(plan.joining), me] : others(plan.joining),
    notJoining: answer === false ? [...others(plan.notJoining), me] : others(plan.notJoining),
    viewerJoining: answer,
  };
}

/** Members who haven't said either way, in the order they joined the trip. */
export function notAnswered<P extends Person>(plan: Joining, members: { user: P }[]): P[] {
  const said = new Set([...plan.joining, ...plan.notJoining].map((p) => p.id));
  return members.map((m) => m.user).filter((u) => !said.has(u.id));
}

/** "You, Maya, Noa": the viewer first. */
export function nameList(people: Person[], viewerId: string, you: string): string {
  const others = people.filter((p) => p.id !== viewerId).map((p) => p.name);
  return (others.length < people.length ? [you, ...others] : others).join(', ');
}
