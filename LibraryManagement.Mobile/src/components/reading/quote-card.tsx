import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { Fonts, Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Quote } from '@/types/api';
import { formatDate } from '@/utils/format';
import { BookCover } from '../book-cover';
import { ThemedText } from '../themed-text';

type Props = {
  quote: Quote;
  /** The book's cover beside the passage (hidden when quotes are already grouped under their book). */
  showCover?: boolean;
  onOpen: (quote: Quote) => void;
  onEditNote: (quote: Quote) => void;
  onShare: (quote: Quote) => void;
  onDelete: (quote: Quote) => void;
};

// A saved quotation: the cover, the passage, its page, the reader's own note, and four actions along the bottom.
export function QuoteCard({ quote, showCover = true, onOpen, onEditNote, onShare, onDelete }: Props) {
  const theme = useTheme();

  const action = (icon: keyof typeof Ionicons.glyphMap, label: string, onPress: () => void, color?: string) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={10} style={styles.action}>
      <Ionicons name={icon} size={21} color={color ?? theme.text} />
    </Pressable>
  );

  return (
    <View style={[styles.card, Shadow.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <Pressable
        onPress={() => onOpen(quote)}
        accessibilityRole="button"
        accessibilityLabel={`Open the book${quote.pageNumber ? ` at page ${quote.pageNumber}` : ''}`}
        style={styles.top}>
        {showCover ? <BookCover coverUrl={quote.coverUrl} isbn={quote.isbn} title={quote.bookTitle} author={quote.authorName} width={64} elevated={false} /> : null}
        <View style={styles.textBox}>
          <ThemedText style={styles.text}>“{quote.text}”</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            — {quote.pageNumber ? `Page ${quote.pageNumber}` : quote.bookTitle}
            {` · ${formatDate(quote.createdAt)}`}
          </ThemedText>
        </View>
      </Pressable>

      {quote.note ? (
        <>
          <View style={[styles.rule, { backgroundColor: theme.border }]} />
          <View style={styles.note}>
            <Ionicons name="create-outline" size={15} color={theme.textSecondary} style={styles.noteIcon} />
            <ThemedText type="caption" themeColor="textSecondary" style={styles.noteText}>
              {quote.note}
            </ThemedText>
          </View>
        </>
      ) : null}

      <View style={styles.actions}>
        {action('bookmark-outline', 'Open the book at this page', () => onOpen(quote))}
        {action('share-outline', 'Share this quote', () => onShare(quote))}
        {action('create-outline', quote.note ? 'Edit note' : 'Add a note', () => onEditNote(quote))}
        {action('trash-outline', 'Delete this quote', () => onDelete(quote), theme.danger)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 12 },
  top: { flexDirection: 'row', gap: 14 },
  textBox: { flex: 1, gap: 8, justifyContent: 'center' },
  text: { fontFamily: Fonts.heading, fontSize: 19, lineHeight: 28 },
  rule: { height: StyleSheet.hairlineWidth },
  note: { flexDirection: 'row', gap: 8 },
  noteIcon: { marginTop: 2 },
  noteText: { flex: 1, lineHeight: 19 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 26, paddingTop: 2 },
  action: { padding: 2 },
});
