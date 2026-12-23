import { useNavigate } from 'react-router';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { TripForm } from './trips/TripForm';
import { useMessages } from '../lib/language';

export function CreateTripDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const t = useMessages();
  return (
    <Dialog open onClose={onClose} title={t.trips.newTrip}>
      <TripForm
        onCreated={(id) => navigate(`/trips/${id}`)}
        actions={({ loading, disabled }) => (
          // the dialog footer's look, inside the shared form
          <div className="sticky -bottom-5 -mx-5 -mb-5 flex justify-end gap-3 border-t border-border bg-surface px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <Button variant="secondary" onClick={onClose}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={disabled}>
              {loading ? t.trips.creating : t.trips.createTrip}
            </Button>
          </div>
        )}
      />
    </Dialog>
  );
}
