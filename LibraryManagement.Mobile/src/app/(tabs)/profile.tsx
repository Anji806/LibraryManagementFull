import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ProfilePhotoSheet } from '@/components/profile/profile-photo-sheet';
import { SkeletonProfile } from '@/components/skeleton/layouts';
import { SkeletonBox } from '@/components/skeleton/skeleton';
import { ThemedText } from '@/components/themed-text';
import { UserAvatar } from '@/components/user-avatar';
import { API_URL, FILE_MODE } from '@/constants/config';
import { Radius, Shadow } from '@/constants/theme';
import { useActiveLoans } from '@/hooks/use-loans';
import { useTheme } from '@/hooks/use-theme';
import { chooseLibraryFile } from '@/local/libraryFile';
import { shareCopy } from '@/local/libraryStorage';
import { logout } from '@/services/authService';
import { getMyProfile, logoutAllDevices } from '@/services/userService';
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
  const updateUser = useAuthStore((state) => state.updateUser);
  const clearSession = useAuthStore((state) => state.clearSession);
  const favoriteCount = useFavoritesStore((state) => state.ids.length);
  const loans = useActiveLoans(user?.userId);
  const [busy, setBusy] = useState<'one' | 'all' | null>(null);
  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);

  // Sync latest profile fields (e.g. profilePhotoUrl) from the API on mount/user change.
  useEffect(() => {
    if (!user?.userId) return;
    let active = true;
    void getMyProfile()
      .then((profile) => {
        if (!active) return;
        const nextUrl = profile.profilePhotoUrl ?? null;
        if (nextUrl !== (user.profilePhotoUrl ?? null) || profile.fullName !== user.fullName) {
          void updateUser({
            fullName: profile.fullName,
            profilePhotoUrl: nextUrl,
          });
        }
      })
      .catch(() => {
        /* keep cached session profile when offline */
      });
    return () => {
      active = false;
    };
  }, [user?.userId, user?.fullName, user?.profilePhotoUrl, updateUser]);

  const queryClient = useQueryClient();

  async function loadFile() {
    try {
      const count = await chooseLibraryFile();
      if (count === null) return;
      await queryClient.invalidateQueries();
      Alert.alert('Data file loaded', `The library now has ${count} books.`);
    } catch (error) {
      Alert.alert('Could not load the file', error instanceof Error ? error.message : 'Please try another file.');
    }
  }

  async function saveCopy() {
    try {
      await shareCopy();
    } catch {
      Alert.alert('Could not save a copy', 'Please try again.');
    }
  }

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
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={user.profilePhotoUrl ? 'Change profile photo' : 'Add profile photo'}
                onPress={() => setPhotoSheetOpen(true)}
                style={({ pressed }) => [styles.avatarButton, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}>
                <UserAvatar
                  fullName={user.fullName}
                  profilePhotoUrl={user.profilePhotoUrl}
                  size={92}
                  borderWidth={3}
                  borderColor={theme.primarySoft}
                />
                <View
                  style={[
                    styles.cameraBadge,
                    Shadow.card,
                    { backgroundColor: theme.primary, borderColor: theme.backgroundElement },
                  ]}>
                  <Ionicons name="camera" size={15} color={theme.onPrimary} />
                </View>
              </Pressable>

              <ThemedText type="title" style={styles.center}>
                {user.fullName}
              </ThemedText>
              <ThemedText themeColor="textSecondary">{user.email}</ThemedText>
              <View style={styles.heroMeta}>
                <Badge label={user.role ?? ''} tone="primary" />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPhotoSheetOpen(true)}
                  style={({ pressed }) => [
                    styles.photoActionPill,
                    { backgroundColor: theme.primarySoft },
                    pressed && { opacity: 0.8 },
                  ]}>
                  <Ionicons name="camera-outline" size={14} color={theme.primary} />
                  <ThemedText type="captionStrong" style={{ color: theme.primary, fontSize: 12, lineHeight: 16 }}>
                    {user.profilePhotoUrl ? 'Edit photo' : 'Add photo'}
                  </ThemedText>
                </Pressable>
              </View>
            </View>

            <View style={[styles.card, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
              {user.role === 'Member' ? (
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
              {user.role === 'Member' ? (
                <>
                  <View style={[styles.divider, { backgroundColor: theme.border }]} />
                  <MenuRow icon="heart-outline" label="Favorites" detail={`${favoriteCount} saved`} onPress={() => router.navigate('/favorites')} />
                </>
              ) : null}
            </View>

            {FILE_MODE && user.role === 'Admin' ? (
              <View style={[styles.card, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
                <MenuRow icon="document-outline" label="Load a data file" onPress={() => void loadFile()} />
                <View style={[styles.divider, { backgroundColor: theme.border }]} />
                <MenuRow icon="save-outline" label="Save a copy of my data" onPress={() => void saveCopy()} />
              </View>
            ) : null}

            {user.role === 'Admin' ? (
              <View style={[styles.card, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
                <MenuRow icon="person-circle-outline" label="Users" onPress={() => router.push('/admin/users')} />
                {FILE_MODE ? null : (
                  <>
                    <View style={[styles.divider, { backgroundColor: theme.border }]} />
                    <MenuRow icon="time-outline" label="Login history" onPress={() => router.push('/admin/login-history')} />
                    <View style={[styles.divider, { backgroundColor: theme.border }]} />
                    <MenuRow icon="mail-outline" label="Notifications" onPress={() => router.push('/admin/notifications')} />
                    <View style={[styles.divider, { backgroundColor: theme.border }]} />
                    <MenuRow icon="send-outline" label="Email test" onPress={() => router.push('/admin/email-test')} />
                  </>
                )}
              </View>
            ) : null}
          </>
        )}

        <View style={styles.actions}>
          <Button title="Sign out" variant="secondary" onPress={signOut} loading={busy === 'one'} disabled={busy !== null} />
          {FILE_MODE ? null : (
            <Button
              title="Sign out of all devices"
              variant="ghost"
              onPress={signOutEverywhere}
              loading={busy === 'all'}
              disabled={busy !== null}
            />
          )}
        </View>

        <View style={styles.about}>
          <ThemedText type="caption" themeColor="textSecondary">
            Greenleaf Library · version {Constants.expoConfig?.version ?? '1.0.0'}
          </ThemedText>
          <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
            {FILE_MODE ? 'Using the data file on this phone' : `Connected to ${API_URL.replace(/^https?:\/\//, '').replace(/\/api$/, '')}`}
          </ThemedText>
        </View>
      </ScrollView>

      {photoSheetOpen && user ? (
        <ProfilePhotoSheet user={user} onClose={() => setPhotoSheetOpen(false)} />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: 20, paddingBottom: 40, gap: 20 },
  hero: { alignItems: 'center', gap: 6, padding: 24, borderRadius: Radius.xl },
  avatarButton: { position: 'relative', marginBottom: 6 },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  photoActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: Radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  center: { textAlign: 'center' },
  card: { borderRadius: Radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  rowIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 64 },
  actions: { gap: 8 },
  about: { alignItems: 'center', gap: 2 },
});
