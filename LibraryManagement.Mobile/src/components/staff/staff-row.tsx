import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from '../themed-text';

export type RowAction = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  tone?: 'default' | 'danger';
};

type Props = {
  title: string;
  subtitle?: string;
  detail?: string;
  /** A small element after the title (a badge). */
  badge?: React.ReactNode;
  actions?: RowAction[];
  onPress?: () => void;
  selected?: boolean;
  leading?: React.ReactNode;
};

// One line in a management list: title, a couple of detail lines and the icon buttons for what staff can do to it.
export function StaffRow({ title, subtitle, detail, badge, actions = [], onPress, selected, leading }: Props) {
  const theme = useTheme();

  const body = (
    <View style={[styles.row, Shadow.card, { backgroundColor: theme.backgroundElement }, selected && { borderColor: theme.primary, borderWidth: 2 }]}>
      {leading}
      <View style={styles.text}>
        <View style={styles.titleLine}>
          <ThemedText type="bodyStrong" numberOfLines={1} style={styles.title}>
            {title}
          </ThemedText>
          {badge}
        </View>
        {subtitle ? (
          <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
            {subtitle}
          </ThemedText>
        ) : null}
        {detail ? (
          <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
            {detail}
          </ThemedText>
        ) : null}
      </View>
      {actions.map((action) => (
        <Pressable
          key={action.label}
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={`${action.label}: ${title}`}
          hitSlop={6}
          style={[styles.action, { backgroundColor: action.tone === 'danger' ? 'transparent' : theme.backgroundSelected }]}>
          <Ionicons name={action.icon} size={18} color={action.tone === 'danger' ? theme.danger : theme.primary} />
        </Pressable>
      ))}
    </View>
  );

  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => pressed && { opacity: 0.9 }}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: Radius.lg },
  text: { flex: 1, gap: 1 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1 },
  action: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
