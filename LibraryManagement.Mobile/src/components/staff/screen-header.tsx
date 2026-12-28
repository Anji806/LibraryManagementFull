import { StyleSheet, View } from 'react-native';

import { BackButton } from '../back-button';
import { ThemedText } from '../themed-text';

type Props = { title: string; subtitle?: string; right?: React.ReactNode };

// Header for the full-screen admin pages: a back button, the title and an optional action on the right.
export function ScreenHeader({ title, subtitle, right }: Props) {
  return (
    <View style={styles.row}>
      <BackButton />
      <View style={styles.text}>
        <ThemedText type="display" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>
          {title}
        </ThemedText>
        {subtitle ? (
          <ThemedText themeColor="textSecondary" numberOfLines={1}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
  text: { flex: 1 },
  title: { fontSize: 26, lineHeight: 34 },
});
