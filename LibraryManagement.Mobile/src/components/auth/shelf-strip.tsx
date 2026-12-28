import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { Palette } from '@/constants/theme';

// A long row of books standing behind the form. Mostly quiet greens, with a few in gold and cream.
const GREENS = ['#2B6049', '#357256', '#28573F', '#3F8062'];
const SPINES = Array.from({ length: 34 }, (_, i) => ({
  width: 12 + ((i * 7) % 5) * 3,
  height: 40 + ((i * 11) % 7) * 6,
  color: i % 9 === 4 ? Palette.gold : i % 11 === 7 ? Palette.cream : GREENS[(i * 3) % GREENS.length],
}));

export function ShelfStrip() {
  const reduceMotion = useReducedMotion();
  return (
    <View style={styles.row} accessible={false} importantForAccessibility="no-hide-descendants">
      {SPINES.map((spine, i) => (
        <Animated.View
          key={i}
          entering={reduceMotion ? undefined : FadeInDown.delay(i * 22).duration(380)}
          style={[styles.spine, { width: spine.width, height: spine.height, backgroundColor: spine.color }]}>
          <View style={styles.band} />
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: 84, flexDirection: 'row', alignItems: 'flex-end', gap: 2, overflow: 'hidden' },
  spine: { borderTopLeftRadius: 3, borderTopRightRadius: 3, paddingTop: 9 },
  band: { height: 2, backgroundColor: 'rgba(27,42,34,0.28)' },
});
