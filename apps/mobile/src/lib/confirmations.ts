import { formatDay } from './format';
import {
  amountOf,
  type CapturedPayment,
  type CaptureStore,
  type Confirmer,
} from './capturedPayments';
import {
  fileCaptured,
  undoFiling,
  type Filing,
  type UndoOutcome,
  type FilingClient,
  type FilingGroup,
} from './filing';

/**
 * The confirmation right after paying (spec #132, stories 19–29): a notification asking what a
 * captured payment was, with Shared / Personal / Not a trip expense buttons that file it without
 * opening the app. Plain TypeScript: the phone's notifications come in through a `Notifier`
 * (notifications.ts on the phone, a fake in the tests).
 */

/** The buttons, by the action identifier the phone reports when one is pressed. */
export const CONFIRM_ACTIONS = {
  shared: 'captured-shared',
  personal: 'captured-personal',
  dismiss: 'captured-not-trip',
  /** On "Looks like you already added this": delete it, or file it as first pressed. */
  skip: 'captured-skip',
  addAnyway: 'captured-add-anyway',
  /** On "Added … as Shared" (auto-confirm): delete it and put it back in To review, or edit it. */
  undo: 'captured-undo',
  change: 'captured-change',
  /** On "Removed …" (Not a trip expense, Skip): put the payment back in To review. */
  restore: 'captured-restore',
} as const;

export type ConfirmAction = keyof typeof CONFIRM_ACTIONS;

/** A button's label. */
export const ACTION_LABELS: Record<ConfirmAction, string> = {
  shared: 'Shared',
  personal: 'Personal',
  dismiss: 'Not a trip expense',
  skip: 'Skip',
  addAnyway: 'Add anyway',
  undo: 'Undo',
  change: 'Change',
  restore: 'Undo',
};

/**
 * The button rows a notice can carry (notifications are grouped into a category per row,
 * registered once). Personal always comes before Shared, so a thumb learns where each is; the
 * suggestion is said in words instead. A viewer only adds personal expenses: no Shared. (The key
 * `personalFirst` names the row's category, `captured-personalFirst`, so it stays.)
 */
export const ACTION_ROWS = {
  personalFirst: ['personal', 'shared', 'dismiss'],
  viewer: ['personal', 'dismiss'],
  duplicate: ['skip', 'addAnyway'],
  added: ['undo', 'change'],
  removed: ['restore'],
} as const satisfies Record<string, readonly ConfirmAction[]>;

export type ActionRow = keyof typeof ACTION_ROWS;

/** A notification about a captured payment, as Nislope posts it. */
export interface ConfirmationNotice {
  /** One per captured payment (confirmationId): a later notice replaces the earlier one. */
  identifier: string;
  title: string;
  body: string;
  /** The buttons' labels in order; none on a notice that only tells. */
  actions: string[];
  /**
   * A notice that only points to To review (a payment waiting for a choice): the quiet channel,
   * and its tap opens the trip's Mine tab.
   */
  quiet?: true;
  /**
   * What the body tap and the buttons need: the payment and its trip, on the duplicate question
   * how it was first filed (what Add anyway files it as), and on "Added …" the filed expense and
   * the payment as it waited (what Undo puts back in To review).
   */
  data: NoticeData | { reviewTripId: string };
}

/** What a notice about one captured payment carries. */
export type NoticeData = {
  capturedId: string;
  tripId: string;
  as?: Filing;
  expenseId?: string;
  filed?: Omit<CapturedPayment, 'id'>;
  /** On "Added … as Shared": who it was paid by and split between (Undo checks it's unchanged). */
  split?: FilingGroup;
  /** On "Removed …": the payment as it waited (what Undo puts back). */
  removed?: Omit<CapturedPayment, 'id'>;
  /** On "Removed …": its body opens this trip's Mine tab (reviewTripOf), as reminders do. */
  reviewTripId?: string;
};

/** The phone's notification shade. */
export interface Notifier {
  post(notice: ConfirmationNotice): Promise<void>;
  dismiss(identifier: string): Promise<void>;
}

