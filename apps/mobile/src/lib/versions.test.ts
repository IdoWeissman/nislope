import { describe, expect, it } from 'vitest';
import { compareVersions, updateState } from './versions';

describe('compareVersions', () => {
  it('compares each part as a number', () => {
    expect(compareVersions('0.4.0', '0.5.0')).toBeLessThan(0);
    expect(compareVersions('0.10.0', '0.9.3')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '0.99.99')).toBeGreaterThan(0);
    expect(compareVersions('0.4.1', '0.4.1')).toBe(0);
  });

  it('treats anything that is not a version as the same', () => {
    expect(compareVersions('0.4.0', 'soon')).toBe(0);
    expect(compareVersions('', '0.5.0')).toBe(0);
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

  it('says nothing when up to date, ahead, or when nothing is announced', () => {
    expect(updateState('0.5.0', { latest: '0.5.0', minimum: '0.5.0' })).toBe('current');
    expect(updateState('0.6.0', { latest: '0.5.0', minimum: null })).toBe('current');
    expect(updateState('0.4.0', { latest: null, minimum: null })).toBe('current');
    expect(updateState('0.4.0', undefined)).toBe('current');
  });
});
