import { formatMoney } from './format';
import { centsToDecimal, equalShares, parseCents } from './shared';

export type SplitMethod = 'EQUAL' | 'PERCENT' | 'EXACT';

export interface SplitPreview {
  /** Each person's share in words ("€12.50"), "—" when they're not in it. */
  share: (userId: string) => string;
  valid: boolean;
  hint: string;
}

/**
 * The Add expense split, previewed live (the web's AddExpenseDialog, rules M1–M4 · Add expense):
 * equal shares with the leftover cents to the first people, percentages that must reach 100%, or
 * exact amounts that must reach the total. Percentages are kept as basis points (12.5% = 1250).
 */
export function splitPreview({
  method,
  memberIds,
  included,
  values,
  totalCents,
  currency,
}: {
  method: SplitMethod;
  memberIds: string[];
  included: ReadonlySet<string>;
  values: Record<string, string>;
  totalCents: number;
  currency: string;
}): SplitPreview {
  const fmt = (cents: number) => formatMoney(cents / 100, currency);
  if (method === 'EQUAL') {
    const ids = memberIds.filter((id) => included.has(id));
    const shares = equalShares(totalCents, ids.length);
    const byId = new Map(ids.map((id, i) => [id, shares[i]!]));
    return {
      share: (id) => (byId.has(id) ? fmt(byId.get(id)!) : '—'),
      valid: ids.length > 0 && totalCents > 0,
      hint: ids.length
        ? `${fmt(shares[ids.length - 1] ?? 0)} each · ${ids.length} ${ids.length === 1 ? 'person' : 'people'}`
        : 'Choose at least one person.',
    };
  }
  const parsed = memberIds.map((id) => parseCents(values[id] || '0'));
  const sum = parsed.reduce<number>((a, b) => a + (b ?? 0), 0);
  const anyInvalid = parsed.some((p) => p === null);
  if (method === 'PERCENT') {
    return {
      share: (id) => {
        const bp = parseCents(values[id] || '0') ?? 0;
        return bp ? fmt(Math.round((totalCents * bp) / 10000)) : '—';
      },
      valid: !anyInvalid && sum === 10000 && totalCents > 0,
      hint:
        sum === 10000
          ? 'Percentages add up to 100%'
          : `Percentages add up to ${centsToDecimal(sum).replace(/\.00$/, '')}%. They need to reach 100%.`,
    };
  }
  return {
    share: () => '',
    valid: !anyInvalid && sum === totalCents && totalCents > 0,
    hint:
      sum === totalCents
        ? `Shares add up to ${fmt(totalCents)}`
        : `Shares add up to ${fmt(sum)} of ${fmt(totalCents)}`,
  };
}

/** The API's split list for a method: who is in an equal split, or each non-zero value. */
export function splitsFor(
  method: SplitMethod,
  memberIds: string[],
  included: ReadonlySet<string>,
  values: Record<string, string>,
) {
  return method === 'EQUAL'
    ? memberIds.filter((id) => included.has(id)).map((userId) => ({ userId }))
    : memberIds
        .filter((id) => (parseCents(values[id] || '0') ?? 0) > 0)
        .map((userId) => ({ userId, value: values[userId]! }));
}

/** "You pay Maya", "Noa pays you", "Noa pays Maya" (rules §2 · 05: "you" lower-case mid-sentence). */
export function settlementLine(
  s: { from: { id: string; name: string }; to: { id: string; name: string } },
  viewerId: string,
): string {
  const from = s.from.id === viewerId ? 'You pay' : `${s.from.name} pays`;
  const to = s.to.id === viewerId ? 'you' : s.to.name;
  return `${from} ${to}`;
}
