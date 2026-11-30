import { Platform, TextStyle, ViewStyle } from 'react-native';

/**
 * IAC Campus design tokens.
 *
 * Identity, taken from the official site (iac.edu.pk): IAC Navy `#12123B` (the site's page,
 * navigation and footer colour on every page) with IAC Orange `#FF6600` (its links, hover and
 * highlight colour), on light `#F8F9FA`. Set in Roboto, the face the site loads, in heavy weights
 * for headlines. Corners are sharp and editorial, as on the site's buttons.
 *
 * Everything visual (colours, spacing, radius, type, elevation) lives here so the whole app can be
 * re-skinned from one place. Screens must never hard-code colours.
 */

/** Raw brand palette. Use the semantic `Colors` below inside components. */
export const PALETTE = {
  /** IAC Navy: from the site's background, nav and footer. */
  ink: '#12123B',
  /** IAC Orange: from the site's accent colour. */
  orange: '#FF6600',
  paper: '#F8F9FA',
  white: '#FFFFFF',
  sage: '#ECEDF4',
  slate: '#5B5D7A',
  line: '#E3E4EC',
  /** Category accents: muted, so they sit beside navy and orange without shouting. */
  coral: '#EE5A45',
  sky: '#6FA8E8',
  lavender: '#A58AE6',
  yellow: '#F5B83D',
} as const;

export const BRAND = {
  primary: PALETTE.orange,
  ink: PALETTE.ink,
};

export interface Colors {
  background: string;
  surface: string;
  /** Muted sage fill: inputs, chips, quiet buttons. */
  surfaceAlt: string;
  /** Premium dark surface (feature cards). */
  inverse: string;
  onInverse: string;
  /** Secondary text on `inverse` surfaces (descriptions, meta lines). */
  onInverseMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  /** Campus Green: signature colour for primary actions and highlights. */
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  /** Text/icons placed on `primary`. */
  onPrimary: string;
  /** The signed-in student's university colour (logo tile, small identity accents only). */
  university: string;
  onUniversity: string;
  /** Category colours. */
  coral: string;
  sky: string;
  lavender: string;
  yellow: string;
  /** Text on category colours (always dark ink for contrast). */
  onCategory: string;
  /** Darker variants of lavender / coral that stay readable as small text on paper or white. */
  lavenderText: string;
  coralText: string;
  accent: string;
  accentSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  overlay: string;
  shadow: string;
}

export const lightColors: Colors = {
  background: PALETTE.paper,
  surface: PALETTE.white,
  surfaceAlt: PALETTE.sage,
  inverse: PALETTE.ink,
  onInverse: '#F5F5F5',
  onInverseMuted: 'rgba(245,245,245,0.72)',
  border: PALETTE.line,
  text: PALETTE.ink,
  textSecondary: PALETTE.slate,
  textTertiary: '#6C6E8A',
  primary: PALETTE.orange,
  primaryPressed: '#E65C00',
  primarySoft: '#FFEBDD',
  onPrimary: PALETTE.ink,
  university: PALETTE.orange,
  onUniversity: PALETTE.ink,
  coral: PALETTE.coral,
  sky: PALETTE.sky,
  lavender: PALETTE.lavender,
  yellow: PALETTE.yellow,
  onCategory: PALETTE.ink,
  lavenderText: '#6B4FC4',
  coralText: '#C0432F',
  accent: PALETTE.orange,
  accentSoft: '#FFEBDD',
  success: '#17744A',
  successSoft: '#DDF1E7',
  warning: '#8A5400',
  warningSoft: '#FBEFD0',
  danger: '#C8283D',
  dangerSoft: '#FBE3E6',
  info: '#245C99',
  infoSoft: '#E1ECF8',
  overlay: 'rgba(18,18,59,0.55)',
  shadow: '#12123B',
};

/** Dark: IAC Navy as the surface, a deeper navy behind it. Not an inversion of the light theme. */
export const darkColors: Colors = {
  background: '#0A0A28',
  surface: '#12123B',
  surfaceAlt: '#1C1C50',
  inverse: '#05051A',
  onInverse: '#F5F5F8',
  onInverseMuted: 'rgba(245,245,248,0.72)',
  border: '#2A2A62',
  text: '#F5F5F8',
  textSecondary: '#A9ABC9',
  textTertiary: '#868AB5',
  primary: PALETTE.orange,
  primaryPressed: '#E65C00',
  primarySoft: '#3A2112',
  onPrimary: PALETTE.ink,
  university: PALETTE.orange,
  onUniversity: PALETTE.ink,
  coral: PALETTE.coral,
  sky: PALETTE.sky,
  lavender: PALETTE.lavender,
  yellow: PALETTE.yellow,
  onCategory: PALETTE.ink,
  lavenderText: PALETTE.lavender,
  coralText: '#FF8A78',
  accent: PALETTE.orange,
  accentSoft: '#3A2112',
  success: '#5BD08A',
  successSoft: '#12301F',
  warning: '#F5B83D',
  warningSoft: '#33290F',
  danger: '#FF7B8A',
  dangerSoft: '#3A1A24',
  info: '#7FB2F0',
  infoSoft: '#14284A',
  overlay: 'rgba(0,0,10,0.68)',
  shadow: '#000000',
};
/** 4-point scale. */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  huge: 48,
} as const;

