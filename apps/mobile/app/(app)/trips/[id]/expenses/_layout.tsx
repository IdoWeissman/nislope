import { Stack } from 'expo-router';
import { colors } from '../../../../../src/theme/tokens';

/** Expenses is a stack inside its tab: the list, and Add expense over it. */
export default function ExpensesLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
  );
}
