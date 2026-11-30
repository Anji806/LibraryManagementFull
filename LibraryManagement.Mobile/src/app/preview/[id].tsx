import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookBackCover } from '@/components/book/book-back-cover';
import { ReadButton } from '@/components/book/read-button';
import { BookCover } from '@/components/book-cover';
import { ErrorView } from '@/components/state-views';
import { SkeletonBox, SkeletonGroup } from '@/components/skeleton/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Radius, Shadow } from '@/constants/theme';
import { useBook } from '@/hooks/use-books';
import { useTheme } from '@/hooks/use-theme';
import type { Book } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';

type Face = { key: 'front' | 'back'; label: string };
const FACES: Face[] = [
  { key: 'front', label: 'Front Cover' },
  { key: 'back', label: 'Back Cover' },
];

// One real sentence about the book for the caption: its motto, else the start of its introduction.
function caption(book: Book): string | undefined {
  const motto = book.previewMotto?.trim();
  if (motto) return motto;
  const intro = book.previewIntroduction?.replace(/\s+/g, ' ').trim();
  if (!intro) return undefined;
  const first = intro.match(/^.+?[.!?](\s|$)/)?.[0].trim() ?? intro;
  return first.length > 150 ? first.slice(0, 150).replace(/\s+\S*$/, '') + '…' : first;
}

// The "Book Preview" screen: the front cover and the back cover side by side, swiped like the faces of a real book.
export default function BookPreviewScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useBook(Number(id));
  const [index, setIndex] = useState(0);

  const cardWidth = Math.min(Math.round(width * 0.68), 300);
  const gap = 18;
  const side = (width - cardWidth) / 2;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const header = (book?: Book) => (
    <View style={styles.header}>
      <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel="Go back" style={styles.headerButton}>
        <Ionicons name="arrow-back" size={24} color={theme.text} />
      </Pressable>
      <ThemedText type="heading" accessibilityRole="header">
        Book Preview
      </ThemedText>
      <Pressable
        disabled={!book}
        onPress={() => book && void Share.share({ message: `${book.title} by ${book.authorName}` }).catch(() => undefined)}
        accessibilityRole="button"
        accessibilityLabel="Share this book"
        style={[styles.headerButton, !book && { opacity: 0.3 }]}>
        <Ionicons name="share-social-outline" size={22} color={theme.text} />
      </Pressable>
    </View>
  );

  if (query.isPending) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
        {header()}
        <SkeletonGroup label="Loading the book preview" style={styles.skeleton}>
          <SkeletonBox width={cardWidth} height={Math.round(cardWidth * 1.5)} radius={12} />
          <SkeletonBox width={90} height={14} radius={7} />
          <SkeletonBox height={56} radius={16} style={styles.skeletonCaption} />
          <SkeletonBox height={52} radius={999} style={styles.skeletonCaption} />
        </SkeletonGroup>
      </SafeAreaView>
    );
  }

  if (query.isError || !query.data) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
        {header()}
        <ErrorView message={getApiErrorMessage(query.error, 'Could not load this book.')} onRetry={() => void query.refetch()} />
      </SafeAreaView>
    );
  }

  const book = query.data;
  const text = caption(book);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      {header(book)}

      <View style={styles.stage}>
        <FlatList
          data={FACES}
          horizontal
          keyExtractor={(face) => face.key}
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardWidth + gap}
          decelerationRate="fast"
          contentContainerStyle={{ paddingHorizontal: side }}
          ItemSeparatorComponent={() => <View style={{ width: gap }} />}
          onMomentumScrollEnd={(event) => setIndex(Math.round(event.nativeEvent.contentOffset.x / (cardWidth + gap)))}
          renderItem={({ item, index: i }) => (
            <View style={[{ width: cardWidth }, i !== index && styles.dim]} accessible accessibilityLabel={`${item.label}. Swipe to see the other side.`}>
              {item.key === 'front' ? (
                <BookCover coverUrl={book.coverUrl} isbn={book.isbn} title={book.title} author={book.authorName} width={cardWidth} />
              ) : (
                <BookBackCover book={book} width={cardWidth} />
              )}
              <ThemedText type="bodyStrong" style={styles.faceLabel}>
                {item.label}
              </ThemedText>
            </View>
          )}
        />
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {FACES.map((face, i) => (
            <View key={face.key} style={[styles.dot, { width: i === index ? 22 : 8, backgroundColor: i === index ? theme.text : theme.border }]} />
          ))}
        </View>
      </View>

      <View style={styles.bottom}>
        {text ? (
          <View style={[styles.caption, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
            <Ionicons name="book-outline" size={24} color={theme.text} />
            <ThemedText type="reading" style={styles.captionText} numberOfLines={3}>
              {text}
            </ThemedText>
          </View>
        ) : null}
        <ReadButton book={book} variant="outline" />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, justifyContent: 'center', gap: 16 },
  dim: { opacity: 0.8 },
  faceLabel: { textAlign: 'center', marginTop: 14 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  dot: { height: 8, borderRadius: 4 },
  bottom: { paddingHorizontal: 20, paddingBottom: 12, gap: 14 },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: Radius.lg },
  captionText: { flex: 1, fontSize: 14, lineHeight: 21 },
  skeleton: { flex: 1, alignItems: 'center', gap: 16, paddingTop: 20, paddingHorizontal: 20 },
  skeletonCaption: { alignSelf: 'stretch' },
});
