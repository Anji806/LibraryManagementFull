import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setVisibilityAsync } from 'expo-navigation-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PdfViewer } from '@/components/pdf/pdf-viewer';
import type { PdfViewerHandle, ReaderTheme, TapZone } from '@/components/pdf/pdf-viewer.types';
import { DisplaySheet } from '@/components/reading/display-sheet';
import { GoToPageSheet } from '@/components/reading/go-to-page-sheet';
import { QuoteSheet } from '@/components/reading/quote-sheet';
import { READER_COLORS, THEME_ICON } from '@/components/reading/reader-colors';
import { ReadingProgressBar } from '@/components/reading/reading-progress-bar';
import { SkeletonReaderPage } from '@/components/skeleton/reader-skeleton';
import { EmptyView, ErrorView } from '@/components/state-views';
import { Fonts, Forest, Radius, Shadow, Palette, Colors } from '@/constants/theme';
import { NumText } from '@/components/numerals';
import { useBook } from '@/hooks/use-books';
import { usePdfFile } from '@/hooks/use-pdf-file';
import { useProgressSync, type SyncStatus } from '@/hooks/use-progress-sync';
import { useBookFileInfo, useReadingProgress } from '@/hooks/use-reading';
import { useAuthStore } from '@/store/authStore';
import { loadPending, type PendingProgress } from '@/services/pendingProgress';
import { getApiErrorMessage } from '@/utils/errors';
import { useReaderKeepAwake } from '@/hooks/use-reader-keep-awake';

const THEME_KEY = 'reader.theme.v1';
const AUTO_HIDE_MS = 3500;

// ---------------------------------------------------------------------------------------------------------------
// Loads everything the reader needs (reading copy, saved position, theme, the downloaded file), shows a skeleton
// while doing so, and then hands over to the reading view.
export default function ReaderScreen() {
  const { id, page: pageParam } = useLocalSearchParams<{ id: string; page?: string }>();
  const bookId = Number(id);
  const user = useAuthStore((state) => state.user);

  const book = useBook(bookId);
  const info = useBookFileInfo(bookId);
  const progress = useReadingProgress(bookId);
  const [attempt, setAttempt] = useState(0);
  const file = usePdfFile(bookId, info.data?.hasPdf ? info.data.version : undefined, attempt);

  const [theme, setTheme] = useState<ReaderTheme | null>(null);
  const [pending, setPending] = useState<PendingProgress | null | undefined>(undefined);

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY)
      .then((value) => setTheme(value === 'dark' || value === 'sepia' ? value : 'light'))
      .catch(() => setTheme('light'));
  }, []);

  useEffect(() => {
    if (user) void loadPending(user.userId, bookId).then(setPending);
  }, [user, bookId]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!user) return null;

  if (info.isError) {
    return (
      <ErrorShell onBack={goBack}>
        <ErrorView message={getApiErrorMessage(info.error, 'Could not load this book.')} onRetry={() => info.refetch()} />
      </ErrorShell>
    );
  }

  if (info.data && !info.data.hasPdf) {
    return (
      <ErrorShell onBack={goBack}>
        <EmptyView
          icon="document-text-outline"
          title="No reading copy yet"
          message="The complete text of this book isn't available in the library yet. Check back soon."
          actionLabel="Back to the book"
          onAction={goBack}
        />
      </ErrorShell>
    );
  }

  if (file.status === 'error') {
    return (
      <ErrorShell onBack={goBack}>
        <ErrorView message={file.message} onRetry={() => setAttempt((n) => n + 1)} />
      </ErrorShell>
    );
  }

  const ready =
    info.data?.hasPdf && progress.isFetched && pending !== undefined && theme !== null && file.status === 'ready';

  if (!ready || !info.data || !theme) {
    return (
      <View style={styles.root}>
        <SkeletonReaderPage progress={file.status === 'downloading' ? file.progress : undefined} />
        <BackButtonOnly onBack={goBack} />
      </View>
    );
  }

  // Where to open: a saved quote's page, else the newest of the unsent and the server-side position, else page 1.
  const saved = progress.data;
  const serverTime = saved ? new Date(saved.lastReadAt).getTime() : 0;
  const fromPending = pending && pending.savedAt >= serverTime ? pending.page : undefined;
  const requested = pageParam ? Number.parseInt(pageParam, 10) : undefined;
  const startPage = Math.max(1, Math.min(info.data.pageCount, requested ?? fromPending ?? saved?.currentPage ?? 1));

  return (
    <ReaderBody
      key={`${bookId}-${info.data.version}-${attempt}`}
      bookId={bookId}
      userId={user.userId}
      title={book.data?.title ?? 'Reading'}
      pageCount={info.data.pageCount}
      startPage={startPage}
      startedBefore={Boolean(saved) || Boolean(pending)}
      initiallyCompleted={saved?.isCompleted ?? pending?.isCompleted ?? false}
      initialTheme={theme}
      fileUri={file.uri}
    />
  );
}

