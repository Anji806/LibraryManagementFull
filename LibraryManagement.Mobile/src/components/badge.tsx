import { StyleSheet, View } from 'react-native';

import { Radius, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from './themed-text';

export type BadgeTone = Extract<ThemeColor, 'success' | 'danger' | 'warning' | 'textSecondary' | 'primary'>;

// Small pill: a soft tinted background with matching text.
export function Badge({ label, tone = 'textSecondary' }: { label: string; tone?: BadgeTone }) {
  const theme = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: theme.backgroundSelected }]}>
      <View style={[styles.dot, { backgroundColor: theme[tone] }]} />
      <ThemedText type="captionStrong" style={{ color: theme[tone], fontSize: 12, lineHeight: 16 }}>
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: Radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
