import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Fonts, Forest, Shadow, Palette } from '@/constants/theme';
import type { Book } from '@/types/api';
import { ThemedText } from '../themed-text';

// The first words of a text, cut at a word boundary.
function excerpt(text: string | null | undefined, max: number): string | undefined {
  const clean = text?.replace(/\s+/g, ' ').trim();
  if (!clean) return undefined;
  if (clean.length <= max) return clean;
  return clean.slice(0, max).replace(/\s+\S*$/, '') + '…';
}

// Bars derived from the ISBN digits: a barcode-style mark for the cover (decorative, not a scannable code).
function Barcode({ isbn }: { isbn: string }) {
  const digits = isbn.replace(/\D/g, '').slice(0, 13).split('').map(Number);
  const bars = digits.flatMap((digit) => [
    { width: 1 + (digit % 3), key: 'a' },
    { width: 1 + ((digit + 1) % 2), key: 'b' },
  ]);

  return (
    <View style={styles.barcode}>
      <View style={styles.bars}>
        {bars.map((bar, index) => (
          <View key={index} style={{ width: bar.width, height: 30, marginRight: 1.5, backgroundColor: index % 2 === 0 ? Palette.ink : 'transparent' }} />
        ))}
      </View>
      <ThemedText style={styles.isbn}>{isbn}</ThemedText>
    </View>
  );
}

// A back cover built only from what the library holds about the book: its own description (if it has one),
// its details and its ISBN. Nothing is invented.
export function BookBackCover({ book, width }: { book: Book; width: number }) {
  const height = Math.round(width * 1.5);
  const blurb = excerpt(book.previewAbstract, 230) ?? excerpt(book.previewIntroduction, 230) ?? excerpt(book.previewMotto, 160);
  const compact = width < 190;

  return (
    <View style={[styles.card, Shadow.card, { width, height, padding: Math.round(width * 0.09) }]}>
      <View style={styles.brand}>
        <Ionicons name="leaf" size={compact ? 11 : 14} color={Forest.accent} />
        <ThemedText style={[styles.brandText, { fontSize: compact ? 9 : 11 }]}>GREENLEAF LIBRARY</ThemedText>
      </View>

      <View style={styles.middle}>
        <ThemedText numberOfLines={2} style={[styles.title, { fontSize: compact ? 15 : 19, lineHeight: compact ? 20 : 25 }]}>
          {book.title}
        </ThemedText>
        {blurb ? (
          <ThemedText numberOfLines={compact ? 6 : 9} style={[styles.blurb, { fontSize: compact ? 10.5 : 12.5, lineHeight: compact ? 15 : 18 }]}>
            {blurb}
          </ThemedText>
        ) : null}
      </View>

      <View style={styles.bottom}>
        <ThemedText style={[styles.meta, { fontSize: compact ? 9.5 : 11 }]} numberOfLines={1}>
          {book.authorName} · {book.categoryName} · {book.publishedYear}
        </ThemedText>
        <Barcode isbn={book.isbn} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: Forest.panel, borderRadius: 10, justifyContent: 'space-between', overflow: 'hidden' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandText: { color: Forest.accent, fontFamily: Fonts.semibold, letterSpacing: 1.2 },
  middle: { gap: 10 },
  title: { color: Forest.text, fontFamily: Fonts.heading },
  blurb: { color: Forest.textMuted, fontFamily: Fonts.reading },
  bottom: { gap: 8 },
  meta: { color: Forest.textMuted, fontFamily: Fonts.body },
  barcode: { backgroundColor: Palette.cream, borderRadius: 4, paddingVertical: 6, alignItems: 'center', gap: 2 },
  bars: { flexDirection: 'row', height: 30, overflow: 'hidden', maxWidth: '100%' },
  isbn: { color: Palette.ink, fontFamily: Fonts.body, fontSize: 9, letterSpacing: 1.2 },
});
