import { describe, expect, it } from 'vitest';
import { isOlder, updateState } from './versions';

describe('isOlder', () => {
  it('compares each part as a number', () => {
    expect(isOlder('0.4.0', '0.5.0')).toBe(true);
    expect(isOlder('0.9.3', '0.10.0')).toBe(true);
    expect(isOlder('0.10.0', '0.9.3')).toBe(false);
    expect(isOlder('1.0.0', '0.99.99')).toBe(false);
    expect(isOlder('0.4.1', '0.4.1')).toBe(false);
  });

  it('never calls an unreadable version older', () => {
    expect(isOlder('0.4.0', 'soon')).toBe(false);
    expect(isOlder('', '0.5.0')).toBe(false);
  });
});

describe('updateState', () => {
  it('asks for the update below the minimum, even when a newer one is also out', () => {
    expect(updateState('0.3.0', { latest: '0.5.0', minimum: '0.4.0' })).toBe('required');
  });

  it('offers the update below the latest release', () => {
    expect(updateState('0.4.0', { latest: '0.5.0', minimum: '0.3.0' })).toBe('available');
    expect(updateState('0.4.0', { latest: '0.4.1', minimum: null })).toBe('available');
  });

  it('offers what Google Play has, even when the server announces nothing', () => {
    expect(updateState('0.7.0', { latest: null, minimum: null }, 24)).toBe('available');
    expect(updateState('0.7.0', undefined, 24)).toBe('available');
    expect(updateState('0.7.0', { latest: null, minimum: '0.8.0' }, 24)).toBe('required');
  });

  it('says nothing when up to date, ahead, or when nothing is announced', () => {
    expect(updateState('0.5.0', { latest: '0.5.0', minimum: '0.5.0' })).toBe('current');
    expect(updateState('0.6.0', { latest: '0.5.0', minimum: null })).toBe('current');
    expect(updateState('0.4.0', { latest: null, minimum: null })).toBe('current');
    expect(updateState('0.4.0', undefined)).toBe('current');
  });
});
