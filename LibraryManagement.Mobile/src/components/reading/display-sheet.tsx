import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import type { ReaderTheme } from '@/components/pdf/pdf-viewer.types';
import { Fonts, Radius } from '@/constants/theme';
import { NumText } from '@/components/numerals';
import { Button } from '../button';
import { READER_COLORS, THEME_ICON } from './reader-colors';

type Colors = (typeof READER_COLORS)[keyof typeof READER_COLORS];

type Props = {
  theme: ReaderTheme;
  colors: Colors;
  completed: boolean;
  onTheme: (theme: ReaderTheme) => void;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFit: () => void;
  onProgress: () => void;
  onQuotes: () => void;
  onToggleCompleted: () => void;
  onClose: () => void;
};

const THEMES: { value: ReaderTheme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'sepia', label: 'Sepia' },
  { value: 'dark', label: 'Dark' },
];

// The "Aa" sheet. A PDF keeps its own type size, so "text size" here is zoom; the reading theme changes the page
// colours. The less-used reading actions (progress, quotes, completed) live here too.
export function DisplaySheet({ theme, colors, completed, onTheme, onZoomOut, onZoomIn, onFit, onProgress, onQuotes, onToggleCompleted, onClose }: Props) {
  const round = [styles.round, { borderColor: colors.border, backgroundColor: colors.page }];

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: colors.bar }]}>
        <View style={[styles.grabber, { backgroundColor: colors.border }]} />

        <NumText style={[styles.label, { color: colors.muted, fontFamily: Fonts.medium }]}>Page size</NumText>
        <View style={styles.zoomRow}>
          <Pressable onPress={onZoomOut} accessibilityRole="button" accessibilityLabel="Zoom out" style={round}>
            <Ionicons name="remove" size={22} color={colors.text} />
          </Pressable>
          <Pressable onPress={onFit} accessibilityRole="button" accessibilityLabel="Fit the page to the screen" style={[styles.fit, { borderColor: colors.border, backgroundColor: colors.page }]}>
            <Ionicons name="scan-outline" size={18} color={colors.text} />
            <NumText style={{ color: colors.text, fontFamily: Fonts.medium }}>Fit to screen</NumText>
          </Pressable>
          <Pressable onPress={onZoomIn} accessibilityRole="button" accessibilityLabel="Zoom in" style={round}>
            <Ionicons name="add" size={22} color={colors.text} />
          </Pressable>
        </View>

        <NumText style={[styles.label, { color: colors.muted, fontFamily: Fonts.medium }]}>Reading theme</NumText>
        <View style={styles.themeRow}>
          {THEMES.map((option) => {
            const selected = option.value === theme;
            const swatch = READER_COLORS[option.value];
            return (
              <Pressable
                key={option.value}
                onPress={() => onTheme(option.value)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[styles.theme, { backgroundColor: swatch.page, borderColor: selected ? colors.accent : colors.border, borderWidth: selected ? 2.5 : 1 }]}>
                <Ionicons name={THEME_ICON[option.value]} size={20} color={swatch.text} />
                <NumText style={{ color: swatch.text, fontFamily: Fonts.medium, fontSize: 13 }}>{option.label}</NumText>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.actions}>
          <Button title="Reading progress" icon="stats-chart-outline" variant="secondary" onPress={onProgress} />
          <Button title="My quotes" icon="chatbox-ellipses-outline" variant="secondary" onPress={onQuotes} />
          <Button title={completed ? 'Mark as not completed' : 'Mark as completed'} icon="checkmark-circle-outline" variant="secondary" onPress={onToggleCompleted} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,27,21,0.45)' },
  sheet: { borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, padding: 20, paddingTop: 10, gap: 12 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 4 },
  label: { fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 6 },
  zoomRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  round: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  fit: { flex: 1, height: 48, borderRadius: 24, borderWidth: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  themeRow: { flexDirection: 'row', gap: 10 },
  theme: { flex: 1, height: 64, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', gap: 4 },
  actions: { gap: 10, marginTop: 8 },
});