/** The notification about a captured payment (to replace or clear it from anywhere). */
export const confirmationId = (capturedId: string) => `captured-${capturedId}`;

/** The button row for a payment: a viewer's, else Personal, Shared, Not a trip expense. */
export function actionRowOf(viewer: boolean): ActionRow {
  return viewer ? 'viewer' : 'personalFirst';
}

function notice(
  payment: CapturedPayment,
  title: string,
  body: string,
  actions: string[],
  extra: Omit<NoticeData, 'capturedId' | 'tripId'> = {},
): ConfirmationNotice {
  return {
    identifier: confirmationId(payment.id),
    title,
    body,
    actions,
    data: { capturedId: payment.id, tripId: payment.tripId, ...extra },
  };
}

/** Filing from a notification failed (offline, refused): it waits in To review. */
const couldNotAdd = (payment: CapturedPayment) =>
  notice(
    payment,
    `Couldn’t add ${amountOf(payment)} at ${payment.suggestion.description}`,
    'It’s waiting in To review on the trip’s Mine tab.',
    [],
  );

/** "Added €23.40 at Café Roma as Shared" (auto-confirm): Undo or Change. */
export function addedNoticeOf(
  payment: CapturedPayment,
  as: Filing,
  expenseId: string,
  split?: FilingGroup,
): ConfirmationNotice {
  const { id: _id, ...filed } = payment;
  return notice(
    payment,
    `Added ${amountOf(payment)} at ${payment.suggestion.description} as ${as === 'shared' ? 'Shared' : 'Personal'}`,
    'Not right? Undo it, or Change it.',
    ACTION_ROWS.added.map((a) => ACTION_LABELS[a]),
    { as, expenseId, filed, ...(split ? { split } : {}) },
  );
}

/** "Looks like you already added this", replacing the confirmation: Skip or Add anyway. */
export function duplicateQuestionOf(payment: CapturedPayment, as: Filing): ConfirmationNotice {
  const s = payment.suggestion;
  return notice(
    payment,
    'Looks like you already added this',
    `${amountOf(payment)} at ${s.description} on ${formatDay(s.date)}. Skip it, or add it anyway?`,
    ACTION_ROWS.duplicate.map((a) => ACTION_LABELS[a]),
    { as },
  );
}

/** "Last time here: Shared", when the suggestion is my last choice at the merchant on this trip. */
export function rememberedLine(payment: Pick<CapturedPayment, 'suggestion'>): string | null {
  const s = payment.suggestion;
  return s.remembered ? `Last time here: ${s.personal ? 'Personal' : 'Shared'}` : null;
}

/**
 * "€23.40 at Café Roma" / "Personal, Shared, or Not a trip expense?", led by "Last time here:
 * Shared." when the suggestion comes from my last choice at that merchant.
 */
export function confirmationOf(payment: CapturedPayment, viewer: boolean): ConfirmationNotice {
  const labels = ACTION_ROWS[actionRowOf(viewer)].map((a) => ACTION_LABELS[a]);
  const question = `${labels.slice(0, -1).join(', ')}, or ${labels.at(-1)}?`;
  const remembered = viewer ? null : rememberedLine(payment);
  return notice(
    payment,
    `${amountOf(payment)} at ${payment.suggestion.description}`,
    remembered ? `${remembered}. ${question}` : question,
    labels,
  );
}

/**
 * A payment that waits for a choice in To review (which currency, which trip): a quiet notice,
 * "12.00 at Diner" / "Choose the currency in To review.", with no buttons; its tap opens the trip's
 * Mine tab. So capture never looks broken. A payment the phone couldn't read gets none.
 */
