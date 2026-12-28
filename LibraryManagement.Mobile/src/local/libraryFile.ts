import { AxiosError, type AxiosAdapter, type AxiosResponse } from 'axios';
import * as DocumentPicker from 'expo-document-picker';

import { hashSecrets } from './accounts';
import { answer, readLibraryFile, type LibraryData } from './libraryData';
import { loadText, prunePhotos, readPicked, saveText } from './libraryStorage';

let library: LibraryData | null = null;

function getLibrary(): LibraryData | null {
  if (!library) {
    const saved = loadText();
    if (saved) library = readLibraryFile(saved, null);
  }
  return library;
}

/** Whether a data file has been chosen (and can still be read). */
export function hasLibrary(): boolean {
  try {
    return getLibrary() !== null;
  } catch {
    return false;
  }
}

export type LocalAccount = { userId: number; fullName: string; email: string };

/** The active accounts in the data on this phone. */
export function listAccounts(): LocalAccount[] {
  if (!hasLibrary() || !library) return [];
  return library.users.filter((u) => u.isActive).map(({ userId, fullName, email }) => ({ userId, fullName, email }));
}

/** Lets the user choose a data file. Returns the number of books now in the app, or null when cancelled. */
export async function chooseLibraryFile(): Promise<number | null> {
  // Any type: many Android file managers do not label .json files as JSON.
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*' });
  if (picked.canceled) return null;
  const next = readLibraryFile(await readPicked(picked.assets[0]), hasLibrary() ? library : null);
  saveText(JSON.stringify(next));
  library = next;
  return next.books.length;
}

/** Stands in for the network: answers the app's API requests from the data file. */
export function createFileAdapter(currentUserId: () => number | undefined): AxiosAdapter {
  return async (config) => {
    const path = config.url ?? '';
    let body: Record<string, unknown> | undefined = typeof config.data === 'string' ? JSON.parse(config.data) : undefined;
    const before = getLibrary();
    if (before && body && path.startsWith('/auth/')) body = await hashSecrets(before, path, body);

    const current = getLibrary(); // read again: it may have changed while hashing
    const { response, next } = current
      ? answer(current, {
          method: config.method ?? 'get',
          path,
          params: config.params,
          body,
          userId: currentUserId(),
        })
      : { response: { status: 409, data: { message: 'Choose a library data file first.' } }, next: null };

    if (next) {
      saveText(JSON.stringify(next));
      library = next;
      if (path.startsWith('/profile') || path.startsWith('/users')) prunePhotos(next.users.flatMap((u) => u.photo ?? []));
    }
    const result: AxiosResponse = { ...response, statusText: '', headers: {}, config };
    if (response.status >= 400) throw new AxiosError('Request refused', AxiosError.ERR_BAD_REQUEST, config, null, result);
    return result;
  };
}
