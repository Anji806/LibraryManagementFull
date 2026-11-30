import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { Fonts, Forest, Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ReadingProgress } from '@/types/api';
import { formatDate } from '@/utils/format';
import { formatRelative } from '@/utils/time';
import { BookCover } from '../book-cover';
import { Button } from '../button';
import { ThemedText } from '../themed-text';
import { ReadingProgressBar } from './reading-progress-bar';

type Props = {
  progress: ReadingProgress;
  /** hero: "Continue reading" banner · card: a book in progress · row: a compact line (completed, recent) */
  variant?: 'hero' | 'card' | 'row';
  onOpen: (progress: ReadingProgress) => void;
  onDetails?: (progress: ReadingProgress) => void;
};

export function progressSummary(p: ReadingProgress): string {
  if (p.isCompleted) return `Completed${p.completedAt ? ` ${formatDate(p.completedAt)}` : ''}`;
  return `Page ${p.currentPage} of ${p.totalPages} · ${Math.round(p.progressPercent)}%`;
}

export function ReadingProgressCard({ progress, variant = 'card', onOpen, onDetails }: Props) {
  const theme = useTheme();
  const title = progress.book?.title ?? `Book #${progress.bookId}`;
  const author = progress.book?.authorName;
  const fraction = progress.isCompleted ? 1 : progress.progressPercent / 100;
  const openLabel = progress.isCompleted ? 'Read again' : 'Resume reading';

  if (variant === 'hero') {
    return (
      <View style={[styles.hero, Shadow.floating, { backgroundColor: Forest.panel }]}>
        <Pressable onPress={() => (onDetails ?? onOpen)(progress)} accessibilityRole="button" accessibilityLabel={`${title}: reading progress`} style={styles.heroCover}>
          <BookCover coverUrl={progress.book?.coverUrl} isbn={progress.book?.isbn} title={title} author={author} width={92} />
        </Pressable>
        <View style={styles.heroBody}>
          <ThemedText style={{ color: Forest.textMuted, fontFamily: Fonts.medium, fontSize: 14 }}>Currently Reading</ThemedText>
          <ThemedText numberOfLines={2} style={{ color: Forest.text, fontFamily: Fonts.heading, fontSize: 24, lineHeight: 30 }}>
            {title}
          </ThemedText>
          {author ? (
            <ThemedText numberOfLines={1} style={{ color: Forest.textMuted, fontFamily: Fonts.body, fontSize: 14 }}>
              {author}
            </ThemedText>
          ) : null}
          <ThemedText style={{ color: Forest.text, fontFamily: Fonts.semibold, fontSize: 14, marginTop: 4 }}>{Math.round(progress.progressPercent)}% Completed</ThemedText>
          <ReadingProgressBar fraction={fraction} fillColor={Forest.fill} trackColor={Forest.track} />
          <ThemedText style={{ color: Forest.textMuted, fontFamily: Fonts.body, fontSize: 13 }}>
            Page {progress.currentPage} / {progress.totalPages} • {progress.pagesRemaining} pages left
          </ThemedText>
          <Pressable
            onPress={() => onOpen(progress)}
            accessibilityRole="button"
            accessibilityLabel={`Resume reading ${title}`}
            style={({ pressed }) => [styles.heroButton, pressed && { opacity: 0.85 }]}>
            <ThemedText style={{ color: Forest.text, fontFamily: Fonts.semibold, fontSize: 15 }}>Resume Reading</ThemedText>
            <Ionicons name="arrow-forward" size={18} color={Forest.text} />
          </Pressable>
        </View>
      </View>
    );
  }

  if (variant === 'row') {
    return (
      <Pressable
        onPress={() => (progress.isCompleted ? onDetails ?? onOpen : onOpen)(progress)}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${progressSummary(progress)}`}
        style={({ pressed }) => [styles.row, Shadow.card, { backgroundColor: theme.backgroundElement }, pressed && { opacity: 0.9 }]}>
        <BookCover coverUrl={progress.book?.coverUrl} isbn={progress.book?.isbn} title={title} author={author} width={44} elevated={false} />
        <View style={styles.rowText}>
          <ThemedText type="cardTitle" numberOfLines={1}>
            {title}
          </ThemedText>
          <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
            {progress.isCompleted ? progressSummary(progress) : `${progressSummary(progress)}`}
          </ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            Read {formatRelative(progress.lastReadAt)}
          </ThemedText>
        </View>
        {progress.isCompleted ? (
          <Ionicons name="checkmark-circle" size={22} color={theme.success} />
        ) : (
          <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
        )}
      </Pressable>
    );
  }

  return (
    <View style={[styles.card, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
      <Pressable
        onPress={() => (onDetails ?? onOpen)(progress)}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${progressSummary(progress)}`}
        style={styles.cardRow}>
        <BookCover coverUrl={progress.book?.coverUrl} isbn={progress.book?.isbn} title={title} author={author} width={64} />
        <View style={styles.cardText}>
          <ThemedText type="cardTitle" numberOfLines={2}>
            {title}
          </ThemedText>
          {author ? (
            <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
              {author}
            </ThemedText>
          ) : null}
          <View style={styles.cardBar}>
            <ReadingProgressBar fraction={fraction} />
          </View>
          <ThemedText type="captionStrong">{progressSummary(progress)}</ThemedText>
          {!progress.isCompleted ? (
            <ThemedText type="caption" themeColor="textSecondary">
              {progress.pagesRemaining} page{progress.pagesRemaining === 1 ? '' : 's'} left · read {formatRelative(progress.lastReadAt)}
            </ThemedText>
          ) : null}
        </View>
      </Pressable>
      {progress.canRead ? (
        <Button
          title={openLabel}
          icon="book-outline"
          variant={progress.isCompleted ? 'secondary' : 'primary'}
          compact
          onPress={() => onOpen(progress)}
        />
      ) : (
        <ThemedText type="caption" themeColor="textSecondary">
          The reading copy of this book is not available right now.
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', gap: 16, padding: 18, borderRadius: Radius.xl },
  heroCover: { justifyContent: 'center' },
  heroBody: { flex: 1, gap: 6 },
  heroButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'stretch',
    marginTop: 8,
    minHeight: 46,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderColor: Forest.border,
  },
  card: { padding: 14, gap: 12, borderRadius: Radius.lg },
  cardRow: { flexDirection: 'row', gap: 14 },
  cardText: { flex: 1, gap: 3 },
  cardBar: { marginVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: Radius.lg },
  rowText: { flex: 1, gap: 1 },
});
