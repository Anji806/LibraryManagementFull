import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Fonts, Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from './themed-text';

type Props = Omit<TextInputProps, 'style'> & {
  value: string;
  onChangeText: (text: string) => void;
  /** Right-hand slot, e.g. the filter button. */
  trailing?: React.ReactNode;
};

export function SearchBar({ value, onChangeText, trailing, ...rest }: Props) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <View style={[styles.box, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
        <Ionicons name="search" size={19} color={theme.textSecondary} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder="Search by title, author or category"
          placeholderTextColor={theme.textSecondary}
          style={[styles.input, { color: theme.text }]}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel="Search books"
          {...rest}
        />
        {value ? (
          <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={19} color={theme.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {trailing}
    </View>
  );
}

// A search bar that only opens the Explore tab when tapped (used on Home).
export function SearchBarButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="search"
      accessibilityLabel="Search books"
      style={[styles.box, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
      <Ionicons name="search" size={19} color={theme.textSecondary} />
      <ThemedText themeColor="textSecondary">Let&apos;s find your book...</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  box: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    minHeight: 52,
    borderRadius: Radius.pill,
  },
  input: { flex: 1, fontFamily: Fonts.body, fontSize: 18, paddingVertical: 10 },
});
