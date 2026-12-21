import { MockedProvider } from '@apollo/client/testing/react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { MemoryRouter } from 'react-router';
import { beforeAll, describe, expect, it } from 'vitest';
import { applyLanguage } from '../../lib/language';
import { SettingsQuery, UpdateProfileDocument } from './queries';
import { SettingsPage } from './SettingsPage';

const me = (email: string) => ({
  __typename: 'User' as const,
  id: 'u1',
  name: 'Shir',
  email,
  signInMethods: ['PASSWORD' as const],
  homeCurrency: 'ILS',
  language: null,
});

function renderWith(mocks: object[]) {
  render(
    <MockedProvider mocks={mocks as never}>
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    </MockedProvider>,
  );
}

describe('Settings', () => {
  beforeAll(() => {
    // Radix Select needs these, which jsdom lacks.
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.releasePointerCapture ??= () => {};
    Element.prototype.scrollIntoView ??= () => {};
  });
  it('saves a new name with the currency, then has nothing left to save', async () => {
    renderWith([
      { request: { query: SettingsQuery }, result: { data: { me: me('shir@example.com') } } },
      {
        request: {
          query: UpdateProfileDocument,
          variables: { input: { name: 'Shir Levi', homeCurrency: 'ILS', language: null } },
        },
        result: {
          data: {
            updateProfile: {
              __typename: 'User',
              id: 'u1',
              name: 'Shir Levi',
              homeCurrency: 'ILS',
              language: null,
            },
          },
        },
      },
    ]);
    const name = await screen.findByLabelText('Name');
    const save = screen.getByRole('button', { name: 'Save changes' });
    expect(save).toBeDisabled();
    expect(screen.getByText('Signs in with password.')).toBeInTheDocument();

    fireEvent.change(name, { target: { value: '  Shir Levi ' } });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    expect(await screen.findByDisplayValue('Shir Levi')).toBeInTheDocument();
    await screen.findByRole('button', { name: 'Save changes' });
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('asks for a name instead of saving an empty one', async () => {
    renderWith([
      { request: { query: SettingsQuery }, result: { data: { me: me('shir@example.com') } } },
    ]);
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter your name.')).toBeInTheDocument();
  });

  it('keeps the shared Demo account’s name as it is', async () => {
    renderWith([
      { request: { query: SettingsQuery }, result: { data: { me: me('demo@nislope.app') } } },
    ]);
    expect(await screen.findByLabelText('Name')).toBeDisabled();
    expect(screen.getByText(/its name can’t be changed/)).toBeInTheDocument();
  });

  it('switches the whole page to Hebrew, right to left, once Hebrew is saved', async () => {
    renderWith([
      { request: { query: SettingsQuery }, result: { data: { me: me('shir@example.com') } } },
      {
        request: {
          query: UpdateProfileDocument,
          variables: { input: { name: 'Shir', homeCurrency: 'ILS', language: 'HE' } },
        },
        result: {
          data: {
            updateProfile: {
              __typename: 'User',
              id: 'u1',
              name: 'Shir',
              homeCurrency: 'ILS',
              language: 'HE',
            },
          },
        },
      },
    ]);
    fireEvent.keyDown(await screen.findByRole('combobox', { name: 'Language' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('option', { name: 'עברית' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('heading', { name: 'הגדרות' })).toBeInTheDocument();
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('he');
    expect(screen.getByRole('button', { name: 'שמירת השינויים' })).toBeDisabled();
    act(() => applyLanguage(null));
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('says when the settings could not load, with Try again', async () => {
    renderWith([
      { request: { query: SettingsQuery }, result: { errors: [new GraphQLError('x')] } },
    ]);
    expect(await screen.findByText("We couldn't load your settings.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
