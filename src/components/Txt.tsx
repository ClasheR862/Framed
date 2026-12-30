import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';
import { colors, type as typography } from '../theme/tokens';

type Variant = 'micro' | 'caption' | 'body' | 'label' | 'title' | 'display';

export function Txt({
  variant = 'body',
  color = colors.text,
  style,
  ...rest
}: TextProps & { variant?: Variant; color?: string }) {
  const variantStyle = (typography[variant] ?? typography.body) as TextStyle;
  return <Text {...rest} style={[variantStyle, { color }, style]} />;
}

export default Txt;
