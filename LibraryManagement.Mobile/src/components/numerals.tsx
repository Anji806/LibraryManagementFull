import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { StyleSheet, Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';

import { Fonts } from '@/constants/theme';

// Digits, with the separators that belong inside a number (1,250  3.5  10:30  45%  1/6).
const NUMBER = /(\d+(?:[.,:/]\d+)*%?)/;

// The numeral weight follows the text around it: Times New Roman has only regular and bold.
function numeralWeight(style: StyleProp<TextStyle>): TextStyle['fontWeight'] {
  const family = String(StyleSheet.flatten(style)?.fontFamily ?? '');
  return /Bold|SemiBold/.test(family) ? '700' : '400';
}

// Renders plain text with every number set in Times New Roman, so figures look the same on every screen.
export function withNumerals(children: ReactNode, style: StyleProp<TextStyle>): ReactNode {
  const weight = numeralWeight(style);
  const convert = (child: ReactNode, key: number): ReactNode => {
    if (typeof child === 'number') child = String(child);
    if (typeof child !== 'string') return isValidElement(child) ? child : child;
    if (!/\d/.test(child)) return child;
    return (
      <Fragment key={key}>
        {child.split(NUMBER).map((part, index) =>
          index % 2 === 1 ? (
            <Text key={index} style={{ fontFamily: Fonts.numeric, fontWeight: weight, fontStyle: 'normal' }}>
              {part}
            </Text>
          ) : (
            part
          ),
        )}
      </Fragment>
    );
  };
  return Children.map(children, (child, index) => convert(child, index));
}

// A drop-in for react-native's Text that sets numbers in Times New Roman.
export function NumText({ style, children, ...rest }: TextProps) {
  return (
    <Text style={style} {...rest}>
      {withNumerals(children, style)}
    </Text>
  );
}
