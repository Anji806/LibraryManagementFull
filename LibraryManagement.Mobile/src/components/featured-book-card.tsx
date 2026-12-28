import { StyleSheet, View } from 'react-native';

import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Book } from '@/types/api';
import { BookCover } from './book-cover';
import { Button } from './button';
import { ThemedText } from './themed-text';

type Props = {
  book: Book;
  onOpen: (book: Book) => void;
  /** Present only when the signed-in user may borrow and the book is available. */
  onBorrow?: (book: Book) => void;
  borrowing?: boolean;
};

// The hero card on Home: a picked book from the catalog, with its real introduction text.
export function FeaturedBookCard({ book, onOpen, onBorrow, borrowing }: Props) {
  const theme = useTheme();
  const blurb = book.previewIntroduction?.trim() || book.previewAbstract?.trim() || book.previewMotto?.trim();

  return (
    <View style={[styles.card, Shadow.floating, { backgroundColor: theme.primary }]}>
      <View style={styles.texts}>
        <ThemedText type="overline" style={{ color: theme.accent }}>
          Featured pick
        </ThemedText>
        <ThemedText type="title" numberOfLines={3} style={[styles.title, { color: theme.onPrimary }]}>
          {book.title}
        </ThemedText>
        <ThemedText type="caption" numberOfLines={1} style={{ color: theme.onPrimary, opacity: 0.8 }}>
          by {book.authorName}
        </ThemedText>
        {blurb ? (
          <ThemedText type="reading" numberOfLines={3} style={[styles.blurb, { color: theme.onPrimary }]}>
            {blurb}
          </ThemedText>
        ) : null}
        <View style={styles.actions}>
          <Button
            title="View details"
            compact
            variant="secondary"
            onPress={() => onOpen(book)}
            style={styles.action}
          />
          {onBorrow ? (
            <Button
              title="Borrow"
              compact
              icon="bookmark-outline"
              loading={borrowing}
              onPress={() => onBorrow(book)}
              style={[styles.action, { backgroundColor: theme.accent }]}
            />
          ) : null}
        </View>
      </View>
      <View style={styles.cover}>
        <BookCover coverUrl={book.coverUrl} isbn={book.isbn} title={book.title} author={book.authorName} width={112} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', borderRadius: Radius.xl, padding: 20, gap: 14, overflow: 'hidden' },
  texts: { flex: 1, gap: 6 },
  title: { fontSize: 24, lineHeight: 30 },
  blurb: { opacity: 0.85, marginTop: 4, fontSize: 13, lineHeight: 19 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  action: { paddingHorizontal: 14 },
  cover: { justifyContent: 'center', transform: [{ rotate: '5deg' }] },
});
