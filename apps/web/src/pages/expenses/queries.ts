import { graphql } from '../../gql';
import type { ExpensesQuery } from '../../gql/graphql';

export const ExpensesDocument = graphql(`
  query Expenses($id: ID!) {
    me {
      id
      homeCurrency
    }
    trip(id: $id) {
      id
      currency
      budget
      categories {
        id
        name
        icon
        color
        expenseCount
        personalCount
      }
      homeRate {
        currency
        rate
        date
      }
      expenseSummary {
        total
        viewerPaid
        viewerBalance
        expenseCount
        budget {
          total
          spent
          remaining
          daysLeft
          perDay
          leftToday
        }
        stats {
          ...SpendingStatsFields
        }
      }
      expenses {
        ...ExpenseRowFields
      }
      myExpenses {
        ...ExpenseRowFields
      }
      mySpending {
        personal
        groupShare
        total
        budget {
          total
          spent
          remaining
          daysLeft
          perDay
          leftToday
        }
        stats {
          ...SpendingStatsFields
        }
      }
      balances {
        amount
        user {
          id
          name
        }
      }
      settlements {
        amount
        from {
          id
          name
        }
        to {
          id
          name
        }
      }
    }
  }

  fragment SpendingStatsFields on SpendingStats {
    total
    leftOut
    byCategory {
      category
      amount
      percent
    }
    byDay {
      day
      counted
      leftOut
    }
    before {
      counted
      leftOut
    }
    after {
      counted
      leftOut
    }
    budgetPerDay
    averagePerDay
    notInAverage {
      beforeTrip
      laterDays
      afterTrip
    }
    today
  }

  fragment ExpenseRowFields on Expense {
    id
    description
    category
    amount
    currency
    exchangeRate
    tripAmount
    homeAmount
    splitMethod
    spentAt
    viewerShare
    isSettlement
    personal
    excludeFromBudget
    paidBy {
      id
      name
    }
    splits {
      amount
      percent
      user {
        id
        name
      }
    }
  }
`);

export const AddExpenseDocument = graphql(`
  mutation AddExpense($input: AddExpenseInput!) {
    addExpense(input: $input) {
      id
    }
  }
`);

export const UpdateExpenseDocument = graphql(`
  mutation UpdateExpense($input: UpdateExpenseInput!) {
    updateExpense(input: $input) {
      id
    }
  }
`);

export const AddTripCategoryDocument = graphql(`
  mutation AddTripCategory($input: AddTripCategoryInput!) {
    addTripCategory(input: $input) {
      id
      name
      icon
      color
      expenseCount
      personalCount
    }
  }
`);

export const UpdateTripCategoryDocument = graphql(`
  mutation UpdateTripCategory($input: UpdateTripCategoryInput!) {
    updateTripCategory(input: $input) {
      id
      name
      icon
      color
      expenseCount
      personalCount
    }
  }
`);

export const DeleteTripCategoryDocument = graphql(`
  mutation DeleteTripCategory($id: ID!, $moveTo: String) {
    deleteTripCategory(id: $id, moveTo: $moveTo)
  }
`);

export const SetHomeCurrencyDocument = graphql(`
  mutation SetHomeCurrency($currency: String) {
    setHomeCurrency(currency: $currency) {
      id
      homeCurrency
    }
  }
`);

export const SetTripBudgetDocument = graphql(`
  mutation SetTripBudget($tripId: ID!, $budget: String) {
    setTripBudget(tripId: $tripId, budget: $budget) {
      id
      budget
    }
  }
`);

export const SetMyBudgetDocument = graphql(`
  mutation SetMyBudget($tripId: ID!, $budget: String) {
    setMyBudget(tripId: $tripId, budget: $budget) {
      id
      mySpending {
        total
        budget {
          total
        }
      }
    }
  }
`);

/** The day's reference rate into the trip's currency (null when none is published). */
export const ExchangeRateDocument = graphql(`
  query ExchangeRate($tripId: ID!, $currency: String!, $date: Date) {
    exchangeRate(tripId: $tripId, currency: $currency, date: $date) {
      rate
      date
    }
  }
`);

export const DeleteExpenseDocument = graphql(`
  mutation DeleteExpense($id: ID!) {
    deleteExpense(id: $id)
  }
`);

export type ExpensesTrip = NonNullable<ExpensesQuery['trip']>;
export type ExpenseRow = ExpensesTrip['expenses'][number];
