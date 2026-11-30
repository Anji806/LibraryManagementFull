import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { ThemedText } from '@/components/themed-text';
import { Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/authStore';
import { RoleOverview } from './role-overview';

// The landing screen for Admin and Librarian logins (the web "Overview"): a welcome, the library figures and the
// shortcuts to the management screens they are allowed to use.
export function StaffOverview() {
  const theme = useTheme();
  const client = useQueryClient();
  const user = useAuthStore((state) => state.user);

  const initials = (user?.fullName ?? '?')
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => {
              void client.invalidateQueries({ queryKey: ['books'] });
              void client.invalidateQueries({ queryKey: ['users'] });
            }}
            tintColor={theme.primary}
          />
        }>
        <AppHeader
          title={`Welcome back,\n${user?.fullName?.trim().split(/\s+/)[0] ?? 'there'}`}
          subtitle={`Signed in as ${user?.role} · Greenleaf Library`}
          right={
            <Pressable
              onPress={() => router.navigate('/profile')}
              accessibilityRole="button"
              accessibilityLabel="Open your profile"
              style={[styles.avatar, Shadow.card, { backgroundColor: theme.primary }]}>
              <ThemedText type="bodyStrong" style={{ color: theme.onPrimary }}>
                {initials}
              </ThemedText>
            </Pressable>
          }
        />
        <View>
          <RoleOverview />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: 20, paddingTop: 8, paddingBottom: 40, gap: 22 },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
