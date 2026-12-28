import { Ionicons } from '@expo/vector-icons';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from './themed-text';

type Props = { headline: string; subtitle: string; children: React.ReactNode };

// Shared frame for the signed-out screens: a forest-green brand header with the form on a cream sheet.
export function AuthLayout({ headline, subtitle, children }: Props) {
  const theme = useTheme();

  return (
    <View style={[styles.root, { backgroundColor: theme.primary }]}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <SafeAreaView edges={['top']} style={styles.hero}>
          <View style={styles.brandRow}>
            <View style={[styles.logo, { backgroundColor: theme.accent }]}>
              <Ionicons name="leaf" size={20} color={theme.primary} />
            </View>
            <ThemedText type="bodyStrong" style={{ color: theme.onPrimary, letterSpacing: 0.5 }}>
              Greenleaf Library
            </ThemedText>
          </View>
          <ThemedText type="display" style={{ color: theme.onPrimary }}>
            {headline}
          </ThemedText>
          <ThemedText style={{ color: theme.onPrimary, opacity: 0.8 }}>{subtitle}</ThemedText>
        </SafeAreaView>

        <ScrollView
          style={[styles.sheet, { backgroundColor: theme.background }]}
          contentContainerStyle={styles.sheetBody}
          keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 28, gap: 10 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  logo: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  sheet: { flex: 1, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl },
  sheetBody: { padding: 24, paddingTop: 28, gap: 16, flexGrow: 1 },
});
