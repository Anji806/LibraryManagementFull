import type { ReaderTheme } from '@/components/pdf/pdf-viewer.types';

// Colours of the reader's own chrome (toolbars, sheets), so it matches the page theme being read.
export const READER_COLORS: Record<
  ReaderTheme,
  { page: string; bar: string; text: string; muted: string; accent: string; onAccent: string; border: string }
> = {
  light: { page: '#F7F3EA', bar: '#FFFFFF', text: '#1B2A22', muted: '#6B7468', accent: '#1F4D3A', onAccent: '#FFFFFF', border: '#E6E0D0' },
  sepia: { page: '#EFE5CD', bar: '#F6EDD6', text: '#4A3B22', muted: '#7D6C4B', accent: '#7A4E1D', onAccent: '#FFFFFF', border: '#DCCFAE' },
  dark: { page: '#0F1B15', bar: '#17261E', text: '#F2EEE3', muted: '#A3AE9F', accent: '#7FC8A0', onAccent: '#0F1B15', border: '#27382E' },
};

export const NEXT_THEME: Record<ReaderTheme, ReaderTheme> = { light: 'sepia', sepia: 'dark', dark: 'light' };

export const THEME_ICON: Record<ReaderTheme, 'sunny-outline' | 'cafe-outline' | 'moon-outline'> = {
  light: 'sunny-outline',
  sepia: 'cafe-outline',
  dark: 'moon-outline',
};
