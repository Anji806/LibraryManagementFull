import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { SectionHeader } from '@/components/section-header';
import { SkeletonOverview } from '@/components/skeleton/overview-skeleton';
import { ThemedText } from '@/components/themed-text';
import { FILE_MODE } from '@/constants/config';
import { Radius, Shadow } from '@/constants/theme';
import { useBookStats, useUserCounts } from '@/hooks/use-overview';
import { useActiveLoans, useLoanHistory } from '@/hooks/use-loans';
import { useTheme } from '@/hooks/use-theme';
import { openFromQuickAction } from '@/store/navStore';
import { useAuthStore } from '@/store/authStore';

type Tone = 'default' | 'green' | 'amber';
type Stat = { label: string; value: number | undefined; tone?: Tone; loading: boolean };

function StatTile({ label, value, tone = 'default', loading }: Stat) {
  const theme = useTheme();
  const color = tone === 'green' ? theme.success : tone === 'amber' ? theme.warning : theme.primary;
  return (
    <View style={[styles.tile, Shadow.card, { backgroundColor: theme.backgroundElement }]} accessible accessibilityLabel={`${label}: ${loading ? 'loading' : (value ?? 'unavailable')}`}>
      <ThemedText type="caption" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="display" style={{ color, fontSize: 30, lineHeight: 36 }}>
        {loading ? '–' : (value ?? '–')}
      </ThemedText>
    </View>
  );
}

function ActionRow({ icon, title, description, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; description: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.action, Shadow.card, { backgroundColor: theme.backgroundElement }, pressed && { opacity: 0.9 }]}>
      <View style={[styles.actionIcon, { backgroundColor: theme.primarySoft }]}>
        <Ionicons name={icon} size={20} color={theme.primary} />
      </View>
      <View style={styles.actionText}>
        <ThemedText type="bodyStrong">{title}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {description}
        </ThemedText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
    </Pressable>
  );
}

// The same numbers as the web Overview, for the signed-in role:
//   Admin     titles, available, borrowed, registered users, active users
//   Librarian titles, available, active borrows
//   Member    titles, my active borrows, total I have borrowed
export function RoleOverview() {
  const role = useAuthStore((state) => state.user?.role);
  const userId = useAuthStore((state) => state.user?.userId);

  const stats = useBookStats();
  const users = useUserCounts(role);
  const mine = useActiveLoans(role === 'Member' ? userId : undefined);
  const history = useLoanHistory(role === 'Member' ? userId : undefined);

  const book = stats.data;
  const tiles: Stat[] =
    role === 'Admin'
      ? [
          { label: 'Total titles', value: book?.totalTitles, loading: stats.isPending },
          { label: 'Available copies', value: book?.availableCopies, tone: 'green', loading: stats.isPending },
          { label: 'Borrowed copies', value: book?.borrowedCopies, tone: 'amber', loading: stats.isPending },
          { label: 'Registered users', value: users.data?.total, loading: users.isPending },
          { label: 'Active users', value: users.data?.active, tone: 'green', loading: users.isPending },
        ]
      : role === 'Librarian'
        ? [
            { label: 'Catalog titles', value: book?.totalTitles, loading: stats.isPending },
            { label: 'Available copies', value: book?.availableCopies, tone: 'green', loading: stats.isPending },
            { label: 'Active borrows', value: book?.borrowedCopies, tone: 'amber', loading: stats.isPending },
          ]
        : [
            { label: 'Catalog titles', value: book?.totalTitles, loading: stats.isPending },
            { label: 'My active borrows', value: mine.data?.length, tone: 'amber', loading: mine.isPending },
            { label: 'Total borrowed', value: history.data?.length, loading: history.isPending },
          ];

  if (!role) return null;

  const failed = stats.isError;

  return (
    <View style={styles.section}>
      <SectionHeader title="Library overview" subtitle={`Signed in as ${role}`} />

      {failed ? (
        <View style={styles.error}>
          <ThemedText themeColor="textSecondary">The library figures could not be loaded.</ThemedText>
          <Button title="Try again" variant="secondary" compact onPress={() => void stats.refetch()} />
        </View>
      ) : stats.isPending && tiles.every((tile) => tile.loading) ? (
        <SkeletonOverview count={tiles.length} />
      ) : (
        <View style={styles.grid}>
          {tiles.map((tile) => (
            <StatTile key={tile.label} {...tile} />
          ))}
        </View>
      )}

      <SectionHeader title="Quick actions" />
      <View style={styles.actions}>
        <ActionRow icon="library-outline" title="Book catalog" description="Search and browse the books, check availability." onPress={() => openFromQuickAction('/explore')} />
        {role === 'Member' ? (
          <>
            <ActionRow
              icon="bookmarks-outline"
              title="My borrowed books"
              description="Your active loans, due dates and returns."
              onPress={() => openFromQuickAction({ pathname: '/my-books', params: { tab: 'current' } })}
            />
            <ActionRow
              icon="time-outline"
              title="My borrowing history"
              description="Everything you have borrowed and returned."
              onPress={() => openFromQuickAction({ pathname: '/my-books', params: { tab: 'history' } })}
            />
          </>
        ) : null}
        {role === 'Member' ? (
          <ActionRow icon="book-outline" title="My reading" description="Continue a book, see your progress and quotes." onPress={() => openFromQuickAction('/my-books')} />
        ) : (
          <>
            <ActionRow
              icon="construct-outline"
              title="Manage books"
              description="Add new titles, update details, upload PDFs and track copy counts."
              onPress={() => openFromQuickAction({ pathname: '/manage', params: { section: 'books' } })}
            />
            <ActionRow
              icon="swap-horizontal-outline"
              title="Lending & returns"
              description="Issue books to members or process returned copies."
              onPress={() => openFromQuickAction({ pathname: '/lending', params: { section: 'issue' } })}
            />
            <ActionRow
              icon="people-outline"
              title="Member lookup"
              description="Find a member and review their loans and borrowing history."
              onPress={() => openFromQuickAction({ pathname: '/lending', params: { section: 'members' } })}
            />
            <ActionRow
              icon="pricetags-outline"
              title="Authors & categories"
              description={role === 'Admin' ? 'Maintain the authors and categories of the catalog.' : 'Browse the authors and categories of the catalog.'}
              onPress={() => openFromQuickAction({ pathname: '/manage', params: { section: 'authors' } })}
            />
          </>
        )}
        {role === 'Admin' ? (
          <ActionRow icon="person-circle-outline" title="User administration" description="Manage accounts, assign roles, activate or deactivate." onPress={() => router.push('/admin/users')} />
        ) : null}
        {role === 'Admin' && !FILE_MODE ? (
          <>
            <ActionRow icon="time-outline" title="Login history" description="See who signed in and who failed to." onPress={() => router.push('/admin/login-history')} />
            <ActionRow icon="mail-outline" title="Notifications" description="Check whether reminder emails were sent." onPress={() => router.push('/admin/notifications')} />
            <ActionRow icon="send-outline" title="Email test" description="Send a test email to check the server's email settings." onPress={() => router.push('/admin/email-test')} />
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { width: '47.5%', flexGrow: 1, padding: 14, borderRadius: Radius.lg, gap: 6 },
  error: { gap: 10, alignItems: 'flex-start' },
  actions: { gap: 10 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: Radius.lg },
  actionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  actionText: { flex: 1, gap: 1 },
});
