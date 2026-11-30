import { createElement, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import api from '@/services/api';
import { VIEWER_HTML } from '@/pdf/viewer-html';
import type { PdfViewerHandle, PdfViewerProps, ViewerMessage } from './pdf-viewer.types';

type ViewerWindow = Window & { __viewer?: Record<string, (...args: unknown[]) => unknown> };

// Browser preview of the reader (used while developing): the same viewer page in an iframe, with the PDF
// downloaded through the authenticated API and handed to it.
export function PdfViewer({ bookId, startPage, theme, ref, onReady, onPage, onSelection, onTap, onZoom, onError }: PdfViewerProps) {
  const frame = useRef<HTMLIFrameElement | null>(null);

  const viewer = useCallback(() => (frame.current?.contentWindow as ViewerWindow | null)?.__viewer, []);

  useImperativeHandle(
    ref,
    (): PdfViewerHandle => ({
      goTo: (page) => void viewer()?.goTo(page),
      next: () => void viewer()?.next(),
      prev: () => void viewer()?.prev(),
      zoomBy: (factor) => void viewer()?.zoomBy(factor),
      setZoom: (zoom) => void viewer()?.setZoom(zoom),
      setTheme: (t) => void viewer()?.setTheme(t),
      clearSelection: () => void viewer()?.clearSelection(),
    }),
    [viewer],
  );

  useEffect(() => {
    viewer()?.setTheme(theme);
  }, [theme, viewer]);

  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || !event.data?.__pdfViewer) return;
      const message = event.data.__pdfViewer as ViewerMessage;

      if (message.type === 'boot') {
        viewer()?.setTheme(theme);
        try {
          const { data } = await api.get<ArrayBuffer>(`/books/${bookId}/pdf`, { responseType: 'arraybuffer' });
          void viewer()?.openBuffer(data, startPage);
        } catch {
          onError('The book could not be downloaded.');
        }
      } else if (message.type === 'ready') onReady(message.pages);
      else if (message.type === 'page') onPage(message.page, message.pages);
      else if (message.type === 'selection') onSelection(message.text, message.page);
      else if (message.type === 'tap') onTap(message.zone);
      else if (message.type === 'zoom') onZoom?.(message.zoom);
      else if (message.type === 'error') onError(message.message);
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [bookId, startPage, theme, viewer, onReady, onPage, onSelection, onTap, onZoom, onError]);

  return (
    <View style={styles.fill}>
      {createElement('iframe', {
        ref: frame,
        srcDoc: VIEWER_HTML,
        title: 'Book reader',
        style: { border: 0, width: '100%', height: '100%' },
      })}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
