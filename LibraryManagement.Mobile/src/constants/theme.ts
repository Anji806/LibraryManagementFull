import '@/global.css';

import { Platform, type ViewStyle } from 'react-native';

// The brand colours used outside the light/dark theme (on covers, share cards, the reader's fixed panels).
export const Palette = {
  ink: '#1B2A22',
  cream: '#F7F3EA',
  white: '#FFFFFF',
  forest: '#1F4D3A',
  gold: '#C8963E',
  danger: '#B4452F',
} as const;

// Greenleaf design system: forest green on warm cream, with a soft gold accent.
export const Colors = {
  light: {
    text: '#16402F', // a richer forest green than the near-black ink
    textSecondary: '#52705F',
    background: Palette.cream,
    backgroundElement: Palette.white, // cards and surfaces
    backgroundSelected: '#EFE9DB', // muted fills, placeholders
    border: '#E6E0D0',
    skeleton: '#EBE5D5', // loading placeholders: a warm neutral just off the cream background
    skeletonHighlight: 'rgba(255,255,255,0.75)',
    primary: Palette.forest,
    primarySoft: '#E1ECE4',
    onPrimary: Palette.white,
    accent: Palette.gold,
    danger: Palette.danger,
    success: '#2E7D5B',
    warning: '#B7791F',
  },
  dark: {
    text: '#FFFBF0',
    textSecondary: '#C3D3C5',
    background: '#0F1B15',
    backgroundElement: '#17261E',
    backgroundSelected: '#1F3228',
    border: '#27382E',
    skeleton: '#21352A',
    skeletonHighlight: 'rgba(255,255,255,0.07)',
    primary: '#7FC8A0',
    primarySoft: '#1E3A2D',
    onPrimary: '#0F1B15',
    accent: '#E0B565',
    danger: '#F08C78',
    success: '#6FD3A0',
    warning: '#E5B857',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

// Loaded in the root layout. The whole app is set in Cormorant Garamond (an elegant, literary serif); only numbers
// use Times New Roman (below). Cormorant is light and small on the page, so the regular weight is Medium (500) and
// the sizes in ThemedText are a little larger than a typical UI font.
// Each weight is its own family name, which is what React Native needs for custom fonts on Android.
export const Fonts = {
  heading: 'CormorantGaramond_700Bold',
  headingMedium: 'CormorantGaramond_600SemiBold',
  body: 'CormorantGaramond_500Medium',
  medium: 'CormorantGaramond_600SemiBold',
  semibold: 'CormorantGaramond_700Bold',
  bold: 'CormorantGaramond_700Bold',
  reading: 'CormorantGaramond_500Medium',
  readingItalic: 'CormorantGaramond_500Medium_Italic',
  // Numbers are set in Times New Roman. Android has no Times New Roman, so it uses its own serif.
  numeric: Platform.select({ ios: 'Times New Roman', android: 'serif', default: '"Times New Roman", Times, serif' }),
  fallbackSerif: Platform.select({ ios: 'ui-serif', default: 'serif' }),
} as const;

export const Spacing = { half: 2, one: 4, two: 8, three: 16, four: 24, five: 32, six: 48 } as const;
export const Radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

export const Shadow = {
  card: Platform.select<ViewStyle>({
    ios: { shadowColor: Palette.ink, shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
    android: { elevation: 3 },
    default: { boxShadow: '0 4px 12px rgba(27,42,34,0.08)' } as ViewStyle,
  }) as ViewStyle,
  floating: Platform.select<ViewStyle>({
    ios: { shadowColor: Palette.ink, shadowOpacity: 0.16, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } },
    android: { elevation: 8 },
    default: { boxShadow: '0 8px 20px rgba(27,42,34,0.16)' } as ViewStyle,
  }) as ViewStyle,
} as const;

// The deep-green panels of the reading screens (the "Continue reading" card, the reader's toolbars, the back cover).
// They stay dark green in light and dark mode, with cream text.
export const Forest = {
  panel: '#1B4332',
  panelSoft: '#23513E',
  text: Palette.cream,
  textMuted: 'rgba(247,243,234,0.72)',
  track: 'rgba(247,243,234,0.22)',
  fill: '#8FD6A4',
  accent: Palette.gold,
  border: 'rgba(247,243,234,0.55)',
} as const;
