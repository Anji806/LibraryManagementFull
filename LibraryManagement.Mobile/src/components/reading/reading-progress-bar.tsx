import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Radius, Palette } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  /** 0 to 1 */
  fraction: number;
  height?: number;
  fillColor?: string;
  trackColor?: string;
  /** When given, tapping the bar jumps to that fraction (0 to 1). */
  onSeek?: (fraction: number) => void;
  label?: string;
  /** A round handle at the end of the fill (the reader's bar). */
  knob?: boolean;
};

// A slim, rounded progress bar. Used on reading cards, the book page and (tappable) in the reader.
export function ReadingProgressBar({ fraction, height = 6, fillColor, trackColor, onSeek, label = 'Reading progress', knob }: Props) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const clamped = Math.max(0, Math.min(1, fraction));

  const bar = (
    <View
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.track, { height, backgroundColor: trackColor ?? theme.backgroundSelected }]}>
      <View
        style={[
          styles.fill,
          { height, width: `${Math.max(clamped > 0 ? 2 : 0, clamped * 100)}%`, backgroundColor: fillColor ?? theme.primary },
        ]}
      />
      {knob && width > 0 ? (
        <View
          style={[
            styles.knob,
            { backgroundColor: fillColor ?? theme.primary, top: (height - 14) / 2, left: Math.max(0, Math.min(width - 14, clamped * width - 7)) },
          ]}
        />
      ) : null}
    </View>
  );

  if (!onSeek) {
    return (
      <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}>
        {bar}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="adjustable"
      accessibilityLabel={`${label}. Tap to jump to a page.`}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      hitSlop={{ top: 12, bottom: 12 }}
      onPress={(event) => {
        if (width > 0) onSeek(Math.max(0, Math.min(1, event.nativeEvent.locationX / width)));
      }}>
      {bar}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: Radius.pill },
  knob: { position: 'absolute', width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: Palette.white },
  fill: { borderRadius: Radius.pill },
});
