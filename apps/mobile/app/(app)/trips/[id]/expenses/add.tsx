import { useLocalSearchParams } from 'expo-router';
import { ExpenseForm } from '../../../../../src/components/ExpenseForm';

/**
 * Add expense (rules M1–M4 · Add expense): the shared expense form, empty. `?personal=1` (from
 * the Mine tab) starts it on Personal.
 */
export default function AddExpenseScreen() {
  const { personal } = useLocalSearchParams<{ personal?: string }>();
  return <ExpenseForm startPersonal={personal === '1'} />;
}
