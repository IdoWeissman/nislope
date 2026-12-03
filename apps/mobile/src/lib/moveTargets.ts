/** Where a booking can move to (rules · App move booking): the pure parts, tested apart. */

export type MoveTargetLike = { containsBooking: boolean; trip: { id: string } };

/** Trips whose dates contain the booking's day come first; the server's order holds within each group. */
export function sortMoveTargets<T extends MoveTargetLike>(targets: readonly T[]): T[] {
  return [
    ...targets.filter((t) => t.containsBooking),
    ...targets.filter((t) => !t.containsBooking),
  ];
}

/** Only editors and owners can move a booking; viewers get neither entry point. */
export function canMoveBooking(canEdit: boolean): boolean {
  return canEdit;
}
