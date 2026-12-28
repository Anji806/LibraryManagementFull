import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { useQuickActionBack } from '@/store/navStore';
import { LoanCard } from '@/components/loan-card';
import { RenewSheet } from '@/components/renew-sheet';
import { ReadingDashboard } from '@/components/reading/reading-dashboard';
import { SegmentedControl } from '@/components/segmented-control';
import { SkeletonLoanList } from '@/components/skeleton/layouts';
import { SkeletonBox } from '@/components/skeleton/skeleton';
import { EmptyView, ErrorView } from '@/components/state-views';
import { ThemedText } from '@/components/themed-text';
import { Radius, Shadow } from '@/constants/theme';
import { useActiveLoans, useLoanHistory, useReturn } from '@/hooks/use-loans';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/authStore';
import type { Loan } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';

type Tab = 'reading' | 'current' | 'history';

function Stat({ value, label, tone, loading }: { value: number; label: string; tone?: 'danger'; loading?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.stat, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
      {loading ? (
        <SkeletonBox width={28} height={26} radius={13} style={styles.statSkeleton} />
      ) : (
        <ThemedText type="title" themeColor={tone === 'danger' && value > 0 ? 'danger' : 'primary'}>
          {value}
        </ThemedText>
      )}
      <ThemedText type="caption" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

// A link such as "My borrowed books" arrives with ?tab=current; a new tab value reopens the screen on that tab.
export default function MyBooksScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  return <MyBooksContent key={tab ?? 'reading'} initialTab={tab === 'current' || tab === 'history' ? tab : 'reading'} />;
}

function MyBooksContent({ initialTab }: { initialTab: Tab }) {
  const theme = useTheme();
  const userId = useAuthStore((state) => state.user?.userId);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [returningId, setReturningId] = useState<number | null>(null);
  const [renewing, setRenewing] = useState<Loan | null>(null);
  const onBack = useQuickActionBack();

  const active = useActiveLoans(userId);
  const history = useLoanHistory(userId);
  const giveBack = useReturn();

  const query = tab === 'history' ? history : active;
  const loans = query.data ?? [];
  const attention = (active.data ?? []).filter((loan) => loan.isOverdue || loan.displayStatus === 'Due Soon').length;

  function confirmReturn(loan: Loan) {
    Alert.alert('Return this book?', loan.book?.title ?? `Book #${loan.bookId}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Return',
        onPress: () => {
          setReturningId(loan.transactionId);
          giveBack.mutate(loan.transactionId, {
            onError: (error) => Alert.alert('Could not return the book', getApiErrorMessage(error)),
            onSettled: () => setReturningId(null),
          });
        },
      },
    ]);
  }

  const openLoan = (loan: Loan) => router.push({ pathname: '/book/[id]', params: { id: String(loan.bookId) } });

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.header}>
        <AppHeader
          title="My books"
          onBack={onBack}
          subtitle="Your reading, loans and history"
          right={
            <Pressable
              onPress={() => router.push('/quotes')}
              accessibilityRole="button"
              accessibilityLabel="My quotes"
              style={[styles.quotesButton, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
              <Ionicons name="chatbox-ellipses-outline" size={21} color={theme.primary} />
            </Pressable>
          }
        />
        {/* The same header on every tab, so the tab bar never moves when you switch. */}
        <View style={styles.stats}>
          <Stat value={active.data?.length ?? 0} label="Borrowed now" loading={active.isPending} />
          <Stat value={attention} label="Due soon or overdue" tone="danger" loading={active.isPending} />
        </View>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'reading', label: 'Reading' },
            { value: 'current', label: 'Borrowed' },
            { value: 'history', label: 'History' },
          ]}
        />
      </View>

      {tab === 'reading' ? (
        <ReadingDashboard />
      ) : query.isPending ? (
        <SkeletonLoanList active={tab === 'current'} />
      ) : query.isError ? (
        <ErrorView message={getApiErrorMessage(query.error, 'Could not load your books.')} onRetry={() => query.refetch()} />
      ) : (
        <FlatList
          data={loans}
          keyExtractor={(loan) => String(loan.transactionId)}
          renderItem={({ item }) => (
            <LoanCard
              loan={item}
              onOpen={openLoan}
              onReturn={tab === 'current' ? confirmReturn : undefined}
              onRenew={tab === 'current' ? setRenewing : undefined}
              returning={returningId === item.transactionId}
            />
          )}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.gap} />}
          showsVerticalScrollIndicator={false}
          onRefresh={() => query.refetch()}
          refreshing={query.isRefetching}
          ListEmptyComponent={
            <EmptyView
              icon={tab === 'current' ? 'bookmarks-outline' : 'time-outline'}
              title={tab === 'current' ? 'No borrowed books' : 'No borrowing history'}
              message={tab === 'current' ? 'Books you borrow will appear here.' : 'Your past loans will appear here.'}
              actionLabel={tab === 'current' ? 'Find a book' : undefined}
              onAction={tab === 'current' ? () => router.navigate('/explore') : undefined}
            />
          }
        />
      )}
      <RenewSheet loan={renewing} onClose={() => setRenewing(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, gap: 16 },
  stats: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, padding: 14, borderRadius: Radius.lg, gap: 2 },
  list: { paddingHorizontal: 20, paddingBottom: 32, flexGrow: 1 },
  gap: { height: 14 },
  statSkeleton: { marginVertical: 3.5 },
  quotesButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
