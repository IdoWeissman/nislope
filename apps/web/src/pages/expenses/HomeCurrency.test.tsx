import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { convertDecimal } from '../../lib/money';
import { BudgetCard } from './Budget';
import { inHome } from '../../lib/home';

const ils = { currency: 'ILS', rate: '3.9725' };

describe('amounts in the home currency', () => {
  it('converts signed decimal strings in cents, rounding half up', () => {
    expect(convertDecimal('184.00', '3.9725')).toBe('730.94');
    expect(convertDecimal('-42.09', '3.9725')).toBe('-167.20');
    expect(convertDecimal('nope', '3.9725')).toBeNull();
  });

  it('says "≈" and the home amount, or nothing without a home currency', () => {
    expect(inHome('184.00', ils)).toBe('≈ ₪730.94');
    expect(inHome('-42.09', ils, true)).toBe('≈ −₪167.20');
    expect(inHome('184.00', null)).toBeNull();
  });

  it('shows what is left of the budget, and today, in it too', () => {
    render(
      <BudgetCard
        budget={{
          __typename: 'BudgetStatus',
          total: '2500.00',
          spent: '1000.00',
          remaining: '1500.00',
          daysLeft: 3,
          perDay: '500.00',
          leftToday: '100.00',
        }}
        currency="EUR"
        home={ils}
        canEdit={false}
        onEdit={vi.fn()}
      />,
    );
    expect(screen.getByText(/≈ ₪5,958\.75 left/)).toBeInTheDocument();
    expect(screen.getByText(/≈ ₪397\.25 today/)).toBeInTheDocument();
  });
});
