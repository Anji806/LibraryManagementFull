import { isAxiosError } from 'axios';

import type { BookFileInfo, Quote, ReadingProgress } from '@/types/api';
import api from './api';

// ---- the book's PDF ----

export async function getBookFileInfo(bookId: number): Promise<BookFileInfo> {
  const { data } = await api.get<BookFileInfo>(`/books/${bookId}/pdf/info`);
  return data;
}

// ---- reading progress (always the signed-in user's own) ----

export async function getReadingProgressList(): Promise<ReadingProgress[]> {
  const { data } = await api.get<ReadingProgress[]>('/reading-progress');
  return data;
}

/** null when the user has not started the book. */
export async function getReadingProgress(bookId: number): Promise<ReadingProgress | null> {
  try {
    const { data } = await api.get<ReadingProgress>(`/reading-progress/${bookId}`);
    return data;
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 404) return null;
    throw error;
  }
}

export async function saveReadingProgress(
  bookId: number,
  body: { currentPage: number; totalPages?: number; isCompleted?: boolean },
): Promise<ReadingProgress> {
  const { data } = await api.put<ReadingProgress>(`/reading-progress/${bookId}`, body);
  return data;
}

export async function resetReadingProgress(bookId: number): Promise<void> {
  await api.delete(`/reading-progress/${bookId}`);
}

// ---- quotes ----

export async function getQuotes(bookId?: number): Promise<Quote[]> {
  const { data } = await api.get<Quote[]>('/quotes', { params: { bookId } });
  return data;
}

export async function createQuote(body: { bookId: number; text: string; pageNumber?: number; note?: string }): Promise<Quote> {
  const { data } = await api.post<Quote>('/quotes', body);
  return data;
}

export async function updateQuoteNote(quoteId: number, note: string): Promise<Quote> {
  const { data } = await api.put<Quote>(`/quotes/${quoteId}`, { note });
  return data;
}

export async function deleteQuote(quoteId: number): Promise<void> {
  await api.delete(`/quotes/${quoteId}`);
}
