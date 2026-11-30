import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from '../themed-text';

type Props = { title: string; subtitle?: string; right?: React.ReactNode };

// Header for the full-screen admin pages: a back button, the title and an optional action on the right.
export function ScreenHeader({ title, subtitle, right }: Props) {
  const theme = useTheme();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={styles.row}>
      <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel="Go back" style={[styles.back, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
        <Ionicons name="chevron-back" size={22} color={theme.text} />
      </Pressable>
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
  back: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  title: { fontSize: 30, lineHeight: 38 },
});
