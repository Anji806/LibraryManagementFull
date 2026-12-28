import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge, type BadgeTone } from '@/components/badge';
import { Button } from '@/components/button';
import { CategoryChip } from '@/components/category-chip';
import { SkeletonStaffRows } from '@/components/skeleton/staff-skeleton';
import { EmptyView, ErrorView } from '@/components/state-views';
import { ScreenHeader } from '@/components/staff/screen-header';
import { ThemedText } from '@/components/themed-text';
import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getNotifications, runNotificationChecks } from '@/services/monitoringService';
import type { NotificationRecord } from '@/types/staff';
import { getApiErrorMessage } from '@/utils/errors';
import { formatDateTime } from '@/utils/format';

const PAGE_SIZE = 25;
const TYPES = [
  { value: '', label: 'All types' },
  { value: 'DueReminder', label: 'Due reminders' },
  { value: 'Overdue', label: 'Overdue' },
  { value: 'BookAvailable', label: 'Book available' },
];
const STATUSES = [
  { value: '', label: 'All results' },
  { value: 'Sent', label: 'Sent' },
  { value: 'Failed', label: 'Failed' },
  { value: 'Pending', label: 'Pending' },
];
const TYPE_LABELS: Record<string, string> = { DueReminder: 'Due-date reminder', Overdue: 'Overdue notice', BookAvailable: 'Book available' };
const STATUS_TONES: Record<string, BadgeTone> = { Sent: 'success', Failed: 'danger', Pending: 'warning' };

// Admin: were the notification emails sent? Also runs the checks right now.
export default function NotificationsScreen() {
  const theme = useTheme();
  const client = useQueryClient();
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [running, setRunning] = useState(false);

  const list = useInfiniteQuery({
    queryKey: ['notifications', type, status],
    queryFn: ({ pageParam }) => getNotifications(pageParam, PAGE_SIZE, { type, status }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
  });

  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const total = list.data?.pages[0]?.totalCount ?? 0;

  async function runNow() {
    setRunning(true);
    try {
      const result = await runNotificationChecks();
      if (result.emailNotConfigured) {
        Alert.alert('Email is not set up', 'No emails were sent because the email settings are not configured on the server.');
      } else {
        const sent = result.dueReminders + result.overdueNotices + result.availabilityNotices;
        Alert.alert(
          'Checks finished',
          sent > 0
            ? `${sent} email(s) sent${result.failed ? `, ${result.failed} failed` : ''}.`
            : result.failed
              ? `${result.failed} email(s) failed. See the list for details.`
              : 'Nothing needed sending right now.',
        );
      }
      await client.invalidateQueries({ queryKey: ['notifications'] });
    } catch (error) {
      Alert.alert('The checks could not be run', getApiErrorMessage(error));
    } finally {
      setRunning(false);
    }
  }

  const renderItem = ({ item }: { item: NotificationRecord }) => (
    <View style={[styles.card, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.cardTop}>
        <ThemedText type="captionStrong" themeColor="primary" style={styles.flex}>
          {TYPE_LABELS[item.notificationType] ?? item.notificationType}
        </ThemedText>
        <Badge label={item.status} tone={STATUS_TONES[item.status] ?? 'textSecondary'} />
      </View>
      <ThemedText type="bodyStrong" numberOfLines={1}>
        {item.bookTitle}
      </ThemedText>
      <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
        {item.userName} · {item.userEmail}
      </ThemedText>
      <ThemedText type="caption" themeColor="textSecondary">
        {item.sentAt ? `Sent ${formatDateTime(item.sentAt)}` : `Not sent · last tried ${formatDateTime(item.lastAttemptAt)}`} · {item.attempts} attempt{item.attempts === 1 ? '' : 's'}
      </ThemedText>
      {item.errorMessage ? (
        <ThemedText type="caption" themeColor="danger">
          {item.errorMessage}
        </ThemedText>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <ScreenHeader title="Notifications" subtitle={list.isPending ? ' ' : `${total} email${total === 1 ? '' : 's'}`} />

      <View style={styles.tools}>
        <Button title="Run checks now" icon="paper-plane-outline" loading={running} onPress={() => void runNow()} />
        <View style={styles.chips}>
          {TYPES.map((option) => (
            <CategoryChip key={option.value} label={option.label} selected={type === option.value} onPress={() => setType(option.value)} />
          ))}
        </View>
        <View style={styles.chips}>
          {STATUSES.map((option) => (
            <CategoryChip key={option.value} label={option.label} selected={status === option.value} onPress={() => setStatus(option.value)} />
          ))}
        </View>
      </View>

      {list.isPending ? (
        <View style={styles.pad}>
          <SkeletonStaffRows count={5} actions={0} label="Loading notifications" />
        </View>
      ) : list.isError ? (
        <ErrorView message={getApiErrorMessage(list.error, 'Could not load the notifications.')} onRetry={() => void list.refetch()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.gap} />}
          showsVerticalScrollIndicator={false}
          onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()}
          onEndReachedThreshold={0.5}
          onRefresh={() => void list.refetch()}
          refreshing={list.isRefetching && !list.isFetchingNextPage}
          ListEmptyComponent={<EmptyView icon="mail-outline" title="No notifications" message="No emails match these filters yet." />}
          ListFooterComponent={list.isFetchingNextPage ? <SkeletonStaffRows count={2} actions={0} label="Loading more" /> : undefined}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  tools: { paddingHorizontal: 20, paddingBottom: 10, gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pad: { paddingHorizontal: 20 },
  list: { paddingHorizontal: 20, paddingBottom: 40, flexGrow: 1 },
  gap: { height: 10 },
  card: { padding: 14, gap: 4, borderRadius: Radius.lg },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
