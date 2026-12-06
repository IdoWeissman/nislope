import { describe, expect, it } from 'vitest';
import { googleErrorMessage } from './googleErrors';

const nativeError = (code: string) => Object.assign(new Error('native'), { code });

describe('googleErrorMessage', () => {
  it('says nothing when the person closes the chooser or taps twice', () => {
    expect(googleErrorMessage(nativeError('12501'))).toBeNull();
    expect(googleErrorMessage(nativeError('ASYNC_OP_IN_PROGRESS'))).toBeNull();
  });

  it('explains phones without Google Play services and offline phones', () => {
    expect(googleErrorMessage(nativeError('PLAY_SERVICES_NOT_AVAILABLE'))).toMatch(
      /Google Play services/,
    );
    expect(googleErrorMessage(nativeError('7'))).toMatch(/Couldn’t reach Google/);
  });

  it('points to email sign-in when this build is not registered with Google', () => {
    expect(googleErrorMessage(nativeError('10'))).toMatch(/isn’t set up for this version/);
  });

  it('falls back to a plain retry message for anything else', () => {
    expect(googleErrorMessage(new Error('boom'))).toBe(
      'Google couldn’t confirm the sign-in. Please try again.',
    );
    expect(googleErrorMessage('weird')).toBe(
      'Google couldn’t confirm the sign-in. Please try again.',
    );
  });
});
