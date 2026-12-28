import { router } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { BookCard } from '@/components/book-card';
import { SkeletonBookGrid } from '@/components/skeleton/layouts';
import { EmptyView, ErrorView } from '@/components/state-views';
import { useFavoriteBooks } from '@/hooks/use-favorite-books';
import { useTheme } from '@/hooks/use-theme';
import type { Book } from '@/types/api';

const SIDE = 20;
const GAP = 16;

export default function FavoritesScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const cardWidth = Math.floor((width - SIDE * 2 - GAP) / 2);
  const favorites = useFavoriteBooks();

  const openBook = useCallback((book: Book) => {
    router.push({ pathname: '/book/[id]', params: { id: String(book.bookId) } });
  }, []);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.header}>
        <AppHeader title="Favorites" subtitle="Saved on this device" />
      </View>

      {favorites.ids.length > 0 && favorites.isLoading && favorites.books.length === 0 ? (
        <SkeletonBookGrid count={Math.min(favorites.ids.length, 6)} cardWidth={cardWidth} label="Loading favorites" />
      ) : favorites.hasError && favorites.books.length === 0 && favorites.ids.length > 0 ? (
        <ErrorView message="Your favorite books could not be loaded." onRetry={() => void favorites.refetch()} />
      ) : (
        <FlatList
          key="grid"
          data={favorites.books}
          numColumns={2}
          keyExtractor={(book) => String(book.bookId)}
          renderItem={({ item }) => <BookCard book={item} width={cardWidth} onPress={openBook} />}
          columnWrapperStyle={styles.columns}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <EmptyView
              icon="heart-outline"
              title="No favorites yet"
              message="Tap the heart on any book to keep it here for later."
              actionLabel="Discover books"
              onAction={() => router.navigate('/explore')}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: SIDE, paddingTop: 8, paddingBottom: 12 },
  columns: { gap: GAP },
  list: { paddingHorizontal: SIDE, paddingBottom: 32, gap: 22, flexGrow: 1 },
});
