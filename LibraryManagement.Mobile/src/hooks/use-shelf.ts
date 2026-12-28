import { useQuery } from '@tanstack/react-query';

import { getBooksPage } from '@/services/bookService';
import type { BookFilters } from '@/types/api';

// One short row of books for a Home section (a single page; no scrolling for more).
// Keys start with 'books' so borrowing/returning refreshes them with the catalog.
export function useShelf(name: string, filters: BookFilters, pageSize = 10) {
  return useQuery({
    queryKey: ['books', 'shelf', name, filters, pageSize],
    queryFn: async () => (await getBooksPage(1, filters, pageSize)).items,
  });
}
