import { StyleSheet, View } from 'react-native';

import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SkeletonBox, SkeletonGroup, SkeletonText } from './skeleton';

// Matches the quote cards on My Quotes: the cover and the passage, then a row of four actions.
export function SkeletonQuoteList({ count = 3 }: { count?: number }) {
  const theme = useTheme();
  return (
    <SkeletonGroup label="Loading your quotes" style={styles.list}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.card, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.top}>
            <SkeletonBox width={64} height={96} radius={5} />
            <View style={styles.text}>
              <SkeletonText lines={3} lineHeight={15} gap={10} lastWidth="55%" />
              <SkeletonBox width={90} height={11} radius={6} />
            </View>
          </View>
          <View style={styles.actions}>
            {[0, 1, 2, 3].map((key) => (
              <SkeletonBox key={key} width={22} height={22} radius={11} />
            ))}
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 20, gap: 12 },
  card: { padding: 16, gap: 14, borderRadius: Radius.lg },
  top: { flexDirection: 'row', gap: 14 },
  text: { flex: 1, gap: 12, justifyContent: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 26 },
});
