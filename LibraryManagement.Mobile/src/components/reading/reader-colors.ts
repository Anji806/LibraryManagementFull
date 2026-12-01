import type { ReaderTheme } from '@/components/pdf/pdf-viewer.types';
import { Colors } from '@/constants/theme';

// Colours of the reader's own chrome (toolbars, sheets), so it matches the page theme being read.
export const READER_COLORS: Record<
  ReaderTheme,
  { page: string; bar: string; text: string; muted: string; accent: string; onAccent: string; border: string }
> = {
  light: { page: Colors.light.background, bar: Colors.light.backgroundElement, text: Colors.light.text, muted: Colors.light.textSecondary, accent: Colors.light.primary, onAccent: Colors.light.onPrimary, border: Colors.light.border },
  sepia: { page: '#EFE5CD', bar: '#F6EDD6', text: '#4A3B22', muted: '#7D6C4B', accent: '#7A4E1D', onAccent: '#FFFFFF', border: '#DCCFAE' },
  dark: { page: Colors.dark.background, bar: Colors.dark.backgroundElement, text: Colors.dark.text, muted: Colors.dark.textSecondary, accent: Colors.dark.primary, onAccent: Colors.dark.onPrimary, border: Colors.dark.border },
};

export const NEXT_THEME: Record<ReaderTheme, ReaderTheme> = { light: 'sepia', sepia: 'dark', dark: 'light' };

export const THEME_ICON: Record<ReaderTheme, 'sunny-outline' | 'cafe-outline' | 'moon-outline'> = {
  light: 'sunny-outline',
  sepia: 'cafe-outline',
  dark: 'moon-outline',
};
