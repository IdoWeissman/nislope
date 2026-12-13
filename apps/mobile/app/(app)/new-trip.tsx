import { useMutation } from '@apollo/client/react';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../src/components/Button';
import { DateField } from '../../src/components/DateField';
import { PickerField } from '../../src/components/PickerField';
import { PlaceField, type PlaceOption } from '../../src/components/PlaceField';
import { Text } from '../../src/components/Text';
import { TextField } from '../../src/components/TextField';
import { graphql } from '../../src/gql';
import { logRequestError, messageFromError } from '../../src/lib/errors';
import { currencyOptions } from '../../src/lib/shared';
import { phoneZone, tripDays, zoneName } from '../../src/lib/zones';
import { colors, font, space, TOUCH } from '../../src/theme/tokens';

const AppCreateTripDocument = graphql(`
  mutation AppCreateTrip($input: CreateTripInput!) {
    createTrip(input: $input) {
      id
    }
  }
`);

/** The API's longest trip (createTrip in apps/api/src/graphql/resolvers/trips.ts). */
const MAX_DAYS = 60;

/**
 * New trip (rules §2 · 02 New trip, on a phone): the web's TripForm as a full screen. Trip name,
 * destination (a Place field: picking a place sets the zone and currency), start and end dates
 * (calendar sheets, end on or after start), currency. Create trip opens the trip's Overview with
 * Your trips under it. A failed create keeps everything typed; the error shows above the button.
 */
export default function NewTripScreen() {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currency, setCurrency] = useState('EUR');
  // The picked place (zone + currency); typing over its name drops it back to free text.
  const [place, setPlace] = useState<PlaceOption | null>(null);
  const [currencyNote, setCurrencyNote] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const currencies = useMemo(() => currencyOptions(currency), [currency]);
  const [create, { loading, error }] = useMutation(AppCreateTripDocument, {
    // Your trips is cached: the new trip must be on it when you come back.
    update: (cache) => {
      cache.evict({ fieldName: 'trips' });
      cache.gc();
    },
  });

  const pickPlace = (p: PlaceOption) => {
    setDestination(p.destination);
    setPlace(p);
    if (p.currency) {
      setCurrency(p.currency);
      setCurrencyNote(`Set from ${p.country} — change it if you'll pay in something else.`);
    }
  };

  const errors = {
    name: name.trim() ? null : 'Name the trip.',
    destination: destination.trim() ? null : 'Say where you’re going.',
    startDate: startDate ? null : 'Choose the first day.',
    endDate: !endDate
      ? 'Choose the last day.'
      : startDate && endDate < startDate
        ? 'End date must be after the start date.'
        : startDate && tripDays(startDate, endDate) > MAX_DAYS
          ? `Trips can be at most ${MAX_DAYS} days long.`
          : null,
  };
  // Field errors show after the first try; a wrong date order shows as soon as it happens.
  const shown = (field: keyof typeof errors) =>
    tried || (field === 'endDate' && !!startDate && !!endDate) ? errors[field] : null;

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const submit = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    try {
      const res = await create({
        variables: {
          input: {
            name: name.trim(),
            destination: destination.trim(),
            startDate,
            endDate,
            currency,
            timeZone: place?.timeZone ?? phoneZone(),
          },
        },
      });
      if (res.data) router.replace(`/trips/${res.data.createTrip.id}/overview`);
    } catch (err) {
      logRequestError('CreateTrip', err);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="dark" />
      <View style={[styles.head, { paddingTop: insets.top + space.xs }]}>
        <Pressable accessibilityRole="button" onPress={back} style={styles.headBtn}>
          <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
            Cancel
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
          New trip
        </Text>
        <View style={styles.headBtn} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}
        keyboardShouldPersistTaps="handled"
      >
        <TextField
          label="Trip name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Lisbon with the crew"
          autoCapitalize="sentences"
          error={shown('name')}
        />
        <PlaceField
          label="Destination"
          value={destination}
          onChange={(text) => {
            setDestination(text);
            if (place && text !== place.destination) setPlace(null);
          }}
          onPick={pickPlace}
          placeholder="City or country"
          error={shown('destination')}
          hint={place ? `Times on this trip use ${zoneName(place.timeZone)}.` : undefined}
        />
        <DateField
          label="Start date"
          value={startDate}
          onChange={(d) => {
            setStartDate(d);
            // An end before the new start would only be an error to fix: move it along.
            if (endDate && endDate < d) setEndDate('');
          }}
          error={shown('startDate')}
        />
        <DateField
          label="End date"
          value={endDate}
          min={startDate || undefined}
          onChange={setEndDate}
          error={shown('endDate')}
        />
        <PickerField
          label="Currency"
          value={currency}
          options={currencies}
          onChange={(c) => {
            setCurrency(c);
            setCurrencyNote(null);
          }}
          hint={currencyNote ?? undefined}
        />
        {error && (
          <Text accessibilityRole="alert" color={colors.negativeInk}>
            {messageFromError(error, "Couldn't create the trip. Please try again.")}
          </Text>
        )}
        <Button
          label={loading ? 'Creating…' : 'Create trip'}
          busy={loading}
          onPress={() => void submit()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: font.bold },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.s,
    paddingBottom: space.xs,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headBtn: { minWidth: 72, minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.s },
  content: { padding: space.m, gap: space.m + 4 },
});
