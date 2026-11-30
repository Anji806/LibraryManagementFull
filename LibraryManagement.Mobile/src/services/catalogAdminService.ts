import { Platform } from 'react-native';

import type { BookFileInfo } from '@/types/api';
import type { BookInput } from '@/types/staff';
import api from './api';

// ---- authors and categories (Admin manages them; everyone can read them) ----

export async function createAuthor(authorName: string): Promise<void> {
  await api.post('/authors', { authorName });
}
export async function updateAuthor(authorId: number, authorName: string): Promise<void> {
  await api.put(`/authors/${authorId}`, { authorName });
}
export async function deleteAuthor(authorId: number): Promise<void> {
  await api.delete(`/authors/${authorId}`);
}

export async function createCategory(categoryName: string): Promise<void> {
  await api.post('/categories', { categoryName });
}
export async function updateCategory(categoryId: number, categoryName: string): Promise<void> {
  await api.put(`/categories/${categoryId}`, { categoryName });
}
export async function deleteCategory(categoryId: number): Promise<void> {
  await api.delete(`/categories/${categoryId}`);
}

// ---- books (Admin and Librarian add and edit; only Admin deletes) ----

export async function createBook(input: BookInput): Promise<void> {
  await api.post('/books', input);
}
export async function updateBook(bookId: number, input: BookInput): Promise<void> {
  const { isbn: _isbn, ...rest } = input; // the API does not accept an ISBN change
  await api.put(`/books/${bookId}`, rest);
}
export async function deleteBook(bookId: number): Promise<void> {
  await api.delete(`/books/${bookId}`);
}

// ---- the book's PDF (Admin and Librarian; removing it is Admin only) ----

export type PickedPdf = { uri: string; name: string; mimeType?: string; size?: number; file?: Blob };

export async function uploadBookPdf(
  bookId: number,
  pdf: PickedPdf,
  options: { replace: boolean; onProgress?: (percent: number) => void },
): Promise<BookFileInfo> {
  const form = new FormData();
  if (Platform.OS === 'web' && pdf.file) {
    form.append('file', pdf.file, pdf.name);
  } else {
    // React Native uploads a file by its local URI.
    form.append('file', { uri: pdf.uri, name: pdf.name, type: pdf.mimeType ?? 'application/pdf' } as unknown as Blob);
  }

  const { data } = await api.request<BookFileInfo>({
    url: `/books/${bookId}/pdf`,
    method: options.replace ? 'PUT' : 'POST',
    data: form,
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 0, // a large book takes a while on a mobile connection
    transformRequest: (body) => body,
    onUploadProgress: (event) => {
      if (options.onProgress && event.total) options.onProgress(Math.round((event.loaded / event.total) * 100));
    },
  });
  return data;
}

export async function setBookPdfEnabled(bookId: number, isEnabled: boolean): Promise<void> {
  await api.patch(`/books/${bookId}/pdf`, { isEnabled });
}

export async function deleteBookPdf(bookId: number): Promise<void> {
  await api.delete(`/books/${bookId}/pdf`);
}
