import { useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Forest, Palette, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { LibraryMark } from './auth/library-mark';
import { ShelfStrip } from './auth/shelf-strip';
import { ThemedText } from './themed-text';

type Props = { headline: string; subtitle: string; children: React.ReactNode };

// Shared frame for the signed-out screens: a green wall with a shelf of books, and the form on a sheet in front.
// While typing, the wall shrinks to one line so the fields stay in view.
export function AuthLayout({ headline, subtitle, children }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <SafeAreaView edges={['top']}>
          <View style={[styles.brand, typing && styles.brandTyping]}>
            <LibraryMark size={40} />
            <ThemedText type="heading" style={{ color: Forest.text }}>
              Greenleaf Library
            </ThemedText>
          </View>
          {typing ? null : (
            <>
              <View style={styles.words}>
                <ThemedText type="display" style={styles.headline} accessibilityRole="header">
                  {headline}
                </ThemedText>
                <ThemedText style={{ color: Forest.textMuted }}>{subtitle}</ThemedText>
              </View>
              <ShelfStrip />
            </>
          )}
        </SafeAreaView>

        <Animated.View
          entering={reduceMotion ? undefined : FadeInUp.duration(420)}
          style={[styles.sheet, { backgroundColor: theme.background }]}>
          <ScrollView
            contentContainerStyle={[styles.sheetBody, { paddingBottom: 24 + insets.bottom }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, backgroundColor: Palette.forest },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 24, paddingTop: 14 },
  brandTyping: { paddingBottom: 14 },
  words: { paddingHorizontal: 24, paddingTop: 22, paddingBottom: 20, gap: 4 },
  headline: { color: Forest.text, fontSize: 36, lineHeight: 42 },
  sheet: { flex: 1, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, marginTop: -14, overflow: 'hidden' },
  sheetBody: { padding: 24, paddingTop: 28, gap: 16, flexGrow: 1 },
});
