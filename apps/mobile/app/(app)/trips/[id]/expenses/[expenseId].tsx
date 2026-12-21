import { useQuery } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { ExpenseForm } from '../../../../../src/components/ExpenseForm';
import { ErrorBlock, Skeleton } from '../../../../../src/components/States';
import { Text } from '../../../../../src/components/Text';
import { useTrip } from '../../../../../src/lib/trip';
import { colors, font, radius, space, TOUCH } from '../../../../../src/theme/tokens';
import { TripExpensesDocument } from './index';
import { useMessages } from '../../../../../src/lib/language';

/**
 * Edit expense (rules M1–M4 · Edit expense): the expense form, filled in from what was saved. It
 * reads the expense from the Expenses list (usually already loaded), so it opens at once.
 */
export default function EditExpenseScreen() {
  const all = useMessages();
  const m = all.expenses;
  const { trip, viewerId, canEdit, isOwner } = useTrip();
  const { expenseId } = useLocalSearchParams<{ expenseId: string }>();
  const { data, loading, error, refetch } = useQuery(TripExpensesDocument, {
    variables: { id: trip.id },
  });
  // A personal expense is only in Mine (`myExpenses`), never in the group's list.
  const expense = [...(data?.trip?.expenses ?? []), ...(data?.trip?.myExpenses ?? [])].find(
    (e) => e.id === expenseId,
  );
  const mayChange =
    !!expense &&
    (expense.personal
      ? expense.paidBy.id === viewerId
      : canEdit && (isOwner || expense.paidBy.id === viewerId));
  const back = () =>
    router.dismissTo({ pathname: '/trips/[id]/expenses', params: { id: trip.id } });

  if (expense && !expense.isSettlement && mayChange) {
    return <ExpenseForm expense={expense} />;
  }
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" onPress={back} style={styles.headBtn}>
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {all.common.back}
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
          {m.editExpense}
        </Text>
        <View style={styles.headBtn} />
      </View>
      <View style={styles.content}>
        {loading && !data ? (
          <>
            <Skeleton style={{ height: 96, borderRadius: radius.card }} />
            <Skeleton style={{ height: 240, borderRadius: radius.card }} />
          </>
        ) : error || !data?.trip ? (
          <ErrorBlock message={m.app.loadExpenseFailed} onRetry={() => void refetch()} />
        ) : (
          <Text variant="body" color={colors.inkSecondary}>
            {!expense
              ? m.app.wasDeleted
              : expense.isSettlement
                ? m.app.paymentNoEdit
                : m.app.onlyPayerEdit}
          </Text>
        )}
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
  content: { padding: space.m, gap: space.m },
});
