import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { BookCover } from '@/components/book-cover';
import { SectionHeader } from '@/components/section-header';
import { SkeletonReadingDashboard } from '@/components/skeleton/reading-skeleton';
import { EmptyView, ErrorView } from '@/components/state-views';
import { ThemedText } from '@/components/themed-text';
import { Fonts, Radius, Shadow } from '@/constants/theme';
import { useQuotes, useReadingProgressList } from '@/hooks/use-reading';
import { useTheme } from '@/hooks/use-theme';
import type { ReadingProgress } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';
import { formatRelative } from '@/utils/time';
import { ReadingProgressCard } from './reading-progress-card';

const openReader = (p: ReadingProgress) => router.push({ pathname: '/reader/[id]', params: { id: String(p.bookId) } });
const openDetails = (p: ReadingProgress) => router.push({ pathname: '/book/[id]', params: { id: String(p.bookId) } });
const openProgress = (p: ReadingProgress) => router.push({ pathname: '/progress/[id]', params: { id: String(p.bookId) } });

function StatColumn({ icon, value, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; value: number; label: string; onPress?: () => void }) {
  const theme = useTheme();
  const body = (
    <View style={styles.statColumn}>
      <Ionicons name={icon} size={20} color={theme.textSecondary} />
      <ThemedText style={{ fontFamily: Fonts.heading, fontSize: 26, lineHeight: 32 }}>{value.toLocaleString()}</ThemedText>
      <ThemedText type="caption" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${value} ${label}`} style={styles.statWrap}>
      {body}
    </Pressable>
  ) : (
    <View style={styles.statWrap}>{body}</View>
  );
}

// "My Reading": the book you are in the middle of, your totals, the books you finished and what you read lately.
export function ReadingDashboard() {
  const theme = useTheme();
  const list = useReadingProgressList();
  const quotes = useQuotes();
  const [showAllDone, setShowAllDone] = useState(false);

  if (list.isPending) return <SkeletonReadingDashboard />;
  if (list.isError) {
    return <ErrorView message={getApiErrorMessage(list.error, 'Could not load your reading.')} onRetry={() => list.refetch()} />;
  }

  const all = list.data; // newest read first
  const reading = all.filter((p) => !p.isCompleted);
  const completed = all.filter((p) => p.isCompleted);
  const resume = reading.find((p) => p.canRead);
  const others = reading.filter((p) => p !== resume);
  const recent = all.slice(0, 5);
  const latestQuotes = (quotes.data ?? []).slice(0, 3);
  // Pages read: every page of a finished book plus the pages reached in the others (real progress data).
  const pagesRead = all.reduce((sum, p) => sum + (p.isCompleted ? p.totalPages : p.currentPage), 0);

  if (all.length === 0 && (quotes.data?.length ?? 0) === 0) {
    return (
      <EmptyView
        icon="book-outline"
        title="Start your first book"
        message="Open a book from the library and tap Start Reading. Your place is saved automatically."
        actionLabel="Browse the catalog"
        onAction={() => router.navigate('/explore')}
      />
    );
  }

  const doneShown = showAllDone ? completed : completed.slice(0, 6);

  return (
    <ScrollView
      contentContainerStyle={styles.body}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={list.isRefetching}
          onRefresh={() => {
            void list.refetch();
            void quotes.refetch();
          }}
          tintColor={theme.primary}
        />
      }>
      {resume ? <ReadingProgressCard progress={resume} variant="hero" onOpen={openReader} onDetails={openProgress} /> : null}

      <View style={styles.section}>
        <ThemedText type="heading">Reading Stats</ThemedText>
        <View style={[styles.stats, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
          <StatColumn icon="checkmark-done-outline" value={completed.length} label="Books Read" />
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <StatColumn icon="chatbox-ellipses-outline" value={quotes.data?.length ?? 0} label="Quotes Saved" onPress={() => router.push('/quotes')} />
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <StatColumn icon="documents-outline" value={pagesRead} label="Pages Read" />
        </View>
      </View>

      {completed.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader
            title="Completed Books"
            actionLabel={showAllDone ? 'Show less' : 'View All'}
            onAction={completed.length > 6 || showAllDone ? () => setShowAllDone((value) => !value) : undefined}
          />
          <View style={styles.covers}>
            {doneShown.map((p) => (
              <Pressable
                key={p.bookId}
                onPress={() => openDetails(p)}
                accessibilityRole="button"
                accessibilityLabel={`${p.book?.title ?? `Book #${p.bookId}`}, completed`}
                style={styles.coverItem}>
                <BookCover coverUrl={p.book?.coverUrl} isbn={p.book?.isbn} title={p.book?.title ?? `Book #${p.bookId}`} author={p.book?.authorName} width={96} />
                <ThemedText type="caption" numberOfLines={2} style={styles.coverTitle}>
                  {p.book?.title}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {others.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Currently reading" subtitle="Pick up where you left off" />
          {others.map((p) => (
            <ReadingProgressCard key={p.bookId} progress={p} onOpen={openReader} onDetails={openProgress} />
          ))}
        </View>
      ) : null}

      {recent.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Recently read" subtitle="Your latest reading sessions" />
          <View style={[styles.timeline, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
            {recent.map((p, index) => (
              <Pressable
                key={p.bookId}
                onPress={() => (p.canRead ? openProgress(p) : openDetails(p))}
                accessibilityRole="button"
                style={[styles.timelineRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}>
                <View style={[styles.dot, { backgroundColor: p.isCompleted ? theme.success : theme.primary }]} />
                <View style={styles.timelineText}>
                  <ThemedText type="bodyStrong" numberOfLines={1}>
                    {p.book?.title ?? `Book #${p.bookId}`}
                  </ThemedText>
                  <ThemedText type="caption" themeColor="textSecondary">
                    {p.isCompleted ? 'Finished' : `Page ${p.currentPage} of ${p.totalPages}`} · {formatRelative(p.lastReadAt)}
                  </ThemedText>
                </View>
                <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {latestQuotes.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Saved quotations" actionLabel="See all" onAction={() => router.push('/quotes')} />
          {latestQuotes.map((quote) => (
            <Pressable
              key={quote.quoteId}
              onPress={() => router.push('/quotes')}
              accessibilityRole="button"
              style={[styles.quote, Shadow.card, { backgroundColor: theme.backgroundElement, borderLeftColor: theme.accent }]}>
              <ThemedText type="reading" numberOfLines={3} style={styles.quoteText}>
                “{quote.text}”
              </ThemedText>
              <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
                {quote.bookTitle}
                {quote.pageNumber ? ` · page ${quote.pageNumber}` : ''}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingBottom: 40, gap: 24 },
  section: { gap: 12 },
  stats: { flexDirection: 'row', alignItems: 'stretch', borderRadius: Radius.lg, paddingVertical: 14 },
  statWrap: { flex: 1 },
  statColumn: { alignItems: 'center', gap: 3, paddingHorizontal: 4 },
  divider: { width: StyleSheet.hairlineWidth, marginVertical: 6 },
  covers: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  coverItem: { width: 96, gap: 6 },
  coverTitle: { lineHeight: 16 },
  timeline: { borderRadius: Radius.lg, overflow: 'hidden' },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  timelineText: { flex: 1, gap: 1 },
  quote: { padding: 14, gap: 8, borderRadius: Radius.lg, borderLeftWidth: 4 },
  quoteText: { fontSize: 15 },
});
