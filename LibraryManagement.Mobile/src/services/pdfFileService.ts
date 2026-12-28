import { Directory, File, Paths } from 'expo-file-system';

import { API_URL } from '@/constants/config';
import { useAuthStore } from '@/store/authStore';

// Downloaded PDFs live in the app's cache folder, one file per book and PDF version. A new version is a new
// file name, so a replaced PDF is fetched again and the old copy removed. The OS may clear the cache; the next
// read simply downloads it again.

function folder(): Directory {
  const dir = new Directory(Paths.cache, 'book-pdfs');
  if (!dir.exists) dir.create();
  return dir;
}

const nameFor = (bookId: number, version: number) => `book-${bookId}-v${version}.pdf`;

export function getCachedPdf(bookId: number, version: number): File | null {
  const file = new File(folder(), nameFor(bookId, version));
  return file.exists && file.size > 0 ? file : null;
}

function removeOldVersions(bookId: number, keep: string) {
  try {
    for (const item of folder().list()) {
      if (item instanceof File && item.name.startsWith(`book-${bookId}-v`) && item.name !== keep) item.delete();
    }
  } catch {
    /* clean-up is best effort */
  }
}

/**
 * Makes sure this PDF version is on the phone and returns it. The download goes through the authenticated API
 * (never a public link). It is written under a temporary name first, so an interrupted download never leaves a
 * half file that looks complete.
 */
export async function ensurePdf(bookId: number, version: number, onProgress?: (fraction: number) => void): Promise<File> {
  const cached = getCachedPdf(bookId, version);
  if (cached) return cached;

  const token = useAuthStore.getState().token;
  const finalName = nameFor(bookId, version);
  const partial = new File(folder(), `${finalName}.part`);
  if (partial.exists) partial.delete();

  const task = File.createDownloadTask(`${API_URL}/books/${bookId}/pdf`, partial, {
    headers: token ? { Authorization: `Bearer ${token}`, Accept: 'application/pdf' } : { Accept: 'application/pdf' },
    onProgress: ({ bytesWritten, totalBytes }) => {
      if (onProgress && totalBytes > 0) onProgress(Math.min(1, bytesWritten / totalBytes));
    },
  });

  try {
    await task.downloadAsync();
  } catch (error) {
    if (partial.exists) partial.delete();
    throw error;
  }

  // A rejected request can still leave a small error body on disk; a real PDF starts with "%PDF-".
  const header = partial.bytesSync().slice(0, 5);
  const isPdf = header.length === 5 && String.fromCharCode(...header) === '%PDF-';
  if (!isPdf) {
    const detail = partial.exists ? partial.textSync().slice(0, 200) : '';
    if (partial.exists) partial.delete();
    throw new Error(/Borrow this book/i.test(detail) ? 'Borrow this book to read it.' : 'The book could not be downloaded.');
  }

  const final = new File(folder(), finalName);
  if (final.exists) final.delete();
  partial.move(final);
  removeOldVersions(bookId, finalName);
  return final;
}

/** Removes the downloaded copy of one book (used when the reading copy is gone). */
export function clearCachedPdf(bookId: number) {
  removeOldVersions(bookId, '');
}
