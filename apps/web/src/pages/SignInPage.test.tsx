import { MockedProvider } from '@apollo/client/testing/react';
import type { MockLink } from '@apollo/client/testing';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AuthConfigDocument } from '../gql/graphql';
import { SignInPage } from './SignInPage';

const authConfig = (googleClientId: string | null): MockLink.MockedResponse => ({
  request: { query: AuthConfigDocument },
  result: { data: { authConfig: { __typename: 'AuthConfig', googleClientId } } },
});

const renderPage = (mocks: MockLink.MockedResponse[] = [], mode?: 'signUp') =>
  render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter>
        <SignInPage mode={mode} />
      </MemoryRouter>
    </MockedProvider>,
  );

describe('SignInPage', () => {
  it('renders the form and the demo-account entry (design rule)', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Explore with the demo account' }),
    ).toBeInTheDocument();
  });

  it('offers Continue with Google on sign-in and sign-up when Google sign-in is on', async () => {
    const { unmount } = renderPage([authConfig('client.apps.googleusercontent.com')]);
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeEnabled();
    unmount();

    renderPage([authConfig('client.apps.googleusercontent.com')], 'signUp');
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeEnabled();
  });

  it('hides Continue with Google when it is off', async () => {
    renderPage([authConfig(null)]);
    await screen.findByRole('button', { name: 'Explore with the demo account' });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull();
  });
});
