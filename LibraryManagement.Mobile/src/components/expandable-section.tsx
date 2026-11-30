import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { LayoutAnimation, Platform, Pressable, StyleSheet, UIManager, View } from 'react-native';

import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from './themed-text';

if (Platform.OS === 'android') UIManager.setLayoutAnimationEnabledExperimental?.(true);

type Props = { title: string; text?: string | null; defaultOpen?: boolean };

// A card section that folds open. Renders nothing when the book has no text for it.
export function ExpandableSection({ title, text, defaultOpen = false }: Props) {
  const theme = useTheme();
  const [open, setOpen] = useState(defaultOpen);

  if (!text?.trim()) return null;

  return (
    <View style={[styles.card, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setOpen((value) => !value);
        }}
        style={styles.header}>
        <ThemedText type="heading" style={styles.title}>
          {title}
        </ThemedText>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.textSecondary} />
      </Pressable>
      {open ? (
        <ThemedText type="reading" themeColor="textSecondary" style={styles.body}>
          {text}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, gap: 12 },
  title: { fontSize: 17, lineHeight: 24, flex: 1 },
  body: { paddingHorizontal: 16, paddingBottom: 16 },
});
