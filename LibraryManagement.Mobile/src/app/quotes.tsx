import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Platform, Pressable, SectionList, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { BookCover } from '@/components/book-cover';
import { EditNoteSheet } from '@/components/reading/edit-note-sheet';
import { QuoteCard } from '@/components/reading/quote-card';
import { QuoteShareCard, SHARE_CARD_WIDTH } from '@/components/reading/quote-share-card';
import { SearchBar } from '@/components/search-bar';
import { SegmentedControl } from '@/components/segmented-control';
import { SkeletonQuoteList } from '@/components/skeleton/quote-skeleton';
import { EmptyView, ErrorView } from '@/components/state-views';
import { ThemedText } from '@/components/themed-text';
import { useDeleteQuote, useQuotes } from '@/hooks/use-reading';
import { useTheme } from '@/hooks/use-theme';
import type { Quote } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';

type Group = { bookId: number; title: string; author: string; coverUrl?: string | null; isbn: string; data: Quote[] };
type Mode = 'all' | 'book';

export default function QuotesScreen() {
  const theme = useTheme();
  const quotes = useQuotes();
  const remove = useDeleteQuote();
  const [editing, setEditing] = useState<Quote | null>(null);
  const [sharing, setSharing] = useState<Quote | null>(null);
  const [mode, setMode] = useState<Mode>('all');
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const shareRef = useRef<React.ComponentRef<typeof View>>(null);

  // The search looks in the passage, the note and the book's title and author.
  const needle = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      (quotes.data ?? []).filter(
        (quote) => !needle || `${quote.text} ${quote.note ?? ''} ${quote.bookTitle} ${quote.authorName}`.toLowerCase().includes(needle),
      ),
    [quotes.data, needle],
  );

  // The same quotes grouped by book, the book with the newest quote first (the API already sends newest first).
  const sections = useMemo<Group[]>(() => {
    const byBook = new Map<number, Group>();
    for (const quote of filtered) {
      const group = byBook.get(quote.bookId) ?? {
        bookId: quote.bookId,
        title: quote.bookTitle,
        author: quote.authorName,
        coverUrl: quote.coverUrl,
        isbn: quote.isbn,
        data: [],
      };
      group.data.push(quote);
      byBook.set(quote.bookId, group);
    }
    return [...byBook.values()];
  }, [filtered]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/my-books'));

  // Opens the book at the page the quote came from.
  const openQuote = (quote: Quote) =>
    router.push({
      pathname: '/reader/[id]',
      params: quote.pageNumber ? { id: String(quote.bookId), page: String(quote.pageNumber) } : { id: String(quote.bookId) },
    });

  function confirmDelete(quote: Quote) {
    Alert.alert('Delete this quote?', `“${quote.text.slice(0, 90)}${quote.text.length > 90 ? '…' : ''}”`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => remove.mutate(quote.quoteId, { onError: (e) => Alert.alert('Could not delete', getApiErrorMessage(e)) }),
      },
    ]);
  }

  // Draws the quote card off-screen, captures it as a picture and opens the share sheet.
  async function shareQuote(quote: Quote) {
    if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) {
      await Share.share({ message: `“${quote.text}”\n— ${quote.authorName}, ${quote.bookTitle}` }).catch(() => undefined);
      return;
    }
    setSharing(quote);
    await new Promise((resolve) => setTimeout(resolve, 350)); // let the card (and its cover) draw
    try {
      const uri = await captureRef(shareRef, { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share this quote' });
    } catch {
      Alert.alert('Could not share', 'The quote card could not be created.');
    } finally {
      setSharing(null);
    }
  }

  const empty = (
    <EmptyView
      icon={needle ? 'search-outline' : 'bookmark-outline'}
      title={needle ? 'No matching quotes' : 'No quotes yet'}
      message={needle ? 'Try different words.' : 'While reading, select a passage you love (or tap the bookmark) to keep it here.'}
      actionLabel={needle ? undefined : 'Find a book to read'}
      onAction={needle ? undefined : () => router.navigate('/my-books')}
    />
  );

  const card = (quote: Quote, showCover: boolean) => (
    <QuoteCard quote={quote} showCover={showCover} onOpen={openQuote} onEditNote={setEditing} onShare={(q) => void shareQuote(q)} onDelete={confirmDelete} />
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel="Go back" style={styles.headerButton}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </Pressable>
        <ThemedText type="title" accessibilityRole="header" style={styles.headerTitle}>
          My Quotes
        </ThemedText>
        <Pressable
          onPress={() => {
            setSearching((value) => !value);
            setQuery('');
          }}
          accessibilityRole="button"
          accessibilityLabel={searching ? 'Close search' : 'Search your quotes'}
          style={styles.headerButton}>
          <Ionicons name={searching ? 'close' : 'search'} size={22} color={theme.text} />
        </Pressable>
      </View>

      <View style={styles.tools}>
        {searching ? <SearchBar value={query} onChangeText={setQuery} placeholder="Search your quotes" autoFocus /> : null}
        <SegmentedControl
          value={mode}
          onChange={setMode}
          options={[
            { value: 'all', label: 'All Quotes' },
            { value: 'book', label: 'By Book' },
          ]}
        />
      </View>

      {quotes.isPending ? (
        <SkeletonQuoteList />
      ) : quotes.isError ? (
        <ErrorView message={getApiErrorMessage(quotes.error, 'Could not load your quotes.')} onRetry={() => quotes.refetch()} />
      ) : mode === 'all' ? (
        <FlatList
          data={filtered}
          keyExtractor={(quote) => String(quote.quoteId)}
          renderItem={({ item }) => card(item, true)}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.itemGap} />}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onRefresh={() => quotes.refetch()}
          refreshing={quotes.isRefetching}
          ListEmptyComponent={empty}
        />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(quote) => String(quote.quoteId)}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onRefresh={() => quotes.refetch()}
          refreshing={quotes.isRefetching}
          SectionSeparatorComponent={() => <View style={styles.sectionGap} />}
          ItemSeparatorComponent={() => <View style={styles.itemGap} />}
          renderSectionHeader={({ section }) => (
            <Pressable
              onPress={() => router.push({ pathname: '/book/[id]', params: { id: String(section.bookId) } })}
              accessibilityRole="button"
              accessibilityLabel={`${section.title}, ${section.data.length} quotes. Open the book.`}
              style={styles.sectionHeader}>
              <BookCover coverUrl={section.coverUrl} isbn={section.isbn} title={section.title} author={section.author} width={44} />
              <View style={styles.sectionText}>
                <ThemedText type="cardTitle" numberOfLines={2}>
                  {section.title}
                </ThemedText>
                <ThemedText type="caption" themeColor="textSecondary">
                  {section.author} · {section.data.length} quote{section.data.length === 1 ? '' : 's'}
                </ThemedText>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
            </Pressable>
          )}
          renderItem={({ item }) => card(item, false)}
          ListEmptyComponent={empty}
        />
      )}

      {editing ? <EditNoteSheet key={editing.quoteId} quote={editing} onClose={() => setEditing(null)} /> : null}

      {sharing ? (
        <View ref={shareRef} collapsable={false} pointerEvents="none" style={[styles.offscreen, { width: SHARE_CARD_WIDTH }]}>
          <QuoteShareCard quote={sharing} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 22, lineHeight: 28 },
  tools: { paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  list: { paddingHorizontal: 20, paddingBottom: 40, flexGrow: 1 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 12 },
  sectionText: { flex: 1, gap: 2 },
  sectionGap: { height: 14 },
  itemGap: { height: 12 },
  offscreen: { position: 'absolute', left: -2000, top: 0 },
});
