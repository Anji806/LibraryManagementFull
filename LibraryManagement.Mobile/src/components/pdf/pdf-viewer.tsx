import { Directory, File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { PDFJS_VERSION, VIEWER_HTML } from '@/pdf/viewer-html';
import type { PdfViewerHandle, PdfViewerProps, ViewerMessage } from './pdf-viewer.types';

// The library's prop types do not resolve under this TypeScript version (the platform-specific prop sets collapse to
// `never`), so the component is typed here with just what this file needs.
type WebViewHandle = { injectJavaScript: (script: string) => void };
const Web = WebView as unknown as React.ComponentType<Record<string, unknown>>;

const PAGE_COLORS = { light: '#F7F3EA', sepia: '#EFE5CD', dark: '#0F1B15' } as const;

// The viewer page (PDF.js, bundled in the app) is written to the cache folder once and opened from there, so the
// page can read the downloaded PDF next to it and nothing is loaded from the internet.
function viewerFile(): { file: File; dir: Directory } {
  const dir = new Directory(Paths.cache, 'pdf-viewer');
  if (!dir.exists) dir.create();
  const file = new File(dir, `viewer-${PDFJS_VERSION}-${VIEWER_HTML.length}.html`);
  if (!file.exists) {
    for (const item of dir.list()) {
      if (item instanceof File) item.delete(); // an older viewer version
    }
    file.create();
    file.write(VIEWER_HTML);
  }
  return { file, dir };
}

const CHUNK = 196_608; // base64 characters per piece (a multiple of 4)

// Native PDF reader: PDF.js running inside a WebView, which works in Expo Go (no custom native module needed).
export function PdfViewer({
  fileUri,
  startPage,
  theme,
  ref,
  onReady,
  onPage,
  onSelection,
  onTap,
  onZoom,
  onError,
}: PdfViewerProps) {
  const webRef = useRef<WebViewHandle>(null);
  const triedData = useRef(false);
  // Writes the viewer page to the cache the first time (a no-op afterwards).
  const [viewer] = useState(() => {
    try {
      return { uri: viewerFile().file.uri, error: '' };
    } catch (error) {
      return { uri: '', error: error instanceof Error ? error.message : 'The reader could not start.' };
    }
  });

  useEffect(() => {
    if (viewer.error) onError(viewer.error);
  }, [viewer.error, onError]);

  const run = useCallback((js: string) => webRef.current?.injectJavaScript(`${js}; true;`), []);

  useImperativeHandle(
    ref,
    (): PdfViewerHandle => ({
      goTo: (page) => run(`window.__viewer.goTo(${Math.round(page)})`),
      next: () => run('window.__viewer.next()'),
      prev: () => run('window.__viewer.prev()'),
      zoomBy: (factor) => run(`window.__viewer.zoomBy(${factor})`),
      setZoom: (zoom) => run(`window.__viewer.setZoom(${zoom})`),
      setTheme: (t) => run(`window.__viewer.setTheme(${JSON.stringify(t)})`),
      clearSelection: () => run('window.__viewer.clearSelection()'),
    }),
    [run],
  );

  // Theme changes after the page is open.
  useEffect(() => {
    run(`window.__viewer && window.__viewer.setTheme(${JSON.stringify(theme)})`);
  }, [theme, run]);

  // Fallback if the page cannot read the file path on some device: send the bytes in pieces instead.
  const openWithData = useCallback(async () => {
    if (!fileUri) return false;
    try {
      const base64 = await new File(fileUri).base64();
      run('window.__viewer.beginData()');
      for (let at = 0; at < base64.length; at += CHUNK) {
        run(`window.__viewer.appendData(${JSON.stringify(base64.slice(at, at + CHUNK))})`);
      }
      run(`window.__viewer.finishData(${startPage})`);
      return true;
    } catch {
      return false;
    }
  }, [fileUri, startPage, run]);

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      let message: ViewerMessage;
      try {
        message = JSON.parse(event.nativeEvent.data) as ViewerMessage;
      } catch {
        return;
      }

      switch (message.type) {
        case 'boot':
          run(`window.__viewer.setTheme(${JSON.stringify(theme)})`);
          if (fileUri) run(`window.__viewer.open(${JSON.stringify(fileUri)}, ${startPage})`);
          break;
        case 'ready':
          onReady(message.pages);
          break;
        case 'page':
          onPage(message.page, message.pages);
          break;
        case 'selection':
          onSelection(message.text, message.page);
          break;
        case 'tap':
          onTap(message.zone);
          break;
        case 'zoom':
          onZoom?.(message.zoom);
          break;
        case 'error':
          if (message.phase === 'load' && !triedData.current && message.name !== 'PasswordException' && message.name !== 'InvalidPDFException') {
            triedData.current = true;
            void openWithData().then((started) => {
              if (!started) onError(message.message);
            });
          } else {
            onError(message.message);
          }
          break;
        default:
          break;
      }
    },
    [fileUri, startPage, theme, run, openWithData, onReady, onPage, onSelection, onTap, onZoom, onError],
  );

  return (
    <View style={[styles.fill, { backgroundColor: PAGE_COLORS[theme] }]}>
      {viewer.uri ? (
        <Web
          ref={webRef}
          source={{ uri: viewer.uri }}
          style={[styles.fill, { backgroundColor: PAGE_COLORS[theme] }]}
          originWhitelist={['*']}
          javaScriptEnabled
          allowFileAccess
          allowFileAccessFromFileURLs
          allowUniversalAccessFromFileURLs
          allowingReadAccessToURL={Paths.cache.uri}
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          setBuiltInZoomControls={false}
          setDisplayZoomControls={false}
          textZoom={100}
          setSupportMultipleWindows={false}
          mediaPlaybackRequiresUserAction
          onMessage={handleMessage}
          onError={() => onError('The reader could not be loaded.')}
          onRenderProcessGone={() => onError('The reader stopped unexpectedly. Please reopen the book.')}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
