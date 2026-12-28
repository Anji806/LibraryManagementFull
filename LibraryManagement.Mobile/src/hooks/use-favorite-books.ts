import { useQueries } from '@tanstack/react-query';

import { getBook } from '@/services/bookService';
import { useFavoritesStore } from '@/store/favoritesStore';
import type { Book } from '@/types/api';

// Loads the favorited books from the API, so availability is always current.
export function useFavoriteBooks() {
  const ids = useFavoritesStore((state) => state.ids);

  const results = useQueries({
    queries: ids.map((id) => ({ queryKey: ['book', id], queryFn: () => getBook(id), staleTime: 60_000 })),
  });

  const books = results.map((result) => result.data).filter((book): book is Book => Boolean(book));
  return {
    ids,
    books,
    isLoading: results.some((result) => result.isPending),
    hasError: results.some((result) => result.isError),
    refetch: () => Promise.all(results.map((result) => result.refetch())),
  };
}
