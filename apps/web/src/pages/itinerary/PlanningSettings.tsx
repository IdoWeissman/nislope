import { useMutation } from '@apollo/client/react';
import { useId, useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { SlidersIcon } from '../../components/Icons';
import { Segmented } from '../../components/Segmented';
import { useToast } from '../../components/Toast';
import type { GetAround, Pace } from '../../gql/graphql';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { getAroundLabel, getAroundOptions, paceLabel, paces } from './planText';
import { UpdateTripPlanningDocument } from './queries';

/**
 * "Balanced pace · Walk & transit": the trip's planning settings (rules §2 · 03 Pace). The day
 * checks and "Arrange this day" follow them. Editors change them; everyone sees them.
 */
export function PlanningSettings({
  tripId,
  pace,
  getAround,
  canEdit,
  onChanged,
  compact = false,
}: {
  tripId: string;
  pace: Pace;
  getAround: GetAround;
  canEdit: boolean;
  onChanged: () => Promise<unknown>;
  /** Phones: just the icon, beside the page's title; the full setting is read out. */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const t = useMessages().itinerary;
  const full = `${t.plan.pace(paceLabel(pace))} · ${getAroundLabel(getAround)}`;
  return (
    <>
      <Button
        variant="secondary"
        className={compact ? 'size-11 shrink-0 px-0!' : 'min-w-0 px-4 text-sm'}
        onClick={() => setOpen(true)}
        aria-label={t.settings.button(full, canEdit)}
      >
        <SlidersIcon size={16} className="shrink-0" />
        {!compact && <span className="truncate">{full}</span>}
      </Button>
      {open && (
        <SettingsDialog
          tripId={tripId}
          pace={pace}
          getAround={getAround}
          canEdit={canEdit}
          onClose={() => setOpen(false)}
          onChanged={onChanged}
        />
      )}
    </>
  );
}

function SettingsDialog({
  tripId,
  canEdit,
  onClose,
  onChanged,
  ...initial
}: {
  tripId: string;
  pace: Pace;
  getAround: GetAround;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => Promise<unknown>;
}) {
  const msgs = useMessages();
  const t = msgs.itinerary.settings;
  const toast = useToast();
  const [pace, setPace] = useState(initial.pace);
  const [getAround, setGetAround] = useState(initial.getAround);
  const [save, { loading }] = useMutation(UpdateTripPlanningDocument);
  const formId = useId();
  const paceOptions = paces();
  const detail = paceOptions.find((p) => p.value === pace)!.detail;

  const submit = async () => {
    try {
      await save({ variables: { tripId, pace, getAround } });
      await onChanged();
      onClose();
    } catch (err) {
      toast(messageFromError(err, t.saveFailed), 'error');
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={t.title}
      footer={
        canEdit && (
          <>
            <Button variant="secondary" onClick={onClose}>
              {msgs.common.cancel}
            </Button>
            <Button type="submit" form={formId} disabled={loading}>
              {loading ? msgs.common.saving : t.save}
            </Button>
          </>
        )
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-sm text-ink-secondary">{t.intro}</p>
        <fieldset className="flex flex-col gap-2" disabled={!canEdit}>
          <legend className="mb-2 text-sm font-bold">{t.pace}</legend>
          <Segmented
            kind="radio"
            label={t.pace}
            value={pace}
            onChange={canEdit ? setPace : () => undefined}
            options={paceOptions.map(({ value, label }) => ({ value, label }))}
          />
          <p className="text-meta text-ink-muted figures">{detail}</p>
        </fieldset>
        <fieldset className="flex flex-col gap-2" disabled={!canEdit}>
          <legend className="mb-2 text-sm font-bold">{t.gettingAround}</legend>
          <Segmented
            kind="radio"
            label={t.gettingAround}
            value={getAround}
            onChange={canEdit ? setGetAround : () => undefined}
            options={getAroundOptions()}
          />
        </fieldset>
        {!canEdit && <p className="text-meta text-ink-muted">{t.readOnly}</p>}
      </form>
    </Dialog>
  );
}
