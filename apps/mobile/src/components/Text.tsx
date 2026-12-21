import type { ComponentRef, Ref } from 'react';
import { Text as RNText, type TextProps } from 'react-native';
import { MAX_FONT_SCALE } from '../lib/textScale';
import { colors, font, lineHeight, scale, text } from '../theme/tokens';

/**
 * The type scale (rules §1.2). Headings are weight 800 with -0.02em tracking at 22px+; every
 * variant uses tabular figures so times and amounts line up like a printed timetable.
 */
const VARIANTS = {
  board: { fontFamily: font.extrabold, fontSize: text.boardSm, letterSpacing: -0.9 },
  count: { fontFamily: font.extrabold, fontSize: text.count, letterSpacing: -0.7 },
  headline: { fontFamily: font.extrabold, fontSize: text.headlineSm, letterSpacing: -0.5 },
  timetable: { fontFamily: font.bold, fontSize: text.timetable, letterSpacing: -0.4 },
  title: { fontFamily: font.bold, fontSize: scale.title },
  body: { fontFamily: font.regular, fontSize: text.body, lineHeight: lineHeight.body },
  strong: { fontFamily: font.bold, fontSize: text.body, lineHeight: lineHeight.body },
  ui: { fontFamily: font.medium, fontSize: scale.ui },
  meta: { fontFamily: font.medium, fontSize: text.meta, lineHeight: lineHeight.meta },
  label: { fontFamily: font.bold, fontSize: scale.label, letterSpacing: 0.6 },
} as const;

export type TextVariant = keyof typeof VARIANTS;

export function Text({
  variant = 'body',
  color = colors.ink,
  style,
  ...props
}: TextProps & {
  variant?: TextVariant;
  color?: string;
  ref?: Ref<ComponentRef<typeof RNText>>;
}) {
  return (
    <RNText
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...props}
      style={[VARIANTS[variant], { color, fontVariant: ['tabular-nums'] }, style]}
    />
  );
}
