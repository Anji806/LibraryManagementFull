import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  createQuote,
  deleteQuote,
  getBookFileInfo,
  getQuotes,
  getReadingProgress,
  getReadingProgressList,
  resetReadingProgress,
  updateQuoteNote,
} from '@/services/readingService';

// ---- the book's PDF ----

/** Whether the book has a reading copy, and how long it is. */
export function useBookFileInfo(bookId: number) {
  return useQuery({
    queryKey: ['book-file', bookId],
    queryFn: () => getBookFileInfo(bookId),
    enabled: Number.isFinite(bookId),
    staleTime: 60_000,
  });
}

// ---- reading progress ----

export function useReadingProgressList() {
  return useQuery({ queryKey: ['reading', 'list'], queryFn: getReadingProgressList });
}

export function useReadingProgress(bookId: number) {
  return useQuery({
    queryKey: ['reading', 'progress', bookId],
    queryFn: () => getReadingProgress(bookId),
    enabled: Number.isFinite(bookId),
  });
}

export function useResetProgress() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (bookId: number) => resetReadingProgress(bookId),
    onSuccess: () => client.invalidateQueries({ queryKey: ['reading'] }),
  });
}

// ---- quotes ----

export function useQuotes(bookId?: number) {
  return useQuery({ queryKey: ['quotes', bookId ?? 'all'], queryFn: () => getQuotes(bookId) });
}

export function useCreateQuote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: createQuote,
    onSuccess: () => client.invalidateQueries({ queryKey: ['quotes'] }),
  });
}

export function useUpdateQuoteNote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ quoteId, note }: { quoteId: number; note: string }) => updateQuoteNote(quoteId, note),
    onSuccess: () => client.invalidateQueries({ queryKey: ['quotes'] }),
  });
}

export function useDeleteQuote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (quoteId: number) => deleteQuote(quoteId),
    onSuccess: () => client.invalidateQueries({ queryKey: ['quotes'] }),
  });
}
