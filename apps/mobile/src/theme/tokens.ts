/**
 * Design tokens — the "Platform" world, mirrored from apps/web/src/styles.css (rules §1.1).
 * Never add a colour, size or radius here that isn't in styles.css and docs/design-rules.md first:
 * tokens.test.ts fails the build when the two drift apart.
 */
export const colors = {
  bg: '#f2f4f8',
  surface: '#ffffff',
  surfaceMuted: '#e9edf3',
  surfaceColumn: '#edf0f5',
  border: '#dce1ea',
  borderInput: '#c3cad6',
  ink: '#111418',
  inkSecondary: '#3a4150',
  inkMuted: '#5a6272',
  sign: '#0b2a6f',
  signRaised: '#163c8c',
  signInkSoft: '#b9c6e4',
  railPlan: '#5b8cf0',
  railBook: '#7fd0f0',
  railVote: '#b49cf5',
  railMoney: '#5fd3a3',
  signal: '#ffc917',
  signalTint: '#fff1c2',
  signalInk: '#7a5300',
  accent: '#1f5fd1',
  accentHover: '#194fb0',
  accentStrong: '#163c8c',
  accentTint: '#e3ecff',
  accentDeep: '#0b2a6f',
  accentInkSoft: '#33456f',
  accentTintBorder: '#c3d4fa',
  vote: '#6b3fd4',
  voteTint: '#eee6ff',
  money: '#0b7a54',
  moneyTint: '#e1f4ea',
  tintBlue: '#e3ecff',
  tintOrange: '#fdeee6',
  live: '#3ddc97',
  negative: '#d23a1e',
  negativeInk: '#b8311a',
  attention: '#fde2da',
  attentionInk: '#9e2a12',
  memberTeal: '#d3f0e3',
  memberTealInk: '#0b6446',
  memberOrange: '#fde2da',
  memberOrangeInk: '#9e2a12',
  memberBlue: '#dce6fc',
  memberBlueInk: '#163c8c',
  memberPurple: '#eee6ff',
  memberPurpleInk: '#5230a8',
  memberAmber: '#fff1c2',
  memberAmberInk: '#7a5300',
  catOrange: '#a8480c',
  catOrangeTint: '#fde8d8',
  catPink: '#b02668',
  catPinkTint: '#fce3ee',
  catPlum: '#83309a',
  catPlumTint: '#f5e4f8',
  catIndigo: '#4a49b8',
  catIndigoTint: '#e7e7fb',
  catCyan: '#0a6a86',
  catCyanTint: '#d8f0f6',
  catOlive: '#5a6810',
  catOliveTint: '#edf1d3',
  catBrown: '#7a4b2a',
  catBrownTint: '#f1e6dc',
  catSlate: '#4a586b',
  catSlateTint: '#e4e9f0',
} as const;

/** Font sizes in px (rules §1.2). */
export const text = {
  board: 56,
  boardSm: 44,
  display: 48,
  count: 36,
  headline: 34,
  headlineSm: 26,
  timetable: 22,
  numeral: 28,
  cardTitle: 17,
  meta: 13,
  body: 15,
} as const;

/** Text sizes from the rules' scale below the display tokens (§1.2): labels, UI text, titles. */
export const scale = { label: 12, ui: 14, title: 17 } as const;

/** Line heights in px for the two text sizes that set one (meta 1.45, body 1.5). */
export const lineHeight = { meta: Math.round(13 * 1.45), body: Math.round(15 * 1.5) } as const;

export const radius = {
  chip: 4,
  control: 8,
  card: 12,
} as const;

/** Motion (rules §1.8). `slide`: a segmented control's highlight moving to the chosen segment, a switch's knob, and a sheet rising. */
export const motion = {
  slide: { duration: 200, easing: [0.2, 0.8, 0.2, 1] },
} as const;

/** Archivo, loaded in app/_layout.tsx. Native text can't use a variable font's width axis. */
export const font = {
  regular: 'Archivo_400Regular',
  medium: 'Archivo_500Medium',
  semibold: 'Archivo_600SemiBold',
  bold: 'Archivo_700Bold',
  extrabold: 'Archivo_800ExtraBold',
} as const;

/** The 8px grid (§1.3); 4 only inside dense controls. */
export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 32 } as const;

/** The smallest touch target (§1.6). */
export const TOUCH = 44;

/** The member avatar palette, in the order the web assigns it. */
export const memberPalette = [
  { bg: colors.memberTeal, ink: colors.memberTealInk },
  { bg: colors.memberOrange, ink: colors.memberOrangeInk },
  { bg: colors.memberBlue, ink: colors.memberBlueInk },
  { bg: colors.memberPurple, ink: colors.memberPurpleInk },
  { bg: colors.memberAmber, ink: colors.memberAmberInk },
] as const;
