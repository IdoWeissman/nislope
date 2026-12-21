import type { ComponentRef, Ref } from 'react';
import { Text as RNText, StyleSheet, type TextProps, type TextStyle } from 'react-native';
import { useLocale } from '../lib/language';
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

/** Archivo's static faces and the weight each stands for. */
const WEIGHTS: Record<string, TextStyle['fontWeight']> = {
  [font.regular]: '400',
  [font.medium]: '500',
  [font.semibold]: '600',
  [font.bold]: '700',
  [font.extrabold]: '800',
};

/**
 * Archivo has no Hebrew letters (rules §1.8): Hebrew text uses the phone's own font at the same
 * weight, without Archivo's tight tracking.
 */
export function hebrewFace(style: TextStyle): TextStyle {
  const weight = style.fontFamily ? WEIGHTS[style.fontFamily] : undefined;
  if (!weight) return style;
  return { ...style, fontFamily: undefined, fontWeight: weight, letterSpacing: 0 };
}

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
  const hebrew = useLocale() === 'he';
  const styles = [VARIANTS[variant], { color, fontVariant: ['tabular-nums'] as const }, style];
  return (
    <RNText
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...props}
      style={hebrew ? hebrewFace(StyleSheet.flatten(styles) ?? {}) : styles}
    />
  );
}
