import { StyleSheet, View } from 'react-native';

import { ThemedText } from './themed-text';

type Props = { title: string; subtitle?: string; right?: React.ReactNode };

// Large serif screen title used at the top of every tab.
export function AppHeader({ title, subtitle, right }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.texts}>
        <ThemedText type="display" accessibilityRole="header">
          {title}
        </ThemedText>
        {subtitle ? (
          <ThemedText themeColor="textSecondary">{subtitle}</ThemedText>
        ) : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  texts: { flex: 1, gap: 2 },
});
