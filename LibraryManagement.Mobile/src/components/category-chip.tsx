import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptics } from '@/utils/haptics';
import { ThemedText } from './themed-text';

type IconName = keyof typeof Ionicons.glyphMap;

// A fitting icon for common category names; anything else gets a book.
const ICONS: [RegExp, IconName][] = [
  [/fiction|novel|fantasy|story|stories/i, 'sparkles-outline'],
  [/science|physics|chemistry|biology|math/i, 'flask-outline'],
  [/tech|computer|program|software|engineering/i, 'hardware-chip-outline'],
  [/histor|biograph|memoir|politic/i, 'time-outline'],
  [/poet|verse|drama|play/i, 'feather-outline' as IconName],
  [/business|money|econom|financ|manage/i, 'briefcase-outline'],
  [/self|health|psycholog|mind|spirit|philosoph/i, 'bulb-outline'],
  [/art|design|music|photo/i, 'color-palette-outline'],
  [/child|kid|young/i, 'happy-outline'],
  [/travel|geograph|nature|adventure/i, 'earth-outline'],
];

export function iconForCategory(name: string): IconName {
  return ICONS.find(([pattern]) => pattern.test(name))?.[1] ?? 'book-outline';
}

type Props = { label: string; selected?: boolean; icon?: IconName; onPress: () => void };

export function CategoryChip({ label, selected, icon, onPress }: Props) {
  const theme = useTheme();
  const color = selected ? theme.onPrimary : theme.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? theme.primary : theme.backgroundElement,
          borderColor: selected ? theme.primary : theme.border,
        },
        pressed && { opacity: 0.85 },
      ]}>
      {icon ? <Ionicons name={icon} size={16} color={selected ? theme.onPrimary : theme.primary} /> : null}
      <ThemedText type="captionStrong" style={{ color }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
});
