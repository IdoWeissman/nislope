import { formatDay, formatMoney, toNumber } from './format';
import type { CapturedPayment, CaptureStore, Confirmer } from './capturedPayments';
import { fileCapturedPayment, type Filing, type FilingClient } from './filing';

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
} as const;

export type ConfirmAction = keyof typeof CONFIRM_ACTIONS;

/** A button's label. */
export const ACTION_LABELS: Record<ConfirmAction, string> = {
  shared: 'Shared',
  personal: 'Personal',
  dismiss: 'Not a trip expense',
  skip: 'Skip',
  addAnyway: 'Add anyway',
};

/**
 * The button rows a notice can carry, suggestion first (notifications are grouped into a category
 * per row, registered once). A viewer only adds personal expenses: no Shared.
 */
export const ACTION_ROWS = {
  personalFirst: ['personal', 'shared', 'dismiss'],
  sharedFirst: ['shared', 'personal', 'dismiss'],
  viewer: ['personal', 'dismiss'],
  duplicate: ['skip', 'addAnyway'],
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
   * What the body tap and the buttons need: the payment and its trip, and on the duplicate
   * question how it was first filed (what Add anyway files it as).
   */
  data: { capturedId: string; tripId: string; as?: Filing };
}

/** The phone's notification shade. */
export interface Notifier {
  post(notice: ConfirmationNotice): Promise<void>;
  dismiss(identifier: string): Promise<void>;
}

/** The notification about a captured payment (to replace or clear it from anywhere). */
export const confirmationId = (capturedId: string) => `captured-${capturedId}`;

const amountOf = (p: CapturedPayment) => {
  const s = p.suggestion;
  return s.currency ? formatMoney(toNumber(s.amount), s.currency) : s.amount;
};

/** The button row for a payment: a viewer's, else the suggestion first. */
export function actionRowOf(payment: CapturedPayment, viewer: boolean): ActionRow {
  if (viewer) return 'viewer';
  return payment.suggestion.personal ? 'personalFirst' : 'sharedFirst';
}

function notice(
  payment: CapturedPayment,
  title: string,
  body: string,
  actions: string[],
  as?: Filing,
) {
  return {
    identifier: confirmationId(payment.id),
    title,
    body,
    actions,
    data: { capturedId: payment.id, tripId: payment.tripId, ...(as && { as }) },
  } satisfies ConfirmationNotice;
}

/** "Looks like you already added this", replacing the confirmation: Skip or Add anyway. */
export function duplicateQuestionOf(payment: CapturedPayment, as: Filing): ConfirmationNotice {
  const s = payment.suggestion;
  return notice(
    payment,
    'Looks like you already added this',
    `${amountOf(payment)} at ${s.description} on ${formatDay(s.date)}. Skip it, or add it anyway?`,
    ACTION_ROWS.duplicate.map((a) => ACTION_LABELS[a]),
    as,
  );
}

/** "€23.40 at Café Roma" / "Personal, Shared, or Not a trip expense?" */
export function confirmationOf(payment: CapturedPayment, viewer: boolean): ConfirmationNotice {
  const labels = ACTION_ROWS[actionRowOf(payment, viewer)].map((a) => ACTION_LABELS[a]);
  const question = `${labels.slice(0, -1).join(', ')}, or ${labels.at(-1)}?`;
  return notice(
    payment,
    `${amountOf(payment)} at ${payment.suggestion.description}`,
    question,
    labels,
  );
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

/**
 * Asks right after a payment is captured (captureNotification's confirmer). The payment already
 * waits in To review, so an unanswered or unshown confirmation loses nothing.
 */
export function createConfirmer({
  store,
  notifier,
}: {
  store: CaptureStore;
  notifier: Notifier;
}): Confirmer {
  return async (payment) => {
    if (!oneTap(payment)) return;
    await notifier.post(confirmationOf(payment, await isViewer(store, payment.tripId)));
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
 * review), kept it in To review (failed), or nothing.
 */
export type AnswerOutcome = 'filed' | 'dismissed' | 'duplicate' | 'kept' | 'ignored';

const actionOf = (identifier: string) =>
  (Object.keys(CONFIRM_ACTIONS) as ConfirmAction[]).find((a) => CONFIRM_ACTIONS[a] === identifier);

/** The captured payment and trip a notification is about, from its data. */
export function capturedOf(data: unknown): ConfirmationNotice['data'] | null {
  if (typeof data !== 'object' || !data) return null;
  const { capturedId, tripId, as } = data as Record<string, unknown>;
  if (typeof capturedId !== 'string' || typeof tripId !== 'string') return null;
  return as === 'shared' || as === 'personal' ? { capturedId, tripId, as } : { capturedId, tripId };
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
  {
    store,
    notifier,
    client,
  }: {
    store: CaptureStore;
    notifier: Notifier;
    /** Apollo, or how to get it (the background task signs in from the stored session). */
    client: FilingClient | (() => Promise<FilingClient>);
  },
): Promise<AnswerOutcome> {
  const action = actionOf(answer.actionIdentifier);
  const captured = capturedOf(answer.data);
  if (!action || !captured) return 'ignored';
  if (!(await store.claim(`${answer.notificationId}:${answer.actionIdentifier}`))) return 'ignored';
  const payment = await store.get(captured.capturedId);
  if (!payment) return 'ignored';
  if (action === 'dismiss' || action === 'skip') {
    await store.remove(payment.id);
    await notifier.dismiss(answer.notificationId).catch(() => undefined);
    return 'dismissed';
  }
  const as: Filing | undefined = action === 'addAnyway' ? captured.as : action;
  if (!as || !oneTap(payment)) return 'ignored';
  if (as === 'shared' && (await isViewer(store, payment.tripId))) return 'ignored';
  let outcome;
  try {
    const apollo = typeof client === 'function' ? await client() : client;
    outcome = await fileCapturedPayment({ client: apollo, store }, payment, as, {
      anyway: action === 'addAnyway',
    });
  } catch {
    await notifier
      .post(
        notice(
          payment,
          `Couldn’t add ${amountOf(payment)} at ${payment.suggestion.description}`,
          'It’s waiting in To review on the trip’s Mine tab.',
          [],
        ),
      )
      .catch(() => undefined);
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