export function waitingNoticeOf(payment: CapturedPayment): ConfirmationNotice | null {
  const choice =
    payment.reason === 'overlappingTrips'
      ? 'trip'
      : payment.reason === 'unclearCurrency'
        ? 'currency'
        : null;
  if (!choice) return null;
  return {
    identifier: confirmationId(payment.id),
    title: `${amountOf(payment)} at ${payment.suggestion.description}`,
    body: `Choose the ${choice} in To review.`,
    actions: [],
    quiet: true,
    data: { reviewTripId: payment.tripId },
  };
}

/**
 * Only a payment that can be filed in one tap gets a confirmation and its buttons. One that waits
 * for review (e.g. `unreadable`: no amount or currency) is only ever opened in the form.
 */
const oneTap = (payment: CapturedPayment) =>
  payment.reason === null && !!payment.suggestion.currency;

async function isViewer(store: CaptureStore, tripId: string) {
  const context = await store.context();
  return context?.trips.find((t) => t.id === tripId)?.role === 'VIEWER';
}

/** Apollo, or how to get it (the background task signs in from the stored session). */
export type ClientSource = FilingClient | (() => Promise<FilingClient>);

/** What confirming and answering work with: the phone's store, its shade, and the API. */
export interface ConfirmationDeps {
  store: CaptureStore;
  notifier: Notifier;
  client: ClientSource;
}
const clientOf = (client: ClientSource) => (typeof client === 'function' ? client() : client);

/**
 * Asks right after a payment is captured (captureNotification's confirmer). The payment already
 * waits in To review, so an unanswered or unshown confirmation loses nothing.
 *
 * With auto-confirm (`auto`, and a `client` to file with) it files the payment straight away as
 * the suggestion (a viewer's as Personal) and says "Added … as Shared" with Undo and Change. A
 * likely duplicate is not filed: the notice asks "Looks like you already added this" instead. When
 * filing fails (offline, refused) the notice says it couldn't. Either way it waits in To review.
 */
export function createConfirmer({
  store,
  notifier,
  client,
}: Omit<ConfirmationDeps, 'client'> & { client?: ClientSource }): Confirmer {
  return async (payment, how = 'ask') => {
    if (!oneTap(payment)) {
      const waiting = waitingNoticeOf(payment);
      if (waiting) await notifier.post(waiting);
      return;
    }
    const viewer = await isViewer(store, payment.tripId);
    if (how === 'ask' || !client) {
      await notifier.post(confirmationOf(payment, viewer));
      return;
    }
    const as: Filing = viewer || payment.suggestion.personal ? 'personal' : 'shared';
    let filed;
    try {
      filed = await fileCaptured({ client: await clientOf(client), store }, payment, as);
    } catch {
      await notifier.post(couldNotAdd(payment));
      return;
    }
    await notifier.post(
      filed.outcome === 'duplicate'
        ? duplicateQuestionOf(payment, as)
        : addedNoticeOf(payment, as, filed.expenseId, filed.split),
    );
  };
}

/** A press on a notification: which one, which button (or the body), and its data. */
export interface ConfirmationAnswer {
  notificationId: string;
  actionIdentifier: string;
  data: unknown;
}

/**
 * What answering did: filed it, dismissed it, asked about a likely duplicate (it waits in To
 * review), undid an auto-confirmed filing (it waits in To review again), kept things as they were
 * (failed), or nothing.
 */
export type AnswerOutcome = 'filed' | 'dismissed' | 'duplicate' | 'undone' | 'kept' | 'ignored';

const actionOf = (identifier: string) =>
  (Object.keys(CONFIRM_ACTIONS) as ConfirmAction[]).find((a) => CONFIRM_ACTIONS[a] === identifier);

/** The captured payment and trip a notification is about, from its data. */
export function capturedOf(
  data: unknown,
): Pick<NoticeData, 'capturedId' | 'tripId' | 'as' | 'expenseId'> | null {
  if (typeof data !== 'object' || !data) return null;
  const { capturedId, tripId, as, expenseId } = data as Record<string, unknown>;
  if (typeof capturedId !== 'string' || !capturedId || typeof tripId !== 'string') return null;
  return {
    capturedId,
    tripId,
    ...((as === 'shared' || as === 'personal') && { as }),
    ...(typeof expenseId === 'string' && expenseId && { expenseId }),
  };
}

