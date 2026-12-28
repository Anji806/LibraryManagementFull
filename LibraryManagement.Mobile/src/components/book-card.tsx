import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Book } from '@/types/api';
import { AvailabilityBadge } from './availability-badge';
import { BookCover } from './book-cover';
import { FavoriteButton } from './favorite-button';
import { ThemedText } from './themed-text';

type Props = {
  book: Book;
  width: number;
  onPress: (book: Book) => void;
  /** Shows the published year instead of availability (new arrivals). */
  showYear?: boolean;
};

// Vertical card: cover with a heart in the corner, then title, author and availability.
function BookCardBase({ book, width, onPress, showYear }: Props) {
  return (
    <View style={{ width }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${book.title} by ${book.authorName}. ${
          book.availableCopies > 0 ? 'Available' : 'Not available'
        }`}
        onPress={() => onPress(book)}
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        <BookCover
          coverUrl={book.coverUrl}
          isbn={book.isbn}
          title={book.title}
          author={book.authorName}
          width={width}
        />
        <View style={styles.info}>
          <ThemedText type="cardTitle" numberOfLines={2} style={styles.title}>
            {book.title}
          </ThemedText>
          <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
            {book.authorName}
          </ThemedText>
          {showYear ? (
            <ThemedText type="caption" themeColor="textSecondary">
              {book.publishedYear}
            </ThemedText>
          ) : (
            <View style={styles.badge}>
              <AvailabilityBadge book={book} />
            </View>
          )}
        </View>
      </Pressable>
      {/* A sibling of the card's button, not a child: a button inside a button is invalid on the web. */}
      <View style={styles.heart}>
        <FavoriteButton bookId={book.bookId} title={book.title} size={32} />
      </View>
    </View>
  );
}

export const BookCard = memo(BookCardBase);

const styles = StyleSheet.create({
  pressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  heart: { position: 'absolute', top: 8, right: 8 },
  info: { paddingTop: 10, gap: 2 },
  title: { minHeight: 40 },
  badge: { marginTop: 6 },
});
