import { graphql } from '../gql';

/**
 * Adds an expense: the expense form's save and every filing of a captured payment (filing.ts).
 * Plain TypeScript, so the background tasks can file without loading the form.
 */
export const NewExpenseDocument = graphql(`
  mutation NewExpense($input: AddExpenseInput!) {
    addExpense(input: $input) {
      id
    }
  }
`);
