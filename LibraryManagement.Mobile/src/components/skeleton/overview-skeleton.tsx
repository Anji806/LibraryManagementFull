import { StyleSheet, View } from 'react-native';

import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SkeletonBox, SkeletonGroup } from './skeleton';

// Matches the stat tiles of the role Overview (a two-column grid; `count` tiles).
export function SkeletonOverview({ count = 3 }: { count?: number }) {
  const theme = useTheme();
  return (
    <SkeletonGroup label="Loading the library overview" style={styles.grid}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.tile, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
          <SkeletonBox width="60%" height={12} radius={6} />
          <SkeletonBox width={44} height={28} radius={14} />
        </View>
      ))}
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { width: '47.5%', flexGrow: 1, padding: 14, borderRadius: Radius.lg, gap: 12 },
});
