import { StyleSheet, View } from 'react-native';

import { Forest, Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SkeletonBox, SkeletonGroup } from './skeleton';

const onDark = { backgroundColor: Forest.panelSoft } as const;

// Matches the My Reading view: the dark "Currently Reading" card, the stats row and the row of finished covers.
export function SkeletonReadingDashboard() {
  const theme = useTheme();
  return (
    <SkeletonGroup label="Loading your reading" style={styles.root}>
      <View style={[styles.hero, Shadow.card, { backgroundColor: Forest.panel }]}>
        <SkeletonBox width={92} height={138} radius={6} style={onDark} />
        <View style={styles.heroText}>
          <SkeletonBox width={110} height={12} radius={6} style={onDark} />
          <SkeletonBox width="85%" height={20} radius={10} style={onDark} />
          <SkeletonBox width="50%" height={12} radius={6} style={onDark} />
          <SkeletonBox height={6} radius={3} style={onDark} />
          <SkeletonBox width="65%" height={12} radius={6} style={onDark} />
          <SkeletonBox height={46} radius={Radius.pill} style={onDark} />
        </View>
      </View>

      <View style={styles.section}>
        <SkeletonBox width={130} height={20} radius={10} />
        <View style={[styles.stats, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
          {[0, 1, 2].map((key) => (
            <View key={key} style={styles.stat}>
              <SkeletonBox width={20} height={20} radius={10} />
              <SkeletonBox width={36} height={26} radius={13} />
              <SkeletonBox width={64} height={11} radius={6} />
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <SkeletonBox width={150} height={20} radius={10} />
        <View style={styles.covers}>
          {[0, 1, 2].map((key) => (
            <View key={key} style={styles.cover}>
              <SkeletonBox width={96} height={144} radius={6} />
              <SkeletonBox width={80} height={11} radius={6} />
            </View>
          ))}
        </View>
      </View>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: 20, gap: 24 },
  hero: { flexDirection: 'row', gap: 16, padding: 18, borderRadius: Radius.xl },
  heroText: { flex: 1, gap: 10 },
  section: { gap: 12 },
  stats: { flexDirection: 'row', borderRadius: Radius.lg, paddingVertical: 14 },
  stat: { flex: 1, alignItems: 'center', gap: 6 },
  covers: { flexDirection: 'row', gap: 14 },
  cover: { gap: 8 },
});
