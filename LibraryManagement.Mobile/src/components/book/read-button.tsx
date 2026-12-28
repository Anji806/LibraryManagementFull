import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { FILE_MODE } from '@/constants/config';
import { useBookFileInfo, useReadingProgress } from '@/hooks/use-reading';
import { useTheme } from '@/hooks/use-theme';
import type { Book } from '@/types/api';
import { formatRelative } from '@/utils/time';
import { Button } from '../button';
import { ReadingProgressBar } from '../reading/reading-progress-bar';
import { SkeletonBox, SkeletonGroup } from '../skeleton/skeleton';
import { ThemedText } from '../themed-text';

type ButtonProps = { book: Book; variant?: 'primary' | 'outline'; style?: React.ComponentProps<typeof Button>['style'] };

// "Start Reading" / "Resume Reading" / "Read Again", depending on where the reader is in this book. It stays
// disabled, with an honest label, when the book has no reading copy yet.
export function ReadButton({ book, variant = 'primary', style }: ButtonProps) {
  const info = useBookFileInfo(book.bookId);
  const progress = useReadingProgress(book.bookId);

  const open = () => router.push({ pathname: '/reader/[id]', params: { id: String(book.bookId) } });
  const kind = variant === 'outline' ? 'secondary' : 'primary';

  if (info.isPending || (info.data?.hasPdf && progress.isPending)) {
    return (
      <SkeletonGroup label="Loading reading options" style={style as never}>
        <SkeletonBox height={52} radius={999} />
      </SkeletonGroup>
    );
  }

  if (info.isError) {
    return <Button title="Try again" variant="secondary" icon="refresh-outline" onPress={() => void info.refetch()} style={style} />;
  }

  if (!info.data?.hasPdf) {
    if (FILE_MODE) return <Button title="No reading copy" variant="secondary" icon="book-outline" disabled style={style} />;
    return <Button title="Reading copy coming soon" variant="secondary" icon="book-outline" disabled style={style} />;
  }

  const saved = progress.data;
  const title = saved?.isCompleted ? 'Read Again' : saved ? 'Resume Reading' : 'Start Reading';
  return <Button title={title} icon="book-outline" variant={kind} onPress={open} style={style} />;
}

// A tappable summary of the reader's place, opening the full Reading Progress screen. Renders nothing before the
// reader has started (or when the book cannot be read).
export function ProgressStrip({ book }: { book: Book }) {
  const theme = useTheme();
  const progress = useReadingProgress(book.bookId);
  const saved = progress.data;

  if (!saved) return null;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/progress/[id]', params: { id: String(book.bookId) } })}
      accessibilityRole="button"
      accessibilityLabel={`Your reading progress: ${saved.isCompleted ? 'completed' : `${Math.round(saved.progressPercent)} percent`}. Open details.`}
      style={({ pressed }) => [styles.strip, { backgroundColor: theme.backgroundElement, borderColor: theme.border }, pressed && { opacity: 0.9 }]}>
      <View style={styles.stripText}>
        <View style={styles.stripLine}>
          <ThemedText type="captionStrong">{saved.isCompleted ? 'Completed' : `${Math.round(saved.progressPercent)}% completed`}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            {saved.isCompleted ? `${saved.totalPages} pages` : `Page ${saved.currentPage} / ${saved.totalPages}`} · {formatRelative(saved.lastReadAt)}
          </ThemedText>
        </View>
        <ReadingProgressBar fraction={saved.isCompleted ? 1 : saved.progressPercent / 100} height={6} />
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1 },
  stripText: { flex: 1, gap: 8 },
  stripLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
});
