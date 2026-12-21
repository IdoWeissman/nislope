import { useMutation } from '@apollo/client/react';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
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
import { useMessages } from '../../src/lib/language';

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
  const t = useMessages();
  const tr = t.trips;
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currency, setCurrency] = useState('EUR');
  // The picked place (zone + currency); typing over its name drops it back to free text.
  const [place, setPlace] = useState<PlaceOption | null>(null);
  const [currencyNote, setCurrencyNote] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const currencies = currencyOptions(currency); // names in the current language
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
      setCurrencyNote(tr.currencyFrom(p.country));
    }
  };

  const errors = {
    name: name.trim() ? null : tr.nameTheTrip,
    destination: destination.trim() ? null : tr.sayWhere,
    startDate: startDate ? null : tr.chooseFirstDay,
    endDate: !endDate
      ? tr.chooseLastDay
      : startDate && endDate < startDate
        ? tr.endBeforeStart
        : startDate && tripDays(startDate, endDate) > MAX_DAYS
          ? tr.maxDays(MAX_DAYS)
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
            {t.common.cancel}
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
          {tr.newTrip}
        </Text>
        <View style={styles.headBtn} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}
        keyboardShouldPersistTaps="handled"
      >
        <TextField
          label={tr.name}
          value={name}
          onChangeText={setName}
          placeholder={tr.namePlaceholder}
          autoCapitalize="sentences"
          error={shown('name')}
        />
        <PlaceField
          label={tr.destination}
          value={destination}
          onChange={(text) => {
            setDestination(text);
            if (place && text !== place.destination) setPlace(null);
          }}
          onPick={pickPlace}
          placeholder={tr.destinationPlaceholder}
          error={shown('destination')}
          hint={place ? tr.timesUse(zoneName(place.timeZone)) : undefined}
        />
        <DateField
          label={tr.startDate}
          value={startDate}
          onChange={(d) => {
            setStartDate(d);
            // An end before the new start would only be an error to fix: move it along.
            if (endDate && endDate < d) setEndDate('');
          }}
          error={shown('startDate')}
        />
        <DateField
          label={tr.endDate}
          value={endDate}
          min={startDate || undefined}
          onChange={setEndDate}
          error={shown('endDate')}
        />
        <PickerField
          label={tr.currency}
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
            {messageFromError(error, tr.createFailed)}
          </Text>
        )}
        <Button
          label={loading ? tr.creating : tr.createTrip}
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
