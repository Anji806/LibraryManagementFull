import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { Forest, Palette, Fonts } from '@/constants/theme';
import { ThemedText } from '../themed-text';
import { LibraryMark } from './library-mark';

const SHORTEST = 1900; // long enough for one run along the shelf, so the loader never just flashes

/**
 * The opening screen: covers the app until it is ready, then fades away. `onShown` is called once it is on screen
 * (time to hide the native splash).
 */
export function LibraryLoader({ ready, showName, onShown }: { ready: boolean; showName: boolean; onShown: () => void }) {
  const reduceMotion = useReducedMotion();
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), reduceMotion ? 600 : SHORTEST);
    return () => clearTimeout(timer);
  }, [reduceMotion]);

  if (ready && waited) return null;

  return (
    <Animated.View
      exiting={FadeOut.duration(320)}
      onLayout={onShown}
      style={[StyleSheet.absoluteFill, styles.root]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Opening Greenleaf Library">
      <LibraryMark animated />
      {/* Placed below the centre without moving the mark, which must stay where the splash image was. */}
      <View style={styles.below}>
        {showName ? (
          <Animated.View entering={FadeIn.duration(400)} style={styles.words}>
            <ThemedText type="display" style={styles.name}>
              Greenleaf Library
            </ThemedText>
            <ThemedText style={styles.line}>Setting out the books…</ThemedText>
          </Animated.View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: Palette.forest, alignItems: 'center', justifyContent: 'center' },
  below: { position: 'absolute', top: '50%', left: 0, right: 0, paddingTop: 72 },
  words: { alignItems: 'center', gap: 2 },
  name: { color: Forest.text },
  line: { color: Forest.textMuted, fontFamily: Fonts.readingItalic },
});
