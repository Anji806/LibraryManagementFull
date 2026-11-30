import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { ensurePdf } from '@/services/pdfFileService';

export type PdfFileState =
  | { status: 'downloading'; progress: number }
  | { status: 'ready'; uri?: string }
  | { status: 'error'; message: string };

// Gets the book's PDF onto the phone (from the cache when this version is already there). The browser preview
// downloads inside the viewer instead, so it is "ready" straight away.
export function usePdfFile(bookId: number, version: number | undefined, attempt: number): PdfFileState {
  const [state, setState] = useState<PdfFileState>({ status: 'downloading', progress: 0 });

  useEffect(() => {
    if (version === undefined) return undefined;
    if (Platform.OS === 'web') return undefined; // the browser preview downloads inside the viewer

    let cancelled = false;
    // Back to "downloading" on a retry (deferred a tick: state is not set synchronously inside the effect).
    queueMicrotask(() => {
      if (!cancelled) setState({ status: 'downloading', progress: 0 });
    });

    ensurePdf(bookId, version, (progress) => {
      if (!cancelled) setState({ status: 'downloading', progress });
    })
      .then((file) => {
        if (!cancelled) setState({ status: 'ready', uri: file.uri });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            message: error instanceof Error && error.message ? error.message : 'The book could not be downloaded.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bookId, version, attempt]);

  return Platform.OS === 'web' && version !== undefined ? { status: 'ready' } : state;
}
