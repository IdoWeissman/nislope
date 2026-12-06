import { describe, expect, it } from 'vitest';
import { MAX_FONT_SCALE, scaledWidth } from './textScale';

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
