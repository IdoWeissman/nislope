import { useMutation } from '@apollo/client/react';
import { useState, type FormEvent } from 'react';
import type { PlaceOption } from '../../components/PlaceField';
import { graphql } from '../../gql';
import { useMessages } from '../../lib/language';

const CreateTripDocument = graphql(`
  mutation CreateTrip($input: CreateTripInput!) {
    createTrip(input: $input) {
      id
    }
  }
`);

/** The viewer's own zone — the best guess when the destination is free text. */
const viewerZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
};

const FIRST_CURRENCY = 'EUR';

/**
 * What's typed for a new trip, its validation and the create call — shared by the New trip dialog
 * and /welcome, which each place their own buttons around <TripForm>.
 */
export function useTripForm(onCreated: (tripId: string) => void) {
  const tr = useMessages().trips;
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currency, setCurrency] = useState(FIRST_CURRENCY);
  // The picked place (zone + currency); typing over its name drops it back to free text.
  const [place, setPlace] = useState<PlaceOption | null>(null);
  const [currencyNote, setCurrencyNote] = useState<string | null>(null);

  const pickPlace = (p: PlaceOption) => {
    setDestination(p.destination);
    setPlace(p);
    if (p.currency) {
      setCurrency(p.currency);
      setCurrencyNote(tr.currencyFrom(p.country));
    }
  };
  const [create, { loading, error }] = useMutation(CreateTripDocument, {
    refetchQueries: ['Trips'],
  });
  const datesInvalid = !!startDate && !!endDate && endDate < startDate;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // A failed create keeps everything typed; the error shows below the fields.
    const res = await create({
      variables: {
        input: {
          name,
          destination,
          startDate,
          endDate,
          currency,
          // a picked place knows its zone; free text falls back to the organiser's own
          timeZone: place?.timeZone ?? viewerZone(),
        },
      },
    }).catch(() => null);
    if (res?.data) onCreated(res.data.createTrip.id);
  };

  return {
    name,
    setName,
    destination,
    typeDestination: (text: string) => {
      setDestination(text);
      if (place && text !== place.destination) setPlace(null);
    },
    pickPlace,
    place,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    datesInvalid,
    currency,
    pickCurrency: (c: string) => {
      setCurrency(c);
      setCurrencyNote(null);
    },
    currencyNote,
    error,
    submit,
    loading,
    /** Not ready to create yet, or already creating. */
    disabled: loading || datesInvalid || !startDate || !endDate,
    /** Something was typed or picked. */
    dirty: !!(name || destination || startDate || endDate) || currency !== FIRST_CURRENCY,
  };
}
