import '@/global.css';

import { Platform, type ViewStyle } from 'react-native';

// Greenleaf design system: forest green on warm cream, with a soft gold accent.
export const Colors = {
  light: {
    text: '#1B2A22',
    textSecondary: '#6B7468',
    background: '#F7F3EA',
    backgroundElement: '#FFFFFF', // cards and surfaces
    backgroundSelected: '#EFE9DB', // muted fills, placeholders
    border: '#E6E0D0',
    skeleton: '#EBE5D5', // loading placeholders: a warm neutral just off the cream background
    skeletonHighlight: 'rgba(255,255,255,0.75)',
    primary: '#1F4D3A',
    primarySoft: '#E1ECE4',
    onPrimary: '#FFFFFF',
    accent: '#C8963E',
    danger: '#B4452F',
    success: '#2E7D5B',
    warning: '#B7791F',
  },
  dark: {
    text: '#F2EEE3',
    textSecondary: '#A3AE9F',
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

// Loaded in the root layout. Playfair Display for headings and book titles, DM Sans for interface text
// (buttons, navigation, labels, inputs, forms) and Lora for reading text such as book descriptions.
// Each weight is its own family name, which is what React Native needs for custom fonts on Android.
export const Fonts = {
  heading: 'PlayfairDisplay_700Bold',
  headingMedium: 'PlayfairDisplay_600SemiBold',
  body: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semibold: 'DMSans_600SemiBold',
  bold: 'DMSans_700Bold',
  reading: 'Lora_400Regular',
  fallbackSerif: Platform.select({ ios: 'ui-serif', default: 'serif' }),
} as const;

export const Spacing = { half: 2, one: 4, two: 8, three: 16, four: 24, five: 32, six: 48 } as const;
export const Radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

export const Shadow = {
  card: Platform.select<ViewStyle>({
    ios: { shadowColor: '#1B2A22', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
    android: { elevation: 3 },
    default: { boxShadow: '0 4px 12px rgba(27,42,34,0.08)' } as ViewStyle,
  }) as ViewStyle,
  floating: Platform.select<ViewStyle>({
    ios: { shadowColor: '#1B2A22', shadowOpacity: 0.16, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } },
    android: { elevation: 8 },
    default: { boxShadow: '0 8px 20px rgba(27,42,34,0.16)' } as ViewStyle,
  }) as ViewStyle,
} as const;

// The deep-green panels of the reading screens (the "Continue reading" card, the reader's toolbars, the back cover).
// They stay dark green in light and dark mode, with cream text.
export const Forest = {
  panel: '#1B4332',
  panelSoft: '#23513E',
  text: '#F7F3EA',
  textMuted: 'rgba(247,243,234,0.72)',
  track: 'rgba(247,243,234,0.22)',
  fill: '#8FD6A4',
  accent: '#C8963E',
  border: 'rgba(247,243,234,0.55)',
} as const;
