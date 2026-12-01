import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native';

import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptics } from '@/utils/haptics';
import { ThemedText } from './themed-text';

type Props = Omit<PressableProps, 'children'> & {
  title: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  compact?: boolean;
};

export function Button({ title, variant = 'primary', icon, loading, compact, disabled, style, onPress, ...rest }: Props) {
  const theme = useTheme();
  const inactive = disabled || loading;

  const filled = variant === 'primary' || variant === 'danger';
  const background = variant === 'primary' ? theme.primary : variant === 'danger' ? theme.danger : 'transparent';
  const color = filled ? theme.onPrimary : variant === 'ghost' ? theme.primary : theme.text;
  const borderColor = variant === 'secondary' ? theme.border : 'transparent';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={(event) => {
        if (variant === 'danger') haptics.press();
        else haptics.tap();
        onPress?.(event);
      }}
      style={(state) => [
        styles.base,
        compact && styles.compact,
        { backgroundColor: variant === 'secondary' ? theme.backgroundElement : background, borderColor },
        variant === 'primary' && !inactive && Shadow.card,
        inactive && styles.inactive,
        state.pressed && styles.pressed,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={color} /> : null}
          <ThemedText type="bodyStrong" style={{ color }}>
            {title}
          </ThemedText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    paddingHorizontal: 22,
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: { minHeight: 40, paddingHorizontal: 16 },
  inactive: { opacity: 0.5 },
  pressed: { opacity: 0.88, transform: [{ scale: 0.98 }] },
});
