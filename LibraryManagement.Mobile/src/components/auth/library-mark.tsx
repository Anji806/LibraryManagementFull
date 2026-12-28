import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Palette } from '@/constants/theme';

// The library's mark: four books on a shelf, drawn in a 120-unit box. The app icon and the native splash image use
// the same drawing, so the splash turns into the animated loader without a jump.
const BOX = 120;
const LEAF = '#8FD6A4';
const BOOKS = [
  { left: 16, width: 18, height: 58, color: LEAF, band: Palette.forest, tilt: 0 },
  { left: 37, width: 22, height: 74, color: Palette.cream, band: Palette.gold, tilt: 0 },
  { left: 62, width: 16, height: 64, color: Palette.gold, band: Palette.cream, tilt: 0 },
  { left: 94, width: 17, height: 60, color: Palette.cream, band: LEAF, tilt: -14 },
];
const HOP = 260;
const REST = 700;

function Book({ index, unit, moving }: { index: number; unit: number; moving: boolean }) {
  const { left, width, height, color, band, tilt } = BOOKS[index];
  const lift = useSharedValue(0);

  // Each book is lifted in turn, like someone running a finger along the shelf.
  useEffect(() => {
    if (!moving) return undefined;
    const others = (BOOKS.length - 1) * HOP;
    lift.value = withDelay(
      index * HOP,
      withRepeat(
        withSequence(
          withTiming(1, { duration: HOP, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: HOP, easing: Easing.in(Easing.quad) }),
          withDelay(others + REST - HOP, withTiming(0, { duration: 0 })),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(lift);
  }, [index, moving, lift]);

  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: -13 * unit * lift.value }, { rotate: `${tilt * (1 - lift.value)}deg` }],
  }));

  return (
    <Animated.View
      style={[
        styles.book,
        {
          left: left * unit, bottom: 21 * unit, width: width * unit, height: height * unit,
          backgroundColor: color, borderRadius: 3 * unit, paddingTop: 10 * unit, gap: 4 * unit,
        },
        animated,
      ]}>
      <View style={{ height: 3 * unit, backgroundColor: band }} />
      <View style={{ height: 3 * unit, backgroundColor: band }} />
    </Animated.View>
  );
}

export function LibraryMark({ size = BOX, animated = false }: { size?: number; animated?: boolean }) {
  const reduceMotion = useReducedMotion();
  const unit = size / BOX;
  return (
    <View style={{ width: size, height: size }} accessible={false} importantForAccessibility="no-hide-descendants">
      {BOOKS.map((_, index) => (
        <Book key={index} index={index} unit={unit} moving={animated && !reduceMotion} />
      ))}
      <View
        style={[styles.shelf, { left: 10 * unit, bottom: 14 * unit, width: 102 * unit, height: 6 * unit, borderRadius: 3 * unit }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  book: { position: 'absolute', overflow: 'hidden', transformOrigin: '0% 100%' },
  shelf: { position: 'absolute', backgroundColor: Palette.cream },
});
