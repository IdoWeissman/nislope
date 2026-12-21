import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button } from '../../../../../src/components/Button';
import { PickerField } from '../../../../../src/components/PickerField';
import { Text } from '../../../../../src/components/Text';
import { useToast } from '../../../../../src/components/Toast';
import { graphql } from '../../../../../src/gql';
import { messageFromError } from '../../../../../src/lib/errors';
import { currencyOptions } from '../../../../../src/lib/shared';
import { useTrip } from '../../../../../src/lib/trip';
import { colors, font, space, TOUCH } from '../../../../../src/theme/tokens';
import { TripExpensesDocument } from './index';
import { useMessages } from '../../../../../src/lib/language';

const SaveHomeCurrencyDocument = graphql(`
  mutation SaveHomeCurrency($currency: String) {
    setHomeCurrency(currency: $currency) {
      id
      homeCurrency
    }
  }
`);

const NONE = 'NONE';

/**
 * Your currency (rules M1–M4 · Your currency, §2 · 05): the currency you think in. Expenses then
 * also shows its amounts in it. Personal, and kept for every trip.
 */
export default function HomeCurrencyScreen() {
  const { trip } = useTrip();
  const client = useApolloClient();
  const toast = useToast();
  const all = useMessages();
  const t = all.expenses;
  const { data } = useQuery(TripExpensesDocument, { variables: { id: trip.id } });
  const current = data?.me?.homeCurrency ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const value = picked ?? current ?? NONE;
  const [save, { loading }] = useMutation(SaveHomeCurrencyDocument);
  const options = [
    { value: NONE, label: t.noOther },
    ...currencyOptions(current ?? undefined).filter((o) => o.value !== trip.currency),
  ];
  const back = () =>
    router.dismissTo({ pathname: '/trips/[id]/expenses', params: { id: trip.id } });

  async function run() {
    const currency = value === NONE ? null : value;
    try {
      await save({ variables: { currency } });
      await client.refetchQueries({ include: 'active' });
      toast(currency ? t.alsoShown(currency) : t.tripOnly);
      back();
    } catch (err) {
      toast(messageFromError(err, t.app.currencySaveFailed), 'error');
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" onPress={back} style={styles.headBtn}>
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {all.common.cancel}
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
          {t.yourCurrency}
        </Text>
        <View style={styles.headBtn} />
      </View>
      <View style={styles.content}>
        <PickerField label={t.alsoShowIn} value={value} options={options} onChange={setPicked} />
        <Text variant="meta" color={colors.inkSecondary}>
          {t.homeHint}
        </Text>
      </View>
      <View style={styles.footer}>
        <Button
          label={loading ? all.common.saving : all.common.save}
          busy={loading}
          onPress={() => void run()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.s,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headBtn: { minWidth: 72, minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.s },
  content: { flex: 1, padding: space.m, gap: space.m },
  footer: {
    padding: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
