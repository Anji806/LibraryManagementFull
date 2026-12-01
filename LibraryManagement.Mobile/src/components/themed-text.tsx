import { StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { withNumerals } from './numerals';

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

export function ThemedText({ style, type = 'body', themeColor, children, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const combined = [{ color: theme[themeColor ?? 'text'] }, styles[type], style];
  return (
    <Text style={combined} {...rest}>
      {withNumerals(children, combined)}
    </Text>
  );
}

const styles = StyleSheet.create({
  display: { fontFamily: Fonts.heading, fontSize: 30, lineHeight: 38 },
  title: { fontFamily: Fonts.heading, fontSize: 28, lineHeight: 35 },
  heading: { fontFamily: Fonts.headingMedium, fontSize: 22, lineHeight: 29 },
  cardTitle: { fontFamily: Fonts.headingMedium, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: Fonts.body, fontSize: 17, lineHeight: 23 },
  bodyStrong: { fontFamily: Fonts.semibold, fontSize: 17, lineHeight: 23 },
  caption: { fontFamily: Fonts.body, fontSize: 15, lineHeight: 19 },
  captionStrong: { fontFamily: Fonts.medium, fontSize: 15, lineHeight: 19 },
  overline: { fontFamily: Fonts.medium, fontSize: 12, lineHeight: 16, letterSpacing: 1.2, textTransform: 'uppercase' },
  reading: { fontFamily: Fonts.reading, fontSize: 18, lineHeight: 26 },
});
