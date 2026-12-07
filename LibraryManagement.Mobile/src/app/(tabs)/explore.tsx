import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { useQuickActionBack } from '@/store/navStore';
import { BookCard } from '@/components/book-card';
import { CategoryChip } from '@/components/category-chip';
import { FilterSheet, NO_FILTERS, toggleId, type CatalogFilters } from '@/components/filter-sheet';
import { SearchBar } from '@/components/search-bar';
import { SkeletonBookGrid } from '@/components/skeleton/layouts';
import { EmptyView, ErrorView } from '@/components/state-views';
import { ThemedText } from '@/components/themed-text';
import { Radius, Shadow } from '@/constants/theme';
import { useBooks, useCategories } from '@/hooks/use-books';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useTheme } from '@/hooks/use-theme';
import type { Book, BookSort } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';

type Params = { categoryId?: string; q?: string; focus?: string; available?: string; sort?: string };

const SIDE = 20;
const GAP = 16;

// Links from Home (a category, "See all", the search bar) arrive as route params; a new set of
// params remounts the screen with those filters applied.
export default function ExploreScreen() {
  const params = useLocalSearchParams<Params>();
  const key = [params.categoryId, params.q, params.available, params.sort, params.focus].join('|');
  return <ExploreContent key={key} params={params} />;
}

function ExploreContent({ params }: { params: Params }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const cardWidth = Math.floor((width - SIDE * 2 - GAP) / 2);

  const [input, setInput] = useState(params.q ?? '');
  const [filters, setFilters] = useState<CatalogFilters>({
    authorIds: [],
    categoryIds: params.categoryId ? [Number(params.categoryId)] : [],
    availableOnly: params.available === '1',
    sort: params.sort === 'newest' || params.sort === 'title' ? (params.sort as BookSort) : undefined,
  });
  const [sheetOpen, setSheetOpen] = useState(false);
  const onBack = useQuickActionBack();

  // The server searches as you type (after a short pause).
  const search = useDebouncedValue(input.trim(), 300);
  const books = useBooks({ search, ...filters });
  const categories = useCategories();

  // Each kind of filter counts once, however many authors or categories are chosen in it.
  const activeCount =
    (filters.sort ? 1 : 0) +
    (filters.availableOnly ? 1 : 0) +
    (filters.authorIds.length ? 1 : 0) +
    (filters.categoryIds.length ? 1 : 0);
  const filtered = !!search || activeCount > 0;

  const openBook = useCallback((book: Book) => {
    router.push({ pathname: '/book/[id]', params: { id: String(book.bookId) } });
  }, []);

  // One request at a time: ignore the scroll event while a page is already loading.
  const loadMore = () => {
    if (books.hasNextPage && !books.isFetchingNextPage && !books.isFetching) void books.fetchNextPage();
  };

  const searching = books.isPlaceholderData;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.header}>
        <AppHeader
          title="Explore"
          subtitle={books.isPending ? ' ' : `${books.totalCount} book${books.totalCount === 1 ? '' : 's'}`}
          onBack={onBack}
        />
        <SearchBar
          value={input}
          onChangeText={setInput}
          autoFocus={params.focus === '1'}
          trailing={
            <Pressable
              onPress={() => setSheetOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Sort and filter${activeCount ? `, ${activeCount} active` : ''}`}
              style={[
                styles.filter,
                Shadow.card,
                { backgroundColor: activeCount ? theme.primary : theme.backgroundElement },
              ]}>
              <Ionicons name="options-outline" size={22} color={activeCount ? theme.onPrimary : theme.text} />
            </Pressable>
          }
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <CategoryChip label="All" selected={filters.categoryIds.length === 0} onPress={() => setFilters({ ...filters, categoryIds: [] })} />
          {categories.data?.map((category) => (
            <CategoryChip
              key={category.categoryId}
              label={category.categoryName}
              selected={filters.categoryIds.includes(category.categoryId)}
              onPress={() => setFilters({ ...filters, categoryIds: toggleId(filters.categoryIds, category.categoryId) })}
            />
          ))}
        </ScrollView>
      </View>

      {books.isPending ? (
        <SkeletonBookGrid count={6} cardWidth={cardWidth} />
      ) : books.isError && books.books.length === 0 ? (
        <ErrorView message={getApiErrorMessage(books.error, 'Could not load books.')} onRetry={() => books.refetch()} />
      ) : (
        <FlatList
          key="grid"
          data={books.books}
          numColumns={2}
          keyExtractor={(book) => String(book.bookId)}
          renderItem={({ item }) => <BookCard book={item} width={cardWidth} onPress={openBook} />}
          columnWrapperStyle={styles.columns}
          contentContainerStyle={styles.list}
          style={searching ? styles.dimmed : undefined}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          onRefresh={() => books.refetch()}
          refreshing={books.isRefetching && !books.isFetchingNextPage}
          ListEmptyComponent={
            <EmptyView
              icon="search-outline"
              title={filtered ? 'No matching books' : 'No books yet'}
              message={filtered ? 'Try a different search or clear the filters.' : 'The catalog is empty.'}
              actionLabel={filtered ? 'Clear filters' : undefined}
              onAction={() => {
                setInput('');
                setFilters(NO_FILTERS);
              }}
            />
          }
          ListFooterComponent={
            books.isFetchingNextPage ? (
              <SkeletonBookGrid count={2} cardWidth={cardWidth} label="Loading more books" />
            ) : books.isError && books.books.length > 0 ? (
              <Pressable onPress={() => books.fetchNextPage()} style={styles.footer}>
                <ThemedText type="caption" themeColor="danger">
                  Could not load more books. Tap to retry.
                </ThemedText>
              </Pressable>
            ) : books.books.length > 0 && !books.hasNextPage ? (
              <ThemedText type="caption" themeColor="textSecondary" style={styles.end}>
                You have reached the end of the catalog.
              </ThemedText>
            ) : undefined
          }
        />
      )}

      <FilterSheet
        visible={sheetOpen}
        value={filters}
        onChange={setFilters}
        onClose={() => setSheetOpen(false)}
        resultCount={books.isPending ? undefined : books.totalCount}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: SIDE, paddingTop: 8, paddingBottom: 12, gap: 14 },
  filter: { width: 52, height: 52, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  chips: { gap: 8, paddingRight: SIDE },
  columns: { gap: GAP },
  list: { paddingHorizontal: SIDE, paddingBottom: 32, gap: 22, flexGrow: 1 },
  dimmed: { opacity: 0.55 },
  footer: { paddingVertical: 20, alignItems: 'center' },
  end: { textAlign: 'center', paddingVertical: 20 },
});
