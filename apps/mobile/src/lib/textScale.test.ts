import { describe, expect, it } from 'vitest';
import { faceSize, isLargeText, MAX_FONT_SCALE, scaledWidth } from './textScale';

describe('scaledWidth', () => {
  it('keeps the width at the default font size', () => {
    expect(scaledWidth(64, 1)).toBe(64);
  });

  it('grows with a larger font size', () => {
    expect(scaledWidth(64, 1.3)).toBe(84);
  });

  it('stops growing where Text stops growing', () => {
    expect(scaledWidth(64, 2)).toBe(scaledWidth(64, MAX_FONT_SCALE));
    expect(scaledWidth(64, MAX_FONT_SCALE)).toBe(103);
  });

  it('never shrinks below the base width with a smaller font size', () => {
    expect(scaledWidth(64, 0.85)).toBe(64);
  });
});

describe('isLargeText', () => {
  it('is off at and around the default font size', () => {
    expect(isLargeText(1)).toBe(false);
    expect(isLargeText(1.3)).toBe(false);
  });

  it('is on at the larger font sizes', () => {
    expect(isLargeText(1.5)).toBe(true);
    expect(isLargeText(MAX_FONT_SCALE)).toBe(true);
  });
});

describe('faceSize', () => {
  it('grows only a circle too small for its initial', () => {
    expect(faceSize(24, 1)).toBe(24);
    expect(faceSize(24, 1.6)).toBe(34);
    expect(faceSize(40, 1.6)).toBe(40);
  });
});
