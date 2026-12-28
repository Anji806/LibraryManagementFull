import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useEffect, useState } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// One animation clock per group of placeholders: every box in a SkeletonGroup shimmers in step, and the
// animation runs on the UI thread (Reanimated), so it stays smooth on Android even while the JS thread is busy.
// Boxes outside a group, or with reduced motion turned on, are simply static.
const ShimmerContext = createContext<SharedValue<number> | null>(null);

const CLEAR = 'rgba(255,255,255,0)';

type GroupProps = { children: React.ReactNode; label?: string; style?: StyleProp<ViewStyle> };

export function SkeletonGroup({ children, label = 'Loading', style }: GroupProps) {
  const progress = useSharedValue(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (reduceMotion) return undefined;
    progress.value = 0;
    progress.value = withRepeat(withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }), -1, false);
    return () => cancelAnimation(progress); // stop the loop when the skeleton goes away
  }, [reduceMotion, progress]);

  return (
    <ShimmerContext.Provider value={reduceMotion ? null : progress}>
      {/* One accessible element announcing "Loading"; the grey boxes are hidden from screen readers. */}
      <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={style}>
        {children}
      </View>
    </ShimmerContext.Provider>
  );
}

function Sweep({ progress, width }: { progress: SharedValue<number>; width: number }) {
  const theme = useTheme();
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(progress.value, [0, 1], [-width, width]) }],
  }));

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, animated]}>
      <LinearGradient
        colors={[CLEAR, theme.skeletonHighlight, CLEAR]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

type BoxProps = {
  width?: DimensionValue;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

// A rounded placeholder block with the light band sweeping across it.
export function SkeletonBox({ width = '100%', height, radius = Radius.sm, style }: BoxProps) {
  const theme = useTheme();
  const progress = useContext(ShimmerContext);
  const [measured, setMeasured] = useState(0);

  return (
    <View
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => setMeasured(event.nativeEvent.layout.width)}
      style={[{ width, height, borderRadius: radius, backgroundColor: theme.skeleton, overflow: 'hidden' }, style]}>
      {progress && measured > 0 ? <Sweep progress={progress} width={measured} /> : null}
    </View>
  );
}

type TextProps = {
  lines?: number;
  /** Height of one line of text, matching the real text's font size. */
  lineHeight?: number;
  /** Width of the last line (a partly filled last line looks like real text). */
  lastWidth?: DimensionValue;
  gap?: number;
  width?: DimensionValue;
};

export function SkeletonText({ lines = 1, lineHeight = 14, lastWidth = '65%', gap = 8, width = '100%' }: TextProps) {
  return (
    <View style={{ width, gap }}>
      {Array.from({ length: lines }, (_, index) => (
        <SkeletonBox
          key={index}
          height={lineHeight}
          radius={lineHeight / 2}
          width={lines > 1 && index === lines - 1 ? lastWidth : '100%'}
        />
      ))}
    </View>
  );
}
