import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Fonts, Radius, Shadow } from '@/constants/theme';
import { useCover } from '@/hooks/use-cover';
import { ThemedText } from './themed-text';

// Cover tile colours used when a book has no picture; picked from the title so a book always looks the same.
const PALETTES: [string, string][] = [
  ['#1F4D3A', '#E1ECE4'],
  ['#7A3E2B', '#F6E4D8'],
  ['#2D3E66', '#DDE5F6'],
  ['#6B4A1F', '#F7E8C8'],
  ['#4A3366', '#E9DDF6'],
  ['#2F5D62', '#D8EEEF'],
];

function paletteFor(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  return PALETTES[hash % PALETTES.length];
}

type Props = {
  coverUrl?: string | null;
  isbn?: string | null;
  title: string;
  author?: string;
  width: number;
  elevated?: boolean;
};

// Book cover in a 2:3 frame: the picture (database cover, then Open Library by ISBN, then by title),
// or a designed tile with the title when no picture can be found.
export function BookCover({ coverUrl, isbn, title, author, width, elevated = true }: Props) {
  const { uri, onError } = useCover({ coverUrl, isbn, title, author });
  const height = Math.round(width * 1.5);
  const [bg, fg] = paletteFor(title);
  const frame = [{ width, height, borderRadius: Math.max(6, width * 0.06) }, elevated && Shadow.card];

  if (uri) {
    return (
      <View style={frame}>
        <Image
          source={{ uri }}
          style={[StyleSheet.absoluteFill, { borderRadius: Math.max(6, width * 0.06), backgroundColor: bg }]}
          contentFit="cover"
          transition={180}
          onError={onError}
          accessibilityLabel={`Cover of ${title}`}
        />
      </View>
    );
  }

  return (
    <View
      style={[frame, styles.tile, { backgroundColor: bg, padding: width * 0.1 }]}
      accessibilityLabel={`No cover for ${title}`}>
      <View style={[styles.rule, { backgroundColor: fg }]} />
      <ThemedText
        numberOfLines={4}
        style={{
          color: fg,
          fontFamily: Fonts.heading,
          fontSize: Math.max(11, width * 0.13),
          lineHeight: Math.max(14, width * 0.17),
          textAlign: 'center',
        }}>
        {title}
      </ThemedText>
      {author ? (
        <ThemedText numberOfLines={1} style={{ color: fg, opacity: 0.8, fontSize: Math.max(9, width * 0.075) }}>
          {author}
        </ThemedText>
      ) : (
        <View style={styles.spacer} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'space-between', overflow: 'hidden', borderRadius: Radius.sm },
  rule: { width: '30%', height: 2, borderRadius: 1, opacity: 0.7 },
  spacer: { height: 2 },
});
