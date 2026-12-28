import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/components/book-cover';
import { ProgressStrip, ReadButton } from '@/components/book/read-button';
import { UnderlineTabs } from '@/components/book/underline-tabs';
import { Button } from '@/components/button';
import { FavoriteButton } from '@/components/favorite-button';
import { SkeletonBookDetails } from '@/components/skeleton/layouts';
import { BookFormSheet } from '@/components/staff/book-form-sheet';
import { FILE_MODE } from '@/constants/config';
import { BookPdfSheet } from '@/components/staff/book-pdf-sheet';
import { ErrorView } from '@/components/state-views';
import { ThemedText } from '@/components/themed-text';
import { Radius, Shadow } from '@/constants/theme';
import { useBook } from '@/hooks/use-books';
import { useActiveLoans, useBorrow, useReturn } from '@/hooks/use-loans';
import { useQuotes } from '@/hooks/use-reading';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/authStore';
import type { Book } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';
import { formatDate } from '@/utils/format';

type Tab = 'about' | 'preview' | 'theme' | 'quotes';

function Fact({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.fact}>
      <ThemedText type="overline" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="bodyStrong" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </ThemedText>
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <ThemedText themeColor="textSecondary" style={styles.empty}>
      {text}
    </ThemedText>
  );
}

// ---- tab contents (all of it is the book's own data) ------------------------------------------------------------

