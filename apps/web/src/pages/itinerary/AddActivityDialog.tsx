import { useMutation } from '@apollo/client/react';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { useMessages } from '../../lib/language';
import { TextField, TimeInputField } from '../../components/Fields';
import { PlaceSearchField, type PlaceMatch } from '../../components/PlaceSearchField';
import { useMaps } from '../../lib/maps';
import { messageFromError } from '../../lib/errors';
import { currencySymbol } from '../../lib/format';
import { useTrip } from '../../lib/trip';
import { AddActivityDocument, ItineraryDocument } from './queries';

interface Props {
  tripId: string;
  dayId: string | null;
  dayLabel: string;
  onClose: () => void;
}

export function AddActivityDialog({ tripId, dayId, dayLabel, onClose }: Props) {
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('');
  const [location, setLocation] = useState('');
  const [place, setPlace] = useState<PlaceMatch | null>(null);
  const { placesEnabled } = useMaps();
  const [cost, setCost] = useState('');
  const { currency } = useTrip().trip;
  const [add, { loading, error }] = useMutation(AddActivityDocument, {
    refetchQueries: [{ query: ItineraryDocument, variables: { id: tripId } }],
    awaitRefetchQueries: true,
    onCompleted: onClose,
  });

  const msgs = useMessages();
  const t = msgs.itinerary.add;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void add({
      variables: {
        input: {
          tripId,
          dayId,
          title,
          startTime: startTime || null,
          location: place ? place.address || place.name : location || null,
          costPerPerson: cost || null,
          scheduleNow: true,
          googlePlaceId: place?.googlePlaceId ?? null,
        },
      },
    }).catch(() => {});
  };

  return (
    <Dialog open onClose={onClose} title={t.title(dayLabel)}>
      <form onSubmit={submit} className="flex min-h-full flex-col gap-4">
        <PlaceSearchField
          tripId={tripId}
          label={t.what}
          value={title}
          onChange={setTitle}
          place={place}
          onPick={setPlace}
          enabled={placesEnabled}
          placeholder={t.whatPlaceholder}
          autoFocus
        />
        <div className="grid grid-cols-2 gap-3">
          <TimeInputField label={t.time} value={startTime} onChange={setStartTime} />
          <TextField
            label={t.costPp(currencySymbol(currency))}
            inputMode="decimal"
            placeholder="0.00"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
          />
        </div>
        {!place && (
          <TextField
            label={t.location}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder={t.locationPlaceholder}
          />
        )}
        {error && (
          <p role="alert" className="text-sm text-negative-ink">
            {messageFromError(error)}
          </p>
        )}
        {/* Footer sits on the sheet's bottom edge on phones (thumb reach) and sticks if the form scrolls. */}
        <div className="sticky bottom-0 -mx-5 mt-auto -mb-5 flex justify-end gap-3 border-t border-border bg-surface px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <Button variant="secondary" onClick={onClose}>
            {msgs.common.cancel}
          </Button>
          <Button type="submit" disabled={loading || !title.trim()}>
            {loading ? t.adding : t.add}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
