import { StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type TextType =
  | 'display'
  | 'title'
  | 'heading'
  | 'cardTitle'
  | 'body'
  | 'bodyStrong'
  | 'caption'
  | 'captionStrong'
  | 'overline'
  | 'reading';

export type ThemedTextProps = TextProps & {
  type?: TextType;
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'body', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  return <Text style={[{ color: theme[themeColor ?? 'text'] }, styles[type], style]} {...rest} />;
}

const styles = StyleSheet.create({
  display: { fontFamily: Fonts.heading, fontSize: 34, lineHeight: 42 },
  title: { fontFamily: Fonts.heading, fontSize: 26, lineHeight: 33 },
  heading: { fontFamily: Fonts.headingMedium, fontSize: 20, lineHeight: 27 },
  cardTitle: { fontFamily: Fonts.headingMedium, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: Fonts.body, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: Fonts.semibold, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: Fonts.body, fontSize: 13, lineHeight: 18 },
  captionStrong: { fontFamily: Fonts.medium, fontSize: 13, lineHeight: 18 },
  overline: { fontFamily: Fonts.medium, fontSize: 11, lineHeight: 16, letterSpacing: 1.2, textTransform: 'uppercase' },
  reading: { fontFamily: Fonts.reading, fontSize: 15, lineHeight: 24 },
});