/** The payment an "Added …" notice filed, as it waited (what Undo puts back), if it's readable. */
function filedOf(data: unknown): Omit<CapturedPayment, 'id'> | null {
  const filed = isObject(data) ? data.filed : null;
  if (!isObject(filed) || !isObject(filed.suggestion)) return null;
  if (typeof filed.tripId !== 'string' || typeof filed.postedAt !== 'string') return null;
  return filed as unknown as Omit<CapturedPayment, 'id'>;
}

/** Who a Shared filing was split between, from an "Added …" notice's data, if it's readable. */
function splitOf(data: unknown): FilingGroup | undefined {
  const split = isObject(data) ? data.split : null;
  if (!isObject(split) || typeof split.payerId !== 'string') return undefined;
  const ids = split.memberIds;
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) return undefined;
  return { payerId: split.payerId, memberIds: ids };
}

/**
 * "Removed €23.40 at Café Roma" (Not a trip expense, Skip), quiet, in place of the confirmation:
 * Undo puts the payment back. The payment lives on only in this notice's data until then.
 */
function removedNoticeOf(answer: ConfirmationAnswer, payment: CapturedPayment): ConfirmationNotice {
  const { id: _id, ...removed } = payment;
  return {
    ...notice(
      payment,
      `Removed ${amountOf(payment)} at ${payment.suggestion.description}`,
      'Not a trip expense. Undo puts it back in To review.',
      ACTION_ROWS.removed.map((a) => ACTION_LABELS[a]),
      { removed, reviewTripId: payment.tripId },
    ),
    identifier: answer.notificationId,
    quiet: true,
  };
}

/** The payment a "Removed …" notice holds (what its Undo puts back), if it's readable. */
function removedOf(data: unknown): Omit<CapturedPayment, 'id'> | null {
  const removed = isObject(data) ? data.removed : null;
  if (!isObject(removed) || !isObject(removed.suggestion)) return null;
  if (typeof removed.tripId !== 'string' || typeof removed.postedAt !== 'string') return null;
  return removed as unknown as Omit<CapturedPayment, 'id'>;
}

/** "Couldn't undo …" or "Didn't undo …", in place of the "Added …" notice. */
function undoNotice(
  answer: ConfirmationAnswer,
  filed: Omit<CapturedPayment, 'id'>,
  title: string,
  body: string,
): ConfirmationNotice {
  const payment = { id: '', ...filed };
  return {
    ...notice(
      payment,
      `${title} ${amountOf(payment)} at ${filed.suggestion.description}`,
      body,
      [],
    ),
    identifier: answer.notificationId,
    data: { capturedId: '', tripId: filed.tripId },
  };
}

/**
 * Undo on "Added …": while the filed expense is unchanged, deletes it and puts the payment back in
 * To review. An expense changed since (Change, or on the web) is left alone and the notice says it
 * wasn't undone; one that can't be deleted (already deleted, offline) puts nothing back and the
 * notice says so.
 */
async function undoFromNotice(
  answer: ConfirmationAnswer,
  expenseId: string,
  filed: Omit<CapturedPayment, 'id'>,
  { store, notifier, client }: ConfirmationDeps,
): Promise<AnswerOutcome> {
  const as = capturedOf(answer.data)?.as ?? (filed.suggestion.personal ? 'personal' : 'shared');
  let outcome: UndoOutcome;
  try {
    outcome = await undoFiling({ client: await clientOf(client), store }, expenseId, {
      payment: filed,
      as,
      split: splitOf(answer.data),
    });
  } catch {
    outcome = 'failed';
  }
  if (outcome === 'undone') {
    await notifier.dismiss(answer.notificationId).catch(() => undefined);
    return 'undone';
  }
  await notifier
    .post(
      outcome === 'changed'
        ? undoNotice(
            answer,
            filed,
            'Didn’t undo',
            'It was changed, so it wasn’t undone. Check the trip’s Mine tab.',
          )
        : undoNotice(
            answer,
            filed,
            'Couldn’t undo',
            'It may have been deleted already, or there’s no connection. Check the trip’s Mine tab.',
          ),
    )
    .catch(() => undefined);
  return 'kept';
}