function AboutTab({ book }: { book: Book }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const main = book.previewIntroduction?.trim() || book.previewAbstract?.trim();
  const more = book.previewIntroduction?.trim() && book.previewAbstract?.trim() ? book.previewAbstract.trim() : undefined;

  if (!main) return <Empty text="No description has been added for this book yet." />;

  const long = main.length > 220 || Boolean(more);
  return (
    <View style={styles.tabBody}>
      <ThemedText type="reading" numberOfLines={open ? undefined : 4} style={styles.readingText}>
        {main}
      </ThemedText>
      {open && more ? (
        <View style={styles.more}>
          <ThemedText type="overline" themeColor="textSecondary">
            About the book
          </ThemedText>
          <ThemedText type="reading" style={styles.readingText}>
            {more}
          </ThemedText>
        </View>
      ) : null}
      {long ? (
        <Pressable onPress={() => setOpen((value) => !value)} accessibilityRole="button" style={styles.readMore}>
          <ThemedText type="bodyStrong" themeColor="primary">
            {open ? 'Show less' : 'Read More'}
          </ThemedText>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={theme.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

function PreviewTab({ book }: { book: Book }) {
  const why = book.previewWhyRead?.trim();
  const motto = book.previewMotto?.trim();
  return (
    <View style={styles.tabBody}>
      {motto ? (
        <ThemedText type="title" style={styles.motto}>
          “{motto}”
        </ThemedText>
      ) : null}
      {why ? (
        <View style={styles.more}>
          <ThemedText type="overline" themeColor="textSecondary">
            Why read this book
          </ThemedText>
          <ThemedText type="reading" style={styles.readingText}>
            {why}
          </ThemedText>
        </View>
      ) : null}
      {!motto && !why ? <Empty text="No preview notes have been added for this book yet." /> : null}
      <Button
        title="Open Book Preview"
        icon="albums-outline"
        variant="secondary"
        onPress={() => router.push({ pathname: '/preview/[id]', params: { id: String(book.bookId) } })}
      />
    </View>
  );
}

function ThemeTab({ book }: { book: Book }) {
  const text = book.previewTheme?.trim();
  return text ? (
    <View style={styles.tabBody}>
      <ThemedText type="reading" style={styles.readingText}>
        {text}
      </ThemedText>
    </View>
  ) : (
    <Empty text="No theme has been added for this book yet." />
  );
}

function QuotesTab({ book }: { book: Book }) {
  const theme = useTheme();
  const quotes = useQuotes(book.bookId);

  if (quotes.isPending) return <Empty text="Loading your quotes…" />;
  if (quotes.isError) return <Empty text="Your quotes could not be loaded." />;
  if (quotes.data.length === 0) return <Empty text="You haven't saved any quotes from this book yet. While reading, select a passage and tap the bookmark." />;

  return (
    <View style={styles.tabBody}>
      {quotes.data.slice(0, 4).map((quote) => (
        <View key={quote.quoteId} style={[styles.quote, { borderLeftColor: theme.accent }]}>
          <ThemedText type="reading" style={styles.readingText}>
            “{quote.text}”
          </ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            {quote.pageNumber ? `Page ${quote.pageNumber} · ` : ''}
            {formatDate(quote.createdAt)}
          </ThemedText>
        </View>
      ))}
      <Button title={`See all my quotes (${quotes.data.length})`} variant="secondary" compact onPress={() => router.push('/quotes')} />
    </View>
  );
}

// ---- the sticky bottom bar --------------------------------------------------------------------------------------

// Start / Resume Reading, next to the member's own action (borrow or return) or, for staff, the management menu.
function ActionBar({ book }: { book: Book }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const loans = useActiveLoans(user?.role === 'Member' ? user.userId : undefined);
  const borrow = useBorrow(user?.userId ?? 0);
  const giveBack = useReturn();
  const [sheet, setSheet] = useState<'edit' | 'pdf' | null>(null);

  const staff = user?.role === 'Admin' || user?.role === 'Librarian';
  const myLoan = loans.data?.find((loan) => loan.bookId === book.bookId);
  const available = book.availableCopies > 0;

  let side: React.ReactNode = null;
  if (staff) {
    side = (
      <Button
        title="Manage"
        icon="construct-outline"
        variant="secondary"
        style={styles.sideButton}
        onPress={() =>
          Alert.alert(book.title, undefined, [
            { text: 'Edit book', onPress: () => setSheet('edit') },
            ...(FILE_MODE ? [] : [{ text: 'Manage PDF', onPress: () => setSheet('pdf') }]),
            { text: 'Cancel', style: 'cancel' },
          ])
        }
      />
    );
  } else if (user?.role === 'Member') {
    side = myLoan ? (
      <Button
        title="Return"
        icon="return-down-back-outline"
        variant="secondary"
        style={styles.sideButton}
        loading={giveBack.isPending}
        onPress={() =>
          giveBack.mutate(myLoan.transactionId, {
            onSuccess: () => Alert.alert('Returned', `"${book.title}" was returned.`),
            onError: (error) => Alert.alert('Could not return the book', getApiErrorMessage(error)),
          })
        }
      />
    ) : (
      <Button
        title={available ? 'Borrow' : 'Unavailable'}
        icon={available ? 'bookmark-outline' : undefined}
        variant="secondary"
        style={styles.sideButton}
        disabled={!available}
        loading={borrow.isPending}
        onPress={() =>
          borrow.mutate(book.bookId, {
            onSuccess: () => Alert.alert('Borrowed', `You borrowed "${book.title}".`),
            onError: (error) => Alert.alert('Could not borrow the book', getApiErrorMessage(error)),
          })
        }
      />
    );
  }

  return (
    <View style={[styles.actionBar, Shadow.floating, { backgroundColor: theme.background, paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
      <ReadButton book={book} style={styles.mainButton} />
      {side}
      {sheet === 'edit' ? (
        <BookFormSheet
          book={book}
          onClose={() => setSheet(null)}
          onSaved={(message) => {
            setSheet(null);
            Alert.alert(message);
          }}
        />
      ) : null}
      {sheet === 'pdf' ? <BookPdfSheet book={book} canRemove={user?.role === 'Admin'} onClose={() => setSheet(null)} /> : null}
    </View>
  );
}

// ---- the screen -------------------------------------------------------------------------------------------------

export default function BookDetailsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useBook(Number(id));
  const [tab, setTab] = useState<Tab>('about');

  if (query.isPending) return <SkeletonBookDetails />;
  if (query.isError || !query.data) {
    return <ErrorView message={getApiErrorMessage(query.error, 'Could not load this book.')} onRetry={() => query.refetch()} />;
  }

  const book = query.data;
  const available = book.availableCopies > 0;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <View style={styles.headerActions}>
              <FavoriteButton bookId={book.bookId} title={book.title} />
              <Pressable
                onPress={() => void Share.share({ message: `${book.title} by ${book.authorName}` }).catch(() => undefined)}
                accessibilityRole="button"
                accessibilityLabel="Share this book"
                style={[styles.shareButton, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="share-social-outline" size={18} color={theme.textSecondary} />
              </Pressable>
            </View>
          ),
        }}
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.body, { paddingTop: insets.top + 64 }]}>
        <View style={styles.top}>
          <Pressable
            onPress={() => router.push({ pathname: '/preview/[id]', params: { id: String(book.bookId) } })}
            accessibilityRole="button"
            accessibilityLabel="Preview the front and back cover">
            <BookCover coverUrl={book.coverUrl} isbn={book.isbn} title={book.title} author={book.authorName} width={150} />
          </Pressable>
          <View style={styles.topText}>
            <ThemedText type="title" numberOfLines={4} style={styles.title}>
              {book.title}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.author}>
              {book.authorName}
            </ThemedText>
            <View style={[styles.pill, { backgroundColor: theme.backgroundSelected }]}>
              <ThemedText type="captionStrong">{book.categoryName}</ThemedText>
            </View>
            <View style={[styles.pill, styles.availability, { backgroundColor: available ? theme.primarySoft : theme.backgroundSelected }]}>
              <Ionicons name={available ? 'checkmark-circle' : 'close-circle'} size={18} color={available ? theme.success : theme.danger} />
              <ThemedText type="captionStrong">{available ? 'Available' : 'Unavailable'}</ThemedText>
            </View>
            <ThemedText type="caption" themeColor="textSecondary">
              {book.availableCopies} of {book.totalCopies} cop{book.totalCopies === 1 ? 'y' : 'ies'} available
            </ThemedText>
          </View>
        </View>

        <View style={styles.padded}>
          <ProgressStrip book={book} />
        </View>

        <View style={styles.padded}>
          <UnderlineTabs
            value={tab}
            onChange={setTab}
            options={[
              { value: 'about', label: 'About' },
              { value: 'preview', label: 'Preview' },
              { value: 'theme', label: 'Theme' },
              { value: 'quotes', label: 'Quotes' },
            ]}
          />
          <View style={styles.tabContent}>
            {tab === 'about' ? <AboutTab book={book} /> : tab === 'preview' ? <PreviewTab book={book} /> : tab === 'theme' ? <ThemeTab book={book} /> : <QuotesTab book={book} />}
          </View>
        </View>

        <View style={styles.padded}>
          <View style={[styles.facts, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
            <Fact label="ISBN" value={book.isbn} />
            <Fact label="Published" value={book.publishedYear} />
            <Fact label="Total copies" value={book.totalCopies} />
            <Fact label="Available" value={book.availableCopies} />
          </View>
        </View>
      </ScrollView>

      <ActionBar book={book} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { paddingBottom: 150, gap: 22 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shareButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', gap: 18, paddingHorizontal: 24 },
  topText: { flex: 1, gap: 8, justifyContent: 'center' },
  title: { fontSize: 26, lineHeight: 33 },
  author: { fontSize: 16 },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 7, borderRadius: Radius.pill },
  availability: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  padded: { paddingHorizontal: 24 },
  tabContent: { paddingTop: 16 },
  tabBody: { gap: 14 },
  readingText: { fontSize: 16.5, lineHeight: 27 },
  readMore: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  more: { gap: 6 },
  motto: { fontSize: 22, lineHeight: 31 },
  quote: { gap: 4, paddingLeft: 12, borderLeftWidth: 3 },
  empty: { lineHeight: 22 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, padding: 16, borderRadius: Radius.lg },
  fact: { width: '50%', gap: 2, paddingRight: 8 },
  actionBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
  },
  mainButton: { flex: 1.5 },
  sideButton: { flex: 1 },
});
