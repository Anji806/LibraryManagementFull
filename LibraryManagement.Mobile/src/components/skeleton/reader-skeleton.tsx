import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SkeletonBox, SkeletonGroup, SkeletonText } from './skeleton';

/** What the reader shows while the book is being prepared: a blank page that shimmers, and download progress. */
export function SkeletonReaderPage({ progress }: { progress?: number }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const percent = progress !== undefined && progress > 0 ? ` ${Math.round(progress * 100)}%` : '';

  return (
    <SkeletonGroup label="Preparing your book" style={[styles.root, { backgroundColor: theme.background, paddingTop: insets.top + 72 }]}>
      <View style={[styles.page, Shadow.floating, { backgroundColor: theme.backgroundElement }]}>
        <SkeletonBox width="46%" height={22} radius={11} />
        <View style={styles.lines}>
          <SkeletonText lines={6} lineHeight={11} gap={10} lastWidth="55%" />
          <SkeletonText lines={5} lineHeight={11} gap={10} lastWidth="72%" />
          <SkeletonText lines={4} lineHeight={11} gap={10} lastWidth="40%" />
        </View>
      </View>
      <ThemedText themeColor="textSecondary" style={styles.caption}>
        Preparing your book…{percent}
      </ThemedText>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', gap: 22 },
  page: { width: '78%', aspectRatio: 0.7, borderRadius: Radius.sm, padding: 22, gap: 26 },
  lines: { gap: 22 },
  caption: { textAlign: 'center' },
});
