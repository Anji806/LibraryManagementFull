import { StyleSheet, View } from 'react-native';

import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SkeletonBox, SkeletonGroup } from './skeleton';

// Matches StaffRow: two or three text lines and a few round action buttons.
export function SkeletonStaffRows({ count = 6, actions = 2, label = 'Loading' }: { count?: number; actions?: number; label?: string }) {
  const theme = useTheme();
  return (
    <SkeletonGroup label={label} style={styles.list}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.row, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.text}>
            <SkeletonBox width="62%" height={15} radius={8} />
            <SkeletonBox width="42%" height={11} radius={6} />
            <SkeletonBox width="30%" height={11} radius={6} />
          </View>
          {Array.from({ length: actions }, (_, a) => (
            <SkeletonBox key={a} width={36} height={36} radius={18} />
          ))}
        </View>
      ))}
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: Radius.lg },
  text: { flex: 1, gap: 7 },
});
