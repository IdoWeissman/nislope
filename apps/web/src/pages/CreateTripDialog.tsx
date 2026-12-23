import { useId } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { TripForm } from './trips/TripForm';
import { useTripForm } from './trips/useTripForm';
import { useMessages } from '../lib/language';

export function CreateTripDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const t = useMessages();
  const formId = useId();
  const form = useTripForm((id) => void navigate(`/trips/${id}`));
  return (
    <Dialog
      open
      onClose={onClose}
      title={t.trips.newTrip}
      dirty={form.dirty && !form.loading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={form.disabled}>
            {form.loading ? t.trips.creating : t.trips.createTrip}
          </Button>
        </>
      }
    >
      <TripForm form={form} id={formId} />
    </Dialog>
  );
}
