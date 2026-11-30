import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { getAuthors, getBook, getBooksPage, getCategories } from '@/services/bookService';
import type { Book, BookFilters } from '@/types/api';

// The catalog, one server page at a time. The filters are part of the query key, so changing the
// search or a filter starts again from page 1 (the old list stays visible while the new one loads).
export function useBooks(filters: BookFilters) {
  const query = useInfiniteQuery({
    queryKey: ['books', filters],
    queryFn: ({ pageParam }) => getBooksPage(pageParam, filters),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });

  // A book added while scrolling can shift a page boundary, so drop repeats by id.
  const seen = new Set<number>();
  const books: Book[] = [];
  for (const page of query.data?.pages ?? []) {
    for (const book of page.items) {
      if (!seen.has(book.bookId)) {
        seen.add(book.bookId);
        books.push(book);
      }
    }
  }

  return { ...query, books, totalCount: query.data?.pages[0]?.totalCount ?? 0 };
}

export function useBook(id: number) {
  return useQuery({ queryKey: ['book', id], queryFn: () => getBook(id), enabled: Number.isFinite(id) });
}

export function useAuthors() {
  return useQuery({ queryKey: ['authors'], queryFn: getAuthors, staleTime: 10 * 60 * 1000 });
}

export function useCategories() {
  return useQuery({ queryKey: ['categories'], queryFn: getCategories, staleTime: 10 * 60 * 1000 });
}
