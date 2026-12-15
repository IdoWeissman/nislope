import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Button } from '../../../../../src/components/Button';
import { Text } from '../../../../../src/components/Text';
import { TextField } from '../../../../../src/components/TextField';
import { useToast } from '../../../../../src/components/Toast';
import { graphql } from '../../../../../src/gql';
import { messageFromError } from '../../../../../src/lib/errors';
import { centsToDecimal, parseCents } from '../../../../../src/lib/shared';
import { useTrip } from '../../../../../src/lib/trip';
import { colors, font, space, TOUCH } from '../../../../../src/theme/tokens';
import { TripExpensesDocument } from './index';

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

const COPY = {
  group: {
    set: 'Set a budget',
    change: 'Change the budget',
    hint: (c: string) =>
      `For the whole group, in ${c}. Expenses in other currencies count at their converted amount.`,
    remove: 'Remove budget',
    saved: { set: 'Budget set.', updated: 'Budget updated.', removed: 'Budget removed.' },
  },
  personal: {
    set: 'Set my budget',
    change: 'Change my budget',
    hint: (c: string) =>
      `Just for you, in ${c}. Your personal expenses and your share of shared ones count against it; nobody else sees it.`,
    remove: 'Remove budget',
    saved: {
      set: 'Your budget is set.',
      updated: 'Your budget is updated.',
      removed: 'Your budget is removed.',
    },
  },
};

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
  const copy = COPY[personal ? 'personal' : 'group'];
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
      toast(messageFromError(err, "Couldn't save the budget. Please try again."), 'error');
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.head}>
        <Pressable accessibilityRole="button" onPress={back} style={styles.headBtn}>
          <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
            Cancel
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
          {current ? copy.change : copy.set}
        </Text>
        <View style={styles.headBtn} />
      </View>
      <View style={styles.content}>
        <TextField
          testID="budget-amount"
          label={`Budget (${trip.currency})`}
          value={shown}
          onChangeText={(v) => setValue(v.replace(',', '.'))}
          keyboardType="decimal-pad"
          placeholder="2500"
          autoFocus
          error={tried && invalid ? 'Enter an amount like 2500.' : null}
        />
        <Text variant="meta" color={colors.inkSecondary}>
          {copy.hint(trip.currency)}
        </Text>
        {current && (
          <Button
            variant="secondary"
            label={copy.remove}
            disabled={loading}
            onPress={() => void run(null, copy.saved.removed)}
            style={{ alignSelf: 'flex-start' }}
          />
        )}
      </View>
      <View style={styles.footer}>
        <Button
          label={loading ? 'Saving…' : 'Save budget'}
          busy={loading}
          onPress={() => {
            setTried(true);
            if (!invalid)
              void run(centsToDecimal(cents), current ? copy.saved.updated : copy.saved.set);
          }}
        />
      </View>
    </KeyboardAvoidingView>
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
  content: { flex: 1, padding: space.m, gap: space.m },
  footer: {
    padding: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
