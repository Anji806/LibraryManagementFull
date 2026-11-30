import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ProgressRing } from '@/components/reading/progress-ring';
import { SkeletonBox, SkeletonGroup } from '@/components/skeleton/skeleton';
import { EmptyView, ErrorView } from '@/components/state-views';
import { ThemedText } from '@/components/themed-text';
import { Fonts } from '@/constants/theme';
import { useBook } from '@/hooks/use-books';
import { useReadingProgress } from '@/hooks/use-reading';
import { useTheme } from '@/hooks/use-theme';
import { saveReadingProgress } from '@/services/readingService';
import { getApiErrorMessage } from '@/utils/errors';
import { formatRelative } from '@/utils/time';

function message(percent: number, completed: boolean): { title: string; text: string } {
  if (completed) return { title: 'Well done!', text: "You've finished this book." };
  if (percent >= 90) return { title: 'Almost there!', text: `You've completed ${percent}% of this book.` };
  if (percent >= 50) return { title: 'Great Progress!', text: `You've completed ${percent}% of this book.` };
  if (percent >= 20) return { title: 'Nice momentum', text: `You've completed ${percent}% of this book.` };
  return { title: 'A good start', text: `You've completed ${percent}% of this book.` };
}

// "Reading Progress": where the reader is in one book, with the ring, the page counts and the two actions.
export default function ReadingProgressScreen() {
  const theme = useTheme();
  const client = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookId = Number(id);
  const book = useBook(bookId);
  const progress = useReadingProgress(bookId);
  const [busy, setBusy] = useState(false);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/my-books'));
  const openReader = () => router.push({ pathname: '/reader/[id]', params: { id: String(bookId) } });

  const header = (
    <View style={styles.header}>
      <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel="Go back" style={styles.headerButton}>
        <Ionicons name="arrow-back" size={24} color={theme.text} />
      </Pressable>
      <ThemedText type="heading" accessibilityRole="header">
        Reading Progress
      </ThemedText>
      <View style={styles.headerButton} />
    </View>
  );

  if (progress.isPending) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
        {header}
        <SkeletonGroup label="Loading your progress" style={styles.skeleton}>
          <SkeletonBox width={120} height={90} radius={20} />
          <SkeletonBox width={180} height={26} radius={13} />
          <SkeletonBox width={150} height={150} radius={75} />
          <SkeletonBox height={52} radius={999} style={styles.fullWidth} />
        </SkeletonGroup>
      </SafeAreaView>
    );
  }

  if (progress.isError) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
        {header}
        <ErrorView message={getApiErrorMessage(progress.error, 'Could not load your progress.')} onRetry={() => void progress.refetch()} />
      </SafeAreaView>
    );
  }

  const saved = progress.data;
  if (!saved) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
        {header}
        <EmptyView icon="book-outline" title="You haven't started this book" message="Open it to begin. Your place is saved as you read." actionLabel="Start Reading" onAction={openReader} />
      </SafeAreaView>
    );
  }

  const percent = saved.isCompleted ? 100 : Math.round(saved.progressPercent);
  const { title, text } = message(percent, saved.isCompleted);

  async function setCompleted(value: boolean) {
    if (!saved) return;
    setBusy(true);
    try {
      const updated = await saveReadingProgress(bookId, { currentPage: saved.currentPage, isCompleted: value });
      client.setQueryData(['reading', 'progress', bookId], updated);
      await client.invalidateQueries({ queryKey: ['reading', 'list'] });
    } catch (error) {
      Alert.alert('Could not update your progress', getApiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      {header}
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* A small book between two leaves, with sparkles: a celebration made from icons, no picture needed. */}
        <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Ionicons name="leaf" size={44} color={theme.success} style={styles.leafLeft} />
          <Ionicons name="book" size={72} color={theme.primary} />
          <Ionicons name="leaf" size={44} color={theme.success} style={styles.leafRight} />
          <Ionicons name="sparkles" size={20} color={theme.accent} style={styles.sparkA} />
          <Ionicons name="sparkles" size={14} color={theme.accent} style={styles.sparkB} />
        </View>

        <View style={styles.titles}>
          <ThemedText type="title" themeColor="primary" style={styles.center}>
            {title}
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.center}>
            {text}
          </ThemedText>
          {book.data ? (
            <ThemedText type="captionStrong" numberOfLines={1} style={styles.center}>
              {book.data.title}
            </ThemedText>
          ) : null}
        </View>

        <ProgressRing percent={percent} size={160} strokeWidth={13} color={theme.primary} trackColor={theme.backgroundSelected}>
          <ThemedText style={{ fontFamily: Fonts.heading, fontSize: 38, lineHeight: 46 }}>{percent}%</ThemedText>
        </ProgressRing>

        <View style={styles.counts}>
          <View>
            <ThemedText type="bodyStrong">Page {saved.currentPage}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              of {saved.totalPages}
            </ThemedText>
          </View>
          <View style={styles.right}>
            <ThemedText type="bodyStrong">{saved.pagesRemaining}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              remaining
            </ThemedText>
          </View>
        </View>

        <ThemedText type="caption" themeColor="textSecondary" style={styles.center}>
          Last read {formatRelative(saved.lastReadAt)}
        </ThemedText>

        <View style={styles.actions}>
          {saved.canRead ? (
            <Button title={saved.isCompleted ? 'Read Again' : 'Continue Reading'} icon="arrow-forward" onPress={openReader} />
          ) : (
            <ThemedText type="caption" themeColor="textSecondary" style={styles.center}>
              The reading copy of this book is not available right now.
            </ThemedText>
          )}
          <Button
            title={saved.isCompleted ? 'Mark as Not Completed' : 'Mark as Completed'}
            icon="checkmark-circle-outline"
            variant="secondary"
            loading={busy}
            onPress={() => void setCompleted(!saved.isCompleted)}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { alignItems: 'center', gap: 20, padding: 24, paddingBottom: 40 },
  skeleton: { alignItems: 'center', gap: 22, padding: 24 },
  fullWidth: { alignSelf: 'stretch' },
  art: { width: 190, height: 110, alignItems: 'center', justifyContent: 'center' },
  leafLeft: { position: 'absolute', left: 10, top: 36, transform: [{ rotate: '-35deg' }] },
  leafRight: { position: 'absolute', right: 10, top: 36, transform: [{ rotate: '35deg' }, { scaleX: -1 }] },
  sparkA: { position: 'absolute', top: 6, right: 34 },
  sparkB: { position: 'absolute', top: 18, left: 34 },
  titles: { alignItems: 'center', gap: 4 },
  center: { textAlign: 'center' },
  counts: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between' },
  right: { alignItems: 'flex-end' },
  actions: { alignSelf: 'stretch', gap: 12, marginTop: 6 },
});