/** Control sizes shared by buttons, fields, chips and icons, so every screen lines up. */
export const sizes = {
  button: { sm: 36, md: 44, lg: 52 },
  field: 52,
  chip: 36,
  icon: { sm: 16, md: 20, lg: 24 },
  tabIcon: 22,
} as const;

/** Horizontal page padding. */
export const GUTTER = 20;

/** Sharp and editorial, like the buttons on iac.edu.pk. Only avatars and dots are fully round. */
export const radius = {
  sm: 4,
  md: 6,
  lg: 8,
  xl: 8,
  xxl: 12,
  pill: 999,
} as const;

/**
 * Roboto (the face iac.edu.pk loads), one file per weight; Android picks the file by family name.
 * Roboto has no SemiBold file, so `semibold` uses Bold. `extrabold` is Roboto Black, our stand-in
 * for the site's Helvetica Neue Heavy headlines.
 */
export const fonts = {
  regular: 'Roboto_400Regular',
  medium: 'Roboto_500Medium',
  semibold: 'Roboto_700Bold',
  bold: 'Roboto_700Bold',
  extrabold: 'Roboto_900Black',
} as const;

type TypeStyle = Pick<TextStyle, 'fontSize' | 'lineHeight' | 'fontFamily' | 'letterSpacing'>;

/**
 * Type scale. Never combine `fontWeight` with these: the weight is baked into the
 * font family, so adding `fontWeight` would trigger fake bolding on Android.
 */
export const typography = {
  /** Oversized editorial numerals (event dates). */
  numeral: { fontFamily: fonts.extrabold, fontSize: 48, lineHeight: 48, letterSpacing: -1.5 },
  /** Hero headlines, 34-42. */
  display: { fontFamily: fonts.extrabold, fontSize: 40, lineHeight: 44, letterSpacing: -1.2 },
  hero: { fontFamily: fonts.extrabold, fontSize: 34, lineHeight: 38, letterSpacing: -0.9 },
  /** Screen titles, 26-32. */
  title1: { fontFamily: fonts.extrabold, fontSize: 30, lineHeight: 35, letterSpacing: -0.7 },
  /** Section titles, 20-24. */
  title2: { fontFamily: fonts.extrabold, fontSize: 22, lineHeight: 27, letterSpacing: -0.4 },
  /** Card headings, 16-19. */
  title3: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  /** Body, 14-16. */
  bodyLg: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22 },
  /** Secondary text, 12-14. */
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  smallStrong: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
  /** Labels, 10-12. */
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  overline: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, letterSpacing: 1.6 },
  button: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, letterSpacing: 0.2 },
} satisfies Record<string, TypeStyle>;

export type TypographyVariant = keyof typeof typography;

export type ElevationLevel = 0 | 1 | 2 | 3;

/** Cross-platform soft shadow. Used sparingly: surfaces are separated by borders instead. */
export function elevation(level: ElevationLevel, color: string, isDark: boolean): ViewStyle {
  if (level === 0 || isDark) {
    return {};
  }
  const presets = {
    1: { o: 0.05, r: 6, h: 2, e: 1 },
    2: { o: 0.08, r: 12, h: 5, e: 3 },
    3: { o: 0.12, r: 20, h: 10, e: 6 },
  } as const;
  const p = presets[level];
  return Platform.select<ViewStyle>({
    ios: {
      shadowColor: color,
      shadowOpacity: p.o,
      shadowRadius: p.r,
      shadowOffset: { width: 0, height: p.h },
    },
    default: { shadowColor: color, elevation: p.e },
  }) as ViewStyle;
}

/** Height of the bottom tab bar (excluding the safe-area inset). */
export const TAB_BAR_HEIGHT = 64;
/** Space tab screens reserve at the bottom for the tab bar. */
export const TAB_BAR_SPACE = TAB_BAR_HEIGHT + 24;

/** Event / society categories, each with its own colour. */
export type Category = 'Tech' | 'Sports' | 'Cultural' | 'Career' | 'Social';

export function categoryColor(colors: Colors, category: Category): string {
  switch (category) {
    case 'Tech':
      return colors.sky;
    case 'Sports':
      return colors.coral;
    case 'Cultural':
      return colors.lavender;
    case 'Career':
      return colors.yellow;
    case 'Social':
      return PALETTE.orange;
  }
}
