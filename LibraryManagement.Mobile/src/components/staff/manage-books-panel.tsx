import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { SearchBar } from '@/components/search-bar';
import { SkeletonStaffRows } from '@/components/skeleton/staff-skeleton';
import { EmptyView, ErrorView } from '@/components/state-views';
import { ThemedText } from '@/components/themed-text';
import { useBooks } from '@/hooks/use-books';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { deleteBook } from '@/services/catalogAdminService';
import { useAuthStore } from '@/store/authStore';
import type { Book } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';
import { BookFormSheet } from './book-form-sheet';
import { FILE_MODE } from '@/constants/config';
import { BookPdfSheet } from './book-pdf-sheet';
import { StaffRow } from './staff-row';

type Sheet = { kind: 'form'; book?: Book } | { kind: 'pdf'; book: Book } | null;

// "Manage books": the catalog with add, edit, PDF and (Admin only) delete.
export function ManageBooksPanel() {
  const client = useQueryClient();
  const canDelete = useAuthStore((state) => state.user?.role) === 'Admin';
  const [input, setInput] = useState('');
  const [sheet, setSheet] = useState<Sheet>(null);

  const search = useDebouncedValue(input.trim(), 300);
  const books = useBooks({ search });

  const loadMore = () => {
    if (books.hasNextPage && !books.isFetchingNextPage && !books.isFetching) void books.fetchNextPage();
  };

  const confirmDelete = useCallback(
    (book: Book) => {
      Alert.alert('Delete this book?', `"${book.title}" will be removed from the catalog. Books with borrowing history cannot be deleted.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteBook(book.bookId)
              .then(() => client.invalidateQueries({ queryKey: ['books'] }))
              .catch((error: unknown) => Alert.alert('The book could not be deleted', getApiErrorMessage(error)));
          },
        },
      ]);
    },
    [client],
  );

  return (
    <View style={styles.fill}>
      <View style={styles.tools}>
        <SearchBar value={input} onChangeText={setInput} />
        <Button title="Add a book" icon="add" onPress={() => setSheet({ kind: 'form' })} />
        <ThemedText type="caption" themeColor="textSecondary">
          {books.isPending ? ' ' : `${books.totalCount} book${books.totalCount === 1 ? '' : 's'}`}
        </ThemedText>
      </View>

      {books.isPending ? (
        <View style={styles.pad}>
          <SkeletonStaffRows count={6} actions={canDelete ? 3 : 2} label="Loading books" />
        </View>
      ) : books.isError && books.books.length === 0 ? (
        <ErrorView message={getApiErrorMessage(books.error, 'Could not load books.')} onRetry={() => void books.refetch()} />
      ) : (
        <FlatList
          data={books.books}
          keyExtractor={(book) => String(book.bookId)}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.gap} />}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          onRefresh={() => void books.refetch()}
          refreshing={books.isRefetching && !books.isFetchingNextPage}
          style={books.isPlaceholderData ? styles.dimmed : undefined}
          renderItem={({ item }) => (
            <StaffRow
              title={item.title}
              subtitle={`${item.authorName} · ${item.categoryName}`}
              detail={`${item.availableCopies}/${item.totalCopies} available · ${item.publishedYear}`}
              actions={[
                { icon: 'create-outline', label: 'Edit book', onPress: () => setSheet({ kind: 'form', book: item }) },
                ...(FILE_MODE ? [] : [{ icon: 'document-text-outline' as const, label: 'Manage PDF of', onPress: () => setSheet({ kind: 'pdf', book: item }) }]),
                ...(canDelete ? [{ icon: 'trash-outline' as const, label: 'Delete book', tone: 'danger' as const, onPress: () => confirmDelete(item) }] : []),
              ]}
            />
          )}
          ListEmptyComponent={
            <EmptyView
              icon="book-outline"
              title={search ? 'No matching books' : 'No books yet'}
              message={search ? 'Try a different search.' : 'Use "Add a book" to create one.'}
            />
          }
          ListFooterComponent={books.isFetchingNextPage ? <SkeletonStaffRows count={2} actions={canDelete ? 3 : 2} label="Loading more books" /> : undefined}
        />
      )}

      {sheet?.kind === 'form' ? (
        <BookFormSheet
          key={sheet.book?.bookId ?? 'new'}
          book={sheet.book}
          onClose={() => setSheet(null)}
          onSaved={(message) => {
            setSheet(null);
            Alert.alert(message);
          }}
        />
      ) : null}
      {sheet?.kind === 'pdf' ? <BookPdfSheet key={sheet.book.bookId} book={sheet.book} canRemove={canDelete} onClose={() => setSheet(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tools: { paddingHorizontal: 20, paddingBottom: 12, gap: 10 },
  pad: { paddingHorizontal: 20 },
  list: { paddingHorizontal: 20, paddingBottom: 40, flexGrow: 1 },
  gap: { height: 10 },
  dimmed: { opacity: 0.55 },
});
