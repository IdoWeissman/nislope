import { MockedProvider } from '@apollo/client/testing/react';
import type { MockLink } from '@apollo/client/testing';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { MeDocument, SignInDocument, SignInWithGoogleDocument } from '../gql/graphql';
import { SignInPage } from './SignInPage';

// Google's popup is replaced: it "returns" a one-time code at once.
vi.mock('../lib/google', () => ({
  GoogleCancelled: class extends Error {},
  useGoogleSignIn: () => ({
    clientId: 'client.apps.googleusercontent.com',
    loading: false,
    preload: () => {},
    requestCode: () => Promise.resolve('one-time-code'),
  }),
}));

const EMAIL = 'shir@example.com';
const user = { __typename: 'User', id: 'u1', name: 'Shir', email: EMAIL };

describe('SignInPage · linking Google to an account with a password', () => {
  it('asks for that account’s password once, then signs in with the link token', async () => {
    const signedIn = vi.fn(() => ({ data: { signIn: { __typename: 'AuthPayload', user } } }));
    const mocks: MockLink.MockedResponse[] = [
      {
        request: {
          query: SignInWithGoogleDocument,
          variables: { input: { code: 'one-time-code' } },
        },
        result: {
          data: {
            signInWithGoogle: {
              __typename: 'GoogleSignIn',
              user: null,
              link: { __typename: 'GoogleLinkRequired', email: EMAIL, linkToken: 'link-123' },
            },
          },
        },
      },
      {
        request: {
          query: SignInDocument,
          variables: {
            input: { email: EMAIL, password: 'my-password', googleLinkToken: 'link-123' },
          },
        },
        result: signedIn,
      },
      {
        request: { query: MeDocument },
        result: { data: { me: { ...user, signInMethods: ['PASSWORD', 'GOOGLE'] } } },
        maxUsageCount: 3,
      },
    ];
    render(
      <MockedProvider mocks={mocks}>
        <MemoryRouter>
          <SignInPage mode="signUp" />
        </MemoryRouter>
      </MockedProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(await screen.findByRole('heading', { name: 'Link your Google account' })).toBeVisible();
    expect(screen.getByLabelText('Email')).toHaveValue(EMAIL);
    expect(screen.getByLabelText('Email')).toHaveAttribute('readonly');
    // Only this account's sign-in is offered: no Google, demo or sign-up shortcuts.
    expect(screen.queryByRole('button', { name: 'Explore with the demo account' })).toBeNull();
    expect(screen.queryByLabelText('Name')).toBeNull();

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'my-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in and link Google' }));
    await waitFor(() => expect(signedIn).toHaveBeenCalled());
  });
});
