import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { clearPending, isPermanentFailure, storePending } from '@/services/pendingProgress';
import { saveReadingProgress } from '@/services/readingService';

export type SyncStatus = 'idle' | 'saving' | 'saved' | 'offline';

const SAVE_DELAY_MS = 1500;   // wait for the reader to settle on a page before calling the API
const RETRY_DELAY_MS = 20_000;

/**
 * Saves the reader's position for one book. Turning pages quickly sends a single request after the reader stops;
 * the latest page is also kept on the phone until the server confirms it, so a dropped connection or a closed app
 * never loses it. The position is sent again on its own when the network comes back.
 */
export function useProgressSync(bookId: number, userId: number) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SyncStatus>('idle');

  const latest = useRef<{ page: number; completed?: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const again = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => undefined);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    if (retryTimer.current) clearTimeout(retryTimer.current);
    const payload = latest.current;
    if (!payload) return;

    if (inFlight.current) {
      again.current = true; // send the newest position as soon as the current request ends
      return;
    }

    inFlight.current = true;
    setStatus('saving');
    try {
      const saved = await saveReadingProgress(bookId, { currentPage: payload.page, isCompleted: payload.completed });
      // Only forget the local copy if the reader has not moved on while this request was running.
      if (latest.current === payload) {
        latest.current = null;
        await clearPending(userId, bookId);
      }
      queryClient.setQueryData(['reading', 'progress', bookId], saved);
      void queryClient.invalidateQueries({ queryKey: ['reading', 'list'] });
      setStatus('saved');
    } catch (error) {
      if (isPermanentFailure(error)) {
        latest.current = null;
        await clearPending(userId, bookId);
        setStatus('idle');
      } else {
        await storePending(userId, bookId, { page: payload.page, isCompleted: payload.completed });
        setStatus('offline');
        retryTimer.current = setTimeout(() => void flushRef.current(), RETRY_DELAY_MS);
      }
    } finally {
      inFlight.current = false;
      if (again.current) {
        again.current = false;
        void flushRef.current();
      }
    }
  }, [bookId, userId, queryClient]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  /** The reader is now on this page. */
  const record = useCallback(
    (page: number) => {
      latest.current = { page, completed: latest.current?.completed };
      void storePending(userId, bookId, { page, isCompleted: latest.current.completed });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flushRef.current(), SAVE_DELAY_MS);
    },
    [bookId, userId],
  );

  /** Marks the book completed (or not) right away. */
  const setCompleted = useCallback(
    (completed: boolean, page: number) => {
      latest.current = { page, completed };
      void storePending(userId, bookId, { page, isCompleted: completed });
      void flushRef.current();
    },
    [bookId, userId],
  );

  // Send immediately when the app goes to the background, and when the reader screen closes.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void flushRef.current();
      else if (latest.current) void flushRef.current(); // back in the app: retry anything that was waiting
    });
    return () => {
      subscription.remove();
      if (timer.current) clearTimeout(timer.current);
      if (retryTimer.current) clearTimeout(retryTimer.current);
      void flushRef.current();
    };
  }, []);

  return { status, record, setCompleted, flush };
}
