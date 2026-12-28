import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { CategoryChip } from '@/components/category-chip';
import { SearchBar } from '@/components/search-bar';
import { SkeletonStaffRows } from '@/components/skeleton/staff-skeleton';
import { EmptyView, ErrorView } from '@/components/state-views';
import { ScreenHeader } from '@/components/staff/screen-header';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Radius, Shadow } from '@/constants/theme';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useTheme } from '@/hooks/use-theme';
import { deleteLoginHistory, getLoginHistory } from '@/services/monitoringService';
import type { LoginRecord } from '@/types/staff';
import { getApiErrorMessage } from '@/utils/errors';
import { formatDateTime } from '@/utils/format';

const PAGE_SIZE = 25;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Admin: who signed in (and who failed to), with filters, and the option to delete records.
export default function LoginHistoryScreen() {
  const theme = useTheme();
  const client = useQueryClient();
  const [user, setUser] = useState('');
  const [status, setStatus] = useState<'Success' | 'Failed' | undefined>(undefined);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [deleting, setDeleting] = useState(false);

  const username = useDebouncedValue(user.trim(), 300);
  const fromUtc = DATE_PATTERN.test(from) ? `${from}T00:00:00Z` : undefined;
  const toUtc = DATE_PATTERN.test(to) ? `${to}T23:59:59Z` : undefined;
  const filters = { username, status, fromUtc, toUtc };

  const history = useInfiniteQuery({
    queryKey: ['login-history', filters],
    queryFn: ({ pageParam }) => getLoginHistory(pageParam, PAGE_SIZE, filters),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
  });

  const records = history.data?.pages.flatMap((page) => page.items) ?? [];
  const total = history.data?.pages[0]?.totalCount ?? 0;
  const selecting = selected.length > 0;

  const toggle = (id: number) => setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= 100 ? ids : [...ids, id]));

  function confirmDelete() {
    Alert.alert(`Delete ${selected.length} record${selected.length === 1 ? '' : 's'}?`, 'The selected login history records will be permanently removed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setDeleting(true);
          deleteLoginHistory(selected)
            .then(() => {
              setSelected([]);
              return client.invalidateQueries({ queryKey: ['login-history'] });
            })
            .catch((error: unknown) => Alert.alert('The records could not be deleted', getApiErrorMessage(error)))
            .finally(() => setDeleting(false));
        },
      },
    ]);
  }

  const renderItem = ({ item }: { item: LoginRecord }) => {
    const isSelected = selected.includes(item.loginLogId);
    const ok = item.loginStatus === 'Success';
    return (
      <Pressable
        onPress={() => selecting && toggle(item.loginLogId)}
        onLongPress={() => toggle(item.loginLogId)}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        accessibilityHint="Long press to select this record"
        style={[styles.card, Shadow.card, { backgroundColor: theme.backgroundElement }, isSelected && { borderColor: theme.primary, borderWidth: 2 }]}>
        <View style={styles.cardTop}>
          <ThemedText type="bodyStrong" numberOfLines={1} style={styles.flex}>
            {item.username}
          </ThemedText>
          <Badge label={item.loginStatus} tone={ok ? 'success' : 'danger'} />
        </View>
        <ThemedText type="caption" themeColor="textSecondary">
          {formatDateTime(item.loginDateTime)}
          {item.logoutDateTime ? `  →  ${formatDateTime(item.logoutDateTime)}` : ''}
        </ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {[item.ipAddress, item.browser, item.operatingSystem].filter(Boolean).join(' · ') || '—'}
        </ThemedText>
        {item.failureReason ? (
          <ThemedText type="caption" themeColor="danger">
            {item.failureReason}
          </ThemedText>
        ) : null}
        {item.sessionStatus ? (
          <ThemedText type="caption" themeColor="textSecondary">
            Session: {item.sessionStatus}
          </ThemedText>
        ) : null}
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <ScreenHeader title="Login history" subtitle={history.isPending ? ' ' : `${total} record${total === 1 ? '' : 's'}`} />

      <View style={styles.tools}>
        <SearchBar value={user} onChangeText={setUser} placeholder="Filter by username" />
        <View style={styles.chips}>
          <CategoryChip label="All" selected={!status} onPress={() => setStatus(undefined)} />
          <CategoryChip label="Success" selected={status === 'Success'} onPress={() => setStatus('Success')} />
          <CategoryChip label="Failed" selected={status === 'Failed'} onPress={() => setStatus('Failed')} />
        </View>
        <View style={styles.dates}>
          <View style={styles.flex}>
            <TextField label="From (YYYY-MM-DD)" value={from} onChangeText={setFrom} keyboardType="numbers-and-punctuation" maxLength={10} placeholder="2026-01-01" />
          </View>
          <View style={styles.flex}>
            <TextField label="To (YYYY-MM-DD)" value={to} onChangeText={setTo} keyboardType="numbers-and-punctuation" maxLength={10} placeholder="2026-12-31" />
          </View>
        </View>
        {selecting ? (
          <View style={[styles.selectionBar, { backgroundColor: theme.primarySoft }]}>
            <ThemedText type="captionStrong" style={styles.flex}>
              {selected.length} selected
            </ThemedText>
            <Button title="Clear" variant="ghost" compact onPress={() => setSelected([])} />
            <Button title="Delete" variant="danger" compact loading={deleting} onPress={confirmDelete} />
          </View>
        ) : null}
      </View>

      {history.isPending ? (
        <View style={styles.pad}>
          <SkeletonStaffRows count={6} actions={0} label="Loading login history" />
        </View>
      ) : history.isError ? (
        <ErrorView message={getApiErrorMessage(history.error, 'Could not load the login history.')} onRetry={() => void history.refetch()} />
      ) : (
        <FlatList
          data={records}
          keyExtractor={(record) => String(record.loginLogId)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.gap} />}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onEndReached={() => history.hasNextPage && !history.isFetchingNextPage && void history.fetchNextPage()}
          onEndReachedThreshold={0.5}
          onRefresh={() => void history.refetch()}
          refreshing={history.isRefetching && !history.isFetchingNextPage}
          extraData={selected}
          ListEmptyComponent={<EmptyView icon="time-outline" title="No records" message="No login records match these filters." />}
          ListFooterComponent={history.isFetchingNextPage ? <SkeletonStaffRows count={2} actions={0} label="Loading more records" /> : undefined}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  tools: { paddingHorizontal: 20, paddingBottom: 10, gap: 10 },
  chips: { flexDirection: 'row', gap: 8 },
  dates: { flexDirection: 'row', gap: 10 },
  selectionBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: Radius.md },
  pad: { paddingHorizontal: 20 },
  list: { paddingHorizontal: 20, paddingBottom: 40, flexGrow: 1 },
  gap: { height: 10 },
  card: { padding: 14, gap: 4, borderRadius: Radius.lg },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
