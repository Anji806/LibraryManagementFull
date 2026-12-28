import { FlatList, StyleSheet, View } from 'react-native';

import { SkeletonShelf } from './skeleton/layouts';
import type { Book } from '@/types/api';
import { BookCard } from './book-card';
import { ThemedText } from './themed-text';
import { Button } from './button';

type Props = {
  books?: Book[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onOpen: (book: Book) => void;
  emptyText: string;
  showYear?: boolean;
};

const CARD_WIDTH = 128;

// A horizontally scrolling row of book cards with its own loading, error and empty states.
export function BookShelf({ books, loading, error, onRetry, onOpen, emptyText, showYear }: Props) {
  if (loading) return <SkeletonShelf />;

  if (error) {
    return (
      <View style={styles.message}>
        <ThemedText themeColor="textSecondary">Could not load these books.</ThemedText>
        <Button title="Retry" variant="secondary" compact onPress={onRetry} />
      </View>
    );
  }

  if (!books?.length) {
    return (
      <View style={styles.message}>
        <ThemedText themeColor="textSecondary">{emptyText}</ThemedText>
      </View>
    );
  }

  return (
    <FlatList
      horizontal
      data={books}
      keyExtractor={(book) => String(book.bookId)}
      renderItem={({ item }) => <BookCard book={item} width={CARD_WIDTH} onPress={onOpen} showYear={showYear} />}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.list}
      ItemSeparatorComponent={() => <View style={styles.gap} />}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 20 },
  gap: { width: 14 },
  message: { paddingHorizontal: 20, gap: 10, alignItems: 'flex-start' },
});
