import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../../../../src/components/Button';
import { KeyboardScreen } from '../../../../../src/components/KeyboardScreen';
import { Text } from '../../../../../src/components/Text';
import { TextField } from '../../../../../src/components/TextField';
import { useToast } from '../../../../../src/components/Toast';
import { graphql } from '../../../../../src/gql';
import { messageFromError } from '../../../../../src/lib/errors';
import { centsToDecimal, parseCents } from '../../../../../src/lib/shared';
import { useTrip } from '../../../../../src/lib/trip';
import { colors, font, space, TOUCH } from '../../../../../src/theme/tokens';
import { TripExpensesDocument } from './index';
import { useMessages } from '../../../../../src/lib/language';

const SaveBudgetDocument = graphql(`
  mutation SaveBudget($tripId: ID!, $budget: String) {
    setTripBudget(tripId: $tripId, budget: $budget) {
      id
      budget
    }
  }
`);

const SaveMyBudgetDocument = graphql(`
  mutation SaveMyBudget($tripId: ID!, $budget: String) {
    setMyBudget(tripId: $tripId, budget: $budget) {
      id
    }
  }
`);

/** The group budget screen; `my-budget` is the same screen for the viewer's own budget. */
export default function BudgetScreen() {
  return <BudgetForm />;
}

/**
 * Set a budget (rules M1–M4 · Budget): one amount in the trip's currency for the whole group, with
 * **Remove budget** once there is one. With `personal`, the viewer's own budget for the trip (rules
 * §2 · 05 · Personal budget). Saving returns to Expenses with a toast.
 */
export function BudgetForm({ personal = false }: { personal?: boolean }) {
  const all = useMessages();
  const b = all.expenses.budget;
  const copy = b[personal ? 'personal' : 'group'];
  const { trip } = useTrip();
  const client = useApolloClient();
  const toast = useToast();
  const { data } = useQuery(TripExpensesDocument, { variables: { id: trip.id } });
  const current = (personal ? data?.trip?.mySpending.budget?.total : data?.trip?.budget) ?? null;
  const [value, setValue] = useState<string | null>(null);
  const shown = value ?? (current ? current.replace(/\.00$/, '') : '');
  const [tried, setTried] = useState(false);
  const group = useMutation(SaveBudgetDocument);
  const mine = useMutation(SaveMyBudgetDocument);
  const [save, { loading }] = personal ? mine : group;
  const cents = parseCents(shown);
  const invalid = cents === null || cents <= 0;
  const back = () =>
    router.dismissTo({
      pathname: '/trips/[id]/expenses',
      params: personal ? { id: trip.id, tab: 'mine' } : { id: trip.id },
    });

  async function run(budget: string | null, message: string) {
    try {
      await save({ variables: { tripId: trip.id, budget } });
      await client.refetchQueries({ include: 'active' });
      toast(message);
      back();
    } catch (err) {
      toast(messageFromError(err, all.expenses.app.budgetSaveFailed), 'error');
    }
  }

  return (
    <KeyboardScreen>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" onPress={back} style={styles.headBtn}>
          <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
            {all.common.cancel}
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
          {current ? copy.change : copy.set}
        </Text>
        <View style={styles.headBtn} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextField
          testID="budget-amount"
          label={b.amountLabel(trip.currency)}
          value={shown}
          onChangeText={(v) => setValue(v.replace(',', '.'))}
          keyboardType="decimal-pad"
          placeholder="2500"
          autoFocus
          error={tried && invalid ? b.invalid : null}
        />
        <Text variant="meta" color={colors.inkSecondary}>
          {copy.hint(trip.currency)}
        </Text>
        {current && (
          <Button
            variant="secondary"
            label={copy.remove}
            disabled={loading}
            onPress={() => void run(null, copy.savedRemoved)}
            style={{ alignSelf: 'flex-start' }}
          />
        )}
      </ScrollView>
      <View style={styles.footer}>
        <Button
          label={loading ? all.common.saving : b.save}
          busy={loading}
          onPress={() => {
            setTried(true);
            if (!invalid)
              void run(centsToDecimal(cents), current ? copy.savedUpdated : copy.savedSet);
          }}
        />
      </View>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: font.bold },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.s,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headBtn: { minWidth: 72, minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.s },
  content: { padding: space.m, gap: space.m },
  footer: {
    padding: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
