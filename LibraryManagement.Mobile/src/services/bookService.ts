import { PAGE_SIZE } from '@/constants/config';
import type { Author, Book, BookFilters, BooksPage, BookStats, Category } from '@/types/api';
import api from './api';

export async function getBooksPage(
  page: number,
  filters: BookFilters = {},
  pageSize: number = PAGE_SIZE,
): Promise<BooksPage> {
  const { data } = await api.get<BooksPage>('/books/paged', {
    params: {
      page,
      pageSize,
      sort: filters.sort,
      search: filters.search || undefined,
      authorIds: filters.authorIds?.length ? filters.authorIds : undefined,
      categoryIds: filters.categoryIds?.length ? filters.categoryIds : undefined,
      availableOnly: filters.availableOnly || undefined,
    },
    // authorIds=1&authorIds=2 (axios would otherwise send authorIds[]=1, which the API does not read)
    paramsSerializer: { indexes: null },
  });
  return data;
}

export async function getBook(id: number): Promise<Book> {
  const { data } = await api.get<Book>(`/books/${id}`);
  return data;
}

export async function getAuthors(): Promise<Author[]> {
  const { data } = await api.get<Author[]>('/authors', { skipAuth: true });
  return data;
}

export async function getCategories(): Promise<Category[]> {
  const { data } = await api.get<Category[]>('/categories', { skipAuth: true });
  return data;
}

// Library totals (titles and copies) for the Overview, computed on the server.
export async function getBookStats(): Promise<BookStats> {
  const { data } = await api.get<BookStats>('/books/stats');
  return data;
}
