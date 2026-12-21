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
          <div className="flex justify-end gap-3">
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