/**
 * Runs a confirmation button in the background, the same filing as To review's buttons. Each press
 * is handled once, even when the phone reports it twice (the background task and the open app) or
 * again at the next launch. Filing that fails (offline, refused) keeps the payment in To review and
 * replaces the confirmation with a notice saying so. A likely duplicate is not filed: the notice
 * asks "Looks like you already added this" (Skip deletes it; Add anyway files it as first pressed)
 * and the payment waits in To review. The body tap is the app's (the prefilled form).
 */
export async function answerConfirmation(
  answer: ConfirmationAnswer,
  { store, notifier, client }: ConfirmationDeps,
): Promise<AnswerOutcome> {
  const action = actionOf(answer.actionIdentifier);
  const captured = capturedOf(answer.data);
  // Change opens the filed expense in the app (useConfirmationResponses).
  if (!action || !captured || action === 'change') return 'ignored';
  if (!(await store.claim(`${answer.notificationId}:${answer.actionIdentifier}`))) return 'ignored';
  if (action === 'restore') {
    const removed = removedOf(answer.data);
    if (!removed) return 'ignored';
    const back = await store.add(removed);
    await notifier.dismiss(answer.notificationId).catch(() => undefined);
    // Asked again quietly: the person just acted, so the phone doesn't buzz again.
    if (oneTap(back))
      await notifier
        .post({ ...confirmationOf(back, await isViewer(store, back.tripId)), quiet: true })
        .catch(() => undefined);
    return 'undone';
  }
  if (action === 'undo') {
    const filed = filedOf(answer.data);
    if (!captured.expenseId || !filed) return 'ignored';
    return undoFromNotice(answer, captured.expenseId, filed, { store, notifier, client });
  }
  const payment = await store.get(captured.capturedId);
  if (!payment) return 'ignored';
  if (action === 'dismiss' || action === 'skip') {
    await store.remove(payment.id);
    await notifier.post(removedNoticeOf(answer, payment)).catch(() => undefined);
    return 'dismissed';
  }
  const as: Filing | undefined = action === 'addAnyway' ? captured.as : action;
  if (!as || !oneTap(payment)) return 'ignored';
  if (as === 'shared' && (await isViewer(store, payment.tripId))) return 'ignored';
  let outcome;
  try {
    const apollo = await clientOf(client);
    ({ outcome } = await fileCaptured({ client: apollo, store }, payment, as, {
      anyway: action === 'addAnyway',
    }));
  } catch {
    await notifier.post(couldNotAdd(payment)).catch(() => undefined);
    return 'kept';
  }
  if (outcome === 'duplicate') {
    await notifier.post(duplicateQuestionOf(payment, as)).catch(() => undefined);
    return 'duplicate';
  }
  await notifier.dismiss(answer.notificationId).catch(() => undefined);
  return 'filed';
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/**
 * A press as the phone reports it: the open app hands a response whose content `data` is an
 * object; the background task hands the raw one, where a local notification's data is a JSON
 * `dataString`. Null for anything else (a received notification, which isn't a press).
 */
export function answerOf(response: unknown): ConfirmationAnswer | null {
  if (!isObject(response) || typeof response.actionIdentifier !== 'string') return null;
  const request = isObject(response.notification) ? response.notification.request : null;
  if (!isObject(request) || typeof request.identifier !== 'string') return null;
  const content = isObject(request.content) ? request.content : {};
  let data: unknown = content.data;
  if (!isObject(data) && typeof content.dataString === 'string') {
    try {
      data = JSON.parse(content.dataString);
    } catch {
      data = null;
    }
  }
  return { notificationId: request.identifier, actionIdentifier: response.actionIdentifier, data };
}
