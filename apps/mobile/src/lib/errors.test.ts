import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./config', () => ({ API_URL: 'http://api.test' }));
const { codeFromError, messageFromError } = await import('./errors');

const serverError = (code: string, message: string) =>
  new CombinedGraphQLErrors({ errors: [{ message, extensions: { code } }] });

describe('messageFromError', () => {
  it("shows the server's message for a user error", () => {
    expect(messageFromError(serverError('BAD_USER_INPUT', 'Email or password is incorrect.'))).toBe(
      'Email or password is incorrect.',
    );
  });

  it("shows the server's message when Google sign-in fails", () => {
    expect(
      messageFromError(
        serverError(
          'GOOGLE_SIGN_IN_FAILED',
          'Google couldn’t confirm the sign-in. Please try again.',
        ),
      ),
    ).toBe('Google couldn’t confirm the sign-in. Please try again.');
    expect(
      messageFromError(
        serverError('GOOGLE_UNAVAILABLE', "Sign in with Google isn't available right now."),
      ),
    ).toBe("Sign in with Google isn't available right now.");
  });

  it("shows the server's message when the email already has an account", () => {
    const err = serverError('ACCOUNT_EXISTS', 'An account with this email already exists.');
    expect(messageFromError(err)).toBe('An account with this email already exists.');
    expect(codeFromError(err)).toBe('ACCOUNT_EXISTS');
    expect(codeFromError(new TypeError('Network request failed'))).toBeNull();
  });

  it("shows the server's message for password reset errors", () => {
    for (const [code, message] of [
      ['ACCOUNT_NOT_FOUND', 'No account found for that email.'],
      ['RATE_LIMITED', "We've already sent a reset link to this address."],
      ['EMAIL_UNAVAILABLE', "Password reset isn't available right now. Please try again later."],
      ['INVALID_RESET_LINK', 'This link has expired or was already used.'],
    ]) {
      expect(messageFromError(serverError(code!, message!))).toBe(message);
    }
  });

  it('falls back for other server errors and for network errors', () => {
    const fallback = "Couldn't reach Nislope. Check your connection and try again.";
    expect(messageFromError(serverError('INTERNAL_SERVER_ERROR', 'stack trace'))).toBe(fallback);
    expect(messageFromError(new TypeError('Network request failed'))).toBe(fallback);
    expect(messageFromError(new Error('x'), 'Custom.')).toBe('Custom.');
  });
});
