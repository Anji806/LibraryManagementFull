import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { SkeletonProfile } from '@/components/skeleton/layouts';
import { SkeletonBox } from '@/components/skeleton/skeleton';
import { ThemedText } from '@/components/themed-text';
import { API_URL } from '@/constants/config';
import { Radius, Shadow } from '@/constants/theme';
import { useActiveLoans } from '@/hooks/use-loans';
import { useTheme } from '@/hooks/use-theme';
import { logout } from '@/services/authService';
import { logoutAllDevices } from '@/services/userService';
import { useAuthStore } from '@/store/authStore';
import { useFavoritesStore } from '@/store/favoritesStore';
import { getApiErrorMessage } from '@/utils/errors';

type IconName = keyof typeof Ionicons.glyphMap;

function MenuRow({ icon, label, detail, loading, onPress }: { icon: IconName; label: string; detail?: string; loading?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}>
      <View style={[styles.rowIcon, { backgroundColor: theme.primarySoft }]}>
        <Ionicons name={icon} size={20} color={theme.primary} />
      </View>
      <ThemedText type="bodyStrong" style={styles.rowLabel}>
        {label}
      </ThemedText>
      {loading ? (
        <SkeletonBox width={52} height={12} radius={6} />
      ) : detail ? (
        <ThemedText type="caption" themeColor="textSecondary">
          {detail}
        </ThemedText>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
    </Pressable>
  );
}

export default function ProfileScreen() {
  const theme = useTheme();
  const user = useAuthStore((state) => state.user);
  const clearSession = useAuthStore((state) => state.clearSession);
  const favoriteCount = useFavoritesStore((state) => state.ids.length);
  const loans = useActiveLoans(user?.userId);
  const [busy, setBusy] = useState<'one' | 'all' | null>(null);

  const initials = (user?.fullName ?? '?')
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();

  async function signOut() {
    setBusy('one');
    try {
      await logout(); // frees this device's slot on the server
    } catch {
      /* offline or token already invalid: still sign out locally */
    }
    await clearSession();
  }

  function signOutEverywhere() {
    Alert.alert('Sign out of all devices?', 'You will need to sign in again on every device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out all',
        style: 'destructive',
        onPress: async () => {
          setBusy('all');
          try {
            await logoutAllDevices();
            await clearSession();
          } catch (error) {
            setBusy(null);
            Alert.alert('Could not sign out', getApiErrorMessage(error));
          }
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <AppHeader title="Profile" />

        {!user ? (
          <SkeletonProfile />
        ) : (
          <>
        <View style={[styles.hero, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
          <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
            <ThemedText type="display" style={{ color: theme.onPrimary }}>
              {initials}
            </ThemedText>
          </View>
          <ThemedText type="title" style={styles.center}>
            {user?.fullName}
          </ThemedText>
          <ThemedText themeColor="textSecondary">{user?.email}</ThemedText>
          <Badge label={user?.role ?? ''} tone="primary" />
        </View>

        <View style={[styles.card, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
          {user?.role === 'Member' ? (
            <>
              <MenuRow
                icon="bookmarks-outline"
                label="My borrowed books"
                detail={loans.data ? `${loans.data.length} active` : undefined}
                loading={loans.isPending}
                onPress={() => router.navigate('/my-books')}
              />
              <View style={[styles.divider, { backgroundColor: theme.border }]} />
            </>
          ) : null}
          <MenuRow icon="chatbox-ellipses-outline" label="My quotes" onPress={() => router.push('/quotes')} />
          {user?.role === 'Member' ? (
            <>
              <View style={[styles.divider, { backgroundColor: theme.border }]} />
              <MenuRow icon="heart-outline" label="Favorites" detail={`${favoriteCount} saved`} onPress={() => router.navigate('/favorites')} />
            </>
          ) : null}
        </View>

        {user?.role === 'Admin' ? (
          <View style={[styles.card, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
            <MenuRow icon="person-circle-outline" label="Users" onPress={() => router.push('/admin/users')} />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <MenuRow icon="time-outline" label="Login history" onPress={() => router.push('/admin/login-history')} />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <MenuRow icon="mail-outline" label="Notifications" onPress={() => router.push('/admin/notifications')} />
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <MenuRow icon="send-outline" label="Email test" onPress={() => router.push('/admin/email-test')} />
          </View>
        ) : null}

          </>
        )}

        <View style={styles.actions}>
          <Button title="Sign out" variant="secondary" onPress={signOut} loading={busy === 'one'} disabled={busy !== null} />
          <Button
            title="Sign out of all devices"
            variant="ghost"
            onPress={signOutEverywhere}
            loading={busy === 'all'}
            disabled={busy !== null}
          />
        </View>

        <View style={styles.about}>
          <ThemedText type="caption" themeColor="textSecondary">
            Greenleaf Library · version {Constants.expoConfig?.version ?? '1.0.0'}
          </ThemedText>
          <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
            Connected to {API_URL.replace(/^https?:\/\//, '').replace(/\/api$/, '')}
          </ThemedText>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: 20, paddingBottom: 40, gap: 20 },
  hero: { alignItems: 'center', gap: 6, padding: 24, borderRadius: Radius.xl },
  avatar: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  center: { textAlign: 'center' },
  card: { borderRadius: Radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  rowIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 64 },
  actions: { gap: 8 },
  about: { alignItems: 'center', gap: 2 },
});
