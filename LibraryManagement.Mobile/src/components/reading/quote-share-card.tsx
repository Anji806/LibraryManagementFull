import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import type { Quote } from '@/types/api';
import { BookCover } from '../book-cover';

// The picture that is shared: the quote on forest green, with the book and a small Greenleaf Library mark.
// It is drawn off-screen at a fixed size and captured, so it looks the same on every phone.
export const SHARE_CARD_WIDTH = 360;

export function QuoteShareCard({ quote }: { quote: Quote }) {
  // Longer passages get a smaller type size so the card never overflows.
  const size = quote.text.length > 380 ? 15 : quote.text.length > 220 ? 17 : 20;

  return (
    <View style={styles.card} collapsable={false}>
      <Text style={styles.mark}>“</Text>
      <Text style={[styles.text, { fontSize: size, lineHeight: size * 1.5 }]}>{quote.text}</Text>

      <View style={styles.rule} />

      <View style={styles.book}>
        <BookCover coverUrl={quote.coverUrl} isbn={quote.isbn} title={quote.bookTitle} author={quote.authorName} width={44} elevated={false} />
        <View style={styles.bookText}>
          <Text numberOfLines={2} style={styles.title}>
            {quote.bookTitle}
          </Text>
          <Text numberOfLines={1} style={styles.author}>
            {quote.authorName}
            {quote.pageNumber ? ` · p. ${quote.pageNumber}` : ''}
          </Text>
        </View>
      </View>

      <View style={styles.brand}>
        <Ionicons name="leaf" size={13} color="#C8963E" />
        <Text style={styles.brandText}>Greenleaf Library</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: SHARE_CARD_WIDTH, backgroundColor: '#1F4D3A', padding: 28, gap: 14 },
  mark: { color: '#C8963E', fontFamily: Fonts.heading, fontSize: 64, lineHeight: 60, marginBottom: -14 },
  text: { color: '#F7F3EA', fontFamily: Fonts.reading },
  rule: { height: 1, backgroundColor: 'rgba(247,243,234,0.25)', marginTop: 6 },
  book: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bookText: { flex: 1, gap: 2 },
  title: { color: '#F7F3EA', fontFamily: Fonts.headingMedium, fontSize: 15, lineHeight: 20 },
  author: { color: 'rgba(247,243,234,0.75)', fontFamily: Fonts.body, fontSize: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end' },
  brandText: { color: 'rgba(247,243,234,0.7)', fontFamily: Fonts.medium, fontSize: 11, letterSpacing: 0.6 },
});