// ---------------------------------------------------------------------------------------------------------------

type BodyProps = {
  bookId: number;
  userId: number;
  title: string;
  pageCount: number;
  startPage: number;
  startedBefore: boolean;
  initiallyCompleted: boolean;
  initialTheme: ReaderTheme;
  fileUri?: string;
};

const SYNC_TEXT: Record<SyncStatus, string> = {
  idle: '',
  saving: 'Saving…',
  saved: 'Saved',
  offline: 'Not saved yet · will retry',
};

function ReaderBody({ bookId, userId, title, pageCount, startPage, startedBefore, initiallyCompleted, initialTheme, fileUri }: BodyProps) {
  const insets = useSafeAreaInsets();
  const viewer = useRef<PdfViewerHandle>(null);
  const firstPage = useRef(true);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [theme, setTheme] = useState(initialTheme);
  const [page, setPage] = useState(startPage);
  const [pages, setPages] = useState(pageCount);
  const [chrome, setChrome] = useState(true);
  const [selection, setSelection] = useState('');
  const [completed, setCompleted] = useState(initiallyCompleted);
  const [endNoticeHidden, setEndNoticeHidden] = useState(false);
  const [sheet, setSheet] = useState<{ kind: 'quote' | 'goto' | 'display'; key: number } | null>(null);
  const [viewerError, setViewerError] = useState('');
  const [viewerKey, setViewerKey] = useState(0);
  const [pageDrawn, setPageDrawn] = useState(false);

  const sync = useProgressSync(bookId, userId);
  const colors = READER_COLORS[theme];

  useReaderKeepAwake();

  // Fullscreen reading: the toolbars, the status bar and the Android navigation bar come and go together.
  useEffect(() => {
    if (Platform.OS === 'android') void setVisibilityAsync(chrome ? 'visible' : 'hidden').catch(() => undefined);
  }, [chrome]);
  useEffect(
    () => () => {
      if (Platform.OS === 'android') void setVisibilityAsync('visible').catch(() => undefined);
    },
    [],
  );

  // The toolbars tuck away by themselves, so the page is the focus.
  const armAutoHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChrome(false), AUTO_HIDE_MS);
  }, []);
  useEffect(() => {
    armAutoHide();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [armAutoHide]);

  const showChrome = useCallback(
    (visible: boolean) => {
      setChrome(visible);
      if (visible) armAutoHide();
      else if (hideTimer.current) clearTimeout(hideTimer.current);
    },
    [armAutoHide],
  );

  const onReady = useCallback((total: number) => setPages(total), []);

  const onPage = useCallback(
    (current: number, total: number) => {
      setPage(current);
      setPages(total);
      setPageDrawn(true);
      // Opening a book you already started is not a new reading position; turning pages is.
      if (firstPage.current) {
        firstPage.current = false;
        if (startedBefore) return;
      }
      sync.record(current);
    },
    [startedBefore, sync],
  );

  const onTap = useCallback(
    (zone: TapZone) => {
      if (zone === 'left') viewer.current?.prev();
      else if (zone === 'right') viewer.current?.next();
      else showChrome(!chrome);
    },
    [chrome, showChrome],
  );

  const chooseTheme = (next: ReaderTheme) => {
    setTheme(next);
    void AsyncStorage.setItem(THEME_KEY, next).catch(() => undefined);
  };

  const markCompleted = (value: boolean) => {
    setCompleted(value);
    sync.setCompleted(value, page);
    Alert.alert(value ? 'Marked as completed' : 'Reopened', value ? `"${title}" is now in your completed books.` : `"${title}" is back in your reading list.`);
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const fraction = pages > 0 ? page / pages : 0;
  const percent = completed ? 100 : Math.round(fraction * 100);
  const remaining = completed ? 0 : Math.max(0, pages - page);
  const atEnd = page >= pages && !completed && !endNoticeHidden;

  const iconButton = styles.iconButton;

  return (
    <View style={[styles.root, { backgroundColor: colors.page }]}>
      <StatusBar hidden={!chrome} style="light" />

      <PdfViewer
        key={viewerKey}
        ref={viewer}
        bookId={bookId}
        fileUri={fileUri}
        startPage={startPage}
        theme={theme}
        onReady={onReady}
        onPage={onPage}
        onSelection={(text) => setSelection(text)}
        onTap={onTap}
        onError={setViewerError}
      />

      {!pageDrawn && !viewerError ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <SkeletonReaderPage />
        </View>
      ) : null}

      {viewerError ? (
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: colors.page }]}>
          <ErrorView
            message={viewerError}
            onRetry={() => {
              setViewerError('');
              setPageDrawn(false);
              setViewerKey((n) => n + 1);
            }}
          />
        </View>
      ) : null}

      {chrome ? (
        <>
          <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(160)} style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
            <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel={`Close ${title}`} style={iconButton}>
              <Ionicons name="arrow-back" size={24} color={Forest.text} />
            </Pressable>
            <View style={styles.spacer} />
            <Pressable
              onPress={() => {
                armAutoHide();
                setSheet({ kind: 'display', key: Date.now() });
              }}
              accessibilityRole="button"
              accessibilityLabel="Reading options: page size and theme"
              style={iconButton}>
              <NumText style={styles.aa}>Aa</NumText>
            </Pressable>
            <Pressable
              onPress={() => {
                armAutoHide();
                setSheet({ kind: 'display', key: Date.now() });
              }}
              accessibilityRole="button"
              accessibilityLabel={`Reading theme: ${theme}`}
              style={iconButton}>
              <Ionicons name={THEME_ICON[theme]} size={22} color={Forest.text} />
            </Pressable>
            <Pressable
              onPress={() => {
                armAutoHide();
                setSheet({ kind: 'quote', key: Date.now() });
              }}
              accessibilityRole="button"
              accessibilityLabel={selection ? 'Save the selected text as a quote' : 'Save a quote'}
              style={[iconButton, selection ? { backgroundColor: Forest.accent } : null]}>
              <Ionicons name={selection ? 'bookmark' : 'bookmark-outline'} size={22} color={selection ? Palette.ink : Forest.text} />
            </Pressable>
          </Animated.View>

          <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(160)} style={[styles.pagePillWrap, { top: insets.top + 64 }]} pointerEvents="box-none">
            <Pressable
              onPress={() => setSheet({ kind: 'goto', key: Date.now() })}
              accessibilityRole="button"
              accessibilityLabel={`Page ${page} of ${pages}. Tap to go to a page.`}
              style={styles.pagePill}>
              <NumText style={styles.pagePillText}>
                Page {page} / {pages}
              </NumText>
            </Pressable>
          </Animated.View>
        </>
      ) : null}

      {selection && !chrome ? (
        <Animated.View entering={FadeIn} exiting={FadeOut} style={[styles.floating, { bottom: insets.bottom + 24 }]}>
          <Pressable
            onPress={() => setSheet({ kind: 'quote', key: Date.now() })}
            accessibilityRole="button"
            style={[styles.pill, Shadow.floating, { backgroundColor: Forest.accent }]}>
            <Ionicons name="bookmark-outline" size={18} color={Palette.ink} />
            <NumText style={{ color: Palette.ink, fontFamily: Fonts.semibold }}>Save quote</NumText>
          </Pressable>
        </Animated.View>
      ) : null}

      {chrome ? (
        <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(160)} style={[styles.bottomBar, { paddingBottom: insets.bottom + 14 }]}>
          {atEnd ? (
            <View style={styles.end}>
              <NumText style={styles.endText}>You reached the end of the book.</NumText>
              <Pressable onPress={() => markCompleted(true)} accessibilityRole="button" style={styles.endButton}>
                <NumText style={{ color: Palette.ink, fontFamily: Fonts.semibold }}>Mark completed</NumText>
              </Pressable>
              <Pressable onPress={() => setEndNoticeHidden(true)} accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={8}>
                <Ionicons name="close" size={18} color={Forest.textMuted} />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.statRow}>
            <NumText style={styles.stat}>{percent}% Completed</NumText>
            <NumText style={styles.stat}>{remaining} pages left</NumText>
          </View>

          <ReadingProgressBar
            fraction={completed ? 1 : fraction}
            height={6}
            fillColor={Forest.fill}
            trackColor={Forest.track}
            knob
            onSeek={(f) => {
              viewer.current?.goTo(Math.max(1, Math.round(f * pages)));
              armAutoHide();
            }}
          />

          {sync.status !== 'idle' ? (
            <View style={styles.syncBox}>
              <Ionicons
                name={sync.status === 'offline' ? 'cloud-offline-outline' : sync.status === 'saving' ? 'sync-outline' : 'checkmark-done'}
                size={13}
                color={sync.status === 'offline' ? Colors.dark.danger : Forest.textMuted}
              />
              <NumText style={{ color: sync.status === 'offline' ? Colors.dark.danger : Forest.textMuted, fontFamily: Fonts.body, fontSize: 12 }}>{SYNC_TEXT[sync.status]}</NumText>
            </View>
          ) : null}

          <View style={styles.controls}>
            <Pressable
              onPress={() => viewer.current?.prev()}
              disabled={page <= 1}
              accessibilityRole="button"
              accessibilityLabel="Previous page"
              style={[styles.skip, page <= 1 && styles.dim]}>
              <Ionicons name="play-skip-back" size={26} color={Forest.text} />
            </Pressable>
            <Pressable
              onPress={() => setSheet({ kind: 'goto', key: Date.now() })}
              accessibilityRole="button"
              accessibilityLabel="Go to a page"
              style={styles.centerButton}>
              <Ionicons name="list" size={28} color={Forest.text} />
            </Pressable>
            <Pressable
              onPress={() => viewer.current?.next()}
              disabled={page >= pages}
              accessibilityRole="button"
              accessibilityLabel="Next page"
              style={[styles.skip, page >= pages && styles.dim]}>
              <Ionicons name="play-skip-forward" size={26} color={Forest.text} />
            </Pressable>
          </View>
        </Animated.View>
      ) : null}

      {sheet?.kind === 'quote' ? (
        <QuoteSheet
          key={sheet.key}
          visible
          bookId={bookId}
          bookTitle={title}
          initialText={selection}
          currentPage={page}
          totalPages={pages}
          colors={colors}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            setSelection('');
            viewer.current?.clearSelection();
            Alert.alert('Quote saved', 'Find it in My quotes.');
          }}
        />
      ) : null}

      {sheet?.kind === 'goto' ? (
        <GoToPageSheet
          key={sheet.key}
          visible
          currentPage={page}
          totalPages={pages}
          colors={colors}
          onClose={() => setSheet(null)}
          onGo={(target) => {
            setSheet(null);
            viewer.current?.goTo(target);
          }}
        />
      ) : null}

      {sheet?.kind === 'display' ? (
        <DisplaySheet
          key={sheet.key}
          theme={theme}
          colors={colors}
          completed={completed}
          onTheme={chooseTheme}
          onZoomOut={() => viewer.current?.zoomBy(1 / 1.4)}
          onZoomIn={() => viewer.current?.zoomBy(1.4)}
          onFit={() => viewer.current?.setZoom(1)}
          onProgress={() => {
            setSheet(null);
            router.push({ pathname: '/progress/[id]', params: { id: String(bookId) } });
          }}
          onQuotes={() => {
            setSheet(null);
            router.push('/quotes');
          }}
          onToggleCompleted={() => {
            setSheet(null);
            markCompleted(!completed);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </View>
  );
}

// ---- small pieces ----------------------------------------------------------------------------------------------

function BackButtonOnly({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Go back" style={[styles.floatingBack, { top: insets.top + 10 }]}>
      <Ionicons name="chevron-back" size={22} color={Palette.ink} />
    </Pressable>
  );
}

function ErrorShell({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  return (
    <View style={[styles.root, styles.center]}>
      {children}
      <BackButtonOnly onBack={onBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 10,
    backgroundColor: Forest.panel,
  },
  spacer: { flex: 1 },
  iconButton: { minWidth: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  aa: { color: Forest.text, fontFamily: Fonts.semibold, fontSize: 20 },
  pagePillWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pagePill: { backgroundColor: 'rgba(27,67,50,0.92)', borderRadius: Radius.pill, paddingHorizontal: 18, paddingVertical: 8 },
  pagePillText: { color: Forest.text, fontFamily: Fonts.medium, fontSize: 14 },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 22,
    paddingTop: 16,
    gap: 12,
    backgroundColor: Forest.panel,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
  },
  statRow: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { color: Forest.text, fontFamily: Fonts.medium, fontSize: 14 },
  syncBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingTop: 4 },
  skip: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  centerButton: { width: 68, height: 68, borderRadius: 34, borderWidth: 2, borderColor: Forest.border, alignItems: 'center', justifyContent: 'center' },
  end: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: Forest.border, borderRadius: Radius.md, padding: 10 },
  endText: { color: Forest.text, fontFamily: Fonts.medium, flex: 1 },
  endButton: { backgroundColor: Forest.accent, borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  dim: { opacity: 0.35 },
  floating: { position: 'absolute', alignSelf: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: Radius.pill, paddingHorizontal: 18, paddingVertical: 12 },
  floatingBack: {
    position: 'absolute',
    left: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
