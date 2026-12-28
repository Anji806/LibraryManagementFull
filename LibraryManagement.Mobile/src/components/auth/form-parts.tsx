import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from '../themed-text';

/** What went wrong with the form, in a box that is hard to miss. Renders nothing without a message. */
export function FormError({ message }: { message: string }) {
  const theme = useTheme();
  if (!message) return null;
  return (
    <View style={[styles.error, { borderColor: theme.danger, backgroundColor: theme.backgroundElement }]} accessibilityRole="alert">
      <Ionicons name="alert-circle" size={20} color={theme.danger} />
      <ThemedText themeColor="danger" style={styles.flex}>
        {message}
      </ThemedText>
    </View>
  );
}

/** A requirement that ticks itself off while the user types. */
export function Check({ done, label }: { done: boolean; label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.check} accessible accessibilityLabel={`${label}: ${done ? 'done' : 'not yet'}`}>
      <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={17} color={done ? theme.success : theme.textSecondary} />
      <ThemedText type="caption" themeColor={done ? 'success' : 'textSecondary'}>
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderRadius: Radius.md, padding: 12 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
