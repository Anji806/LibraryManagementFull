import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAxiosError } from 'axios';

import { saveReadingProgress } from './readingService';

// The last page a reader reached is written here before it is sent, and removed once the server has it.
// If the phone is offline, the app is closed, or the request fails, the position is still on the phone and is
// sent the next time the reader (or the app) starts. Nothing is lost silently.

export type PendingProgress = { page: number; isCompleted?: boolean; savedAt: number };

const PREFIX = 'reading.pending.v1.';
const keyFor = (userId: number, bookId: number) => `${PREFIX}${userId}.${bookId}`;

export async function storePending(userId: number, bookId: number, value: Omit<PendingProgress, 'savedAt'>) {
  try {
    await AsyncStorage.setItem(keyFor(userId, bookId), JSON.stringify({ ...value, savedAt: Date.now() }));
  } catch {
    /* storage full or unavailable: the in-memory copy and the retry still work */
  }
}

export async function loadPending(userId: number, bookId: number): Promise<PendingProgress | null> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId, bookId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingProgress;
    return typeof parsed.page === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

export async function clearPending(userId: number, bookId: number) {
  try {
    await AsyncStorage.removeItem(keyFor(userId, bookId));
  } catch {
    /* ignore */
  }
}

// A rejected request (bad page, the book has no reading copy any more...) will never succeed on retry.
export function isPermanentFailure(error: unknown): boolean {
  if (!isAxiosError(error) || !error.response) return false;
  const status = error.response.status;
  return status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;
}

/** Sends every position that is still waiting (from an earlier session or an offline stretch). */
export async function flushAllPending(userId: number): Promise<number> {
  let sent = 0;
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(`${PREFIX}${userId}.`));
    for (const key of keys) {
      const bookId = Number(key.slice(`${PREFIX}${userId}.`.length));
      const pending = await loadPending(userId, bookId);
      if (!pending || !Number.isFinite(bookId)) continue;
      try {
        await saveReadingProgress(bookId, { currentPage: pending.page, isCompleted: pending.isCompleted });
        await clearPending(userId, bookId);
        sent++;
      } catch (error) {
        if (isPermanentFailure(error)) await clearPending(userId, bookId);
      }
    }
  } catch {
    /* nothing to flush */
  }
  return sent;
}
