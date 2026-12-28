import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Fonts, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from '../themed-text';

export type PickerOption<T extends string | number> = { value: T; label: string; detail?: string };

type Props<T extends string | number> = {
  label: string;
  value: T | undefined;
  options: PickerOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
};

// A "select": looks like a text field, opens a list (with a search box when the list is long).
export function PickerField<T extends string | number>({ label, value, options, onChange, placeholder = 'Choose…', error, disabled }: Props<T>) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = options.find((option) => option.value === value);
  const shown = query.trim()
    ? options.filter((option) => `${option.label} ${option.detail ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()))
    : options;

  return (
    <View style={styles.wrap}>
      <ThemedText type="captionStrong" themeColor="textSecondary">
        {label}
      </ThemedText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? 'not chosen'}`}
        disabled={disabled}
        onPress={() => {
          setQuery('');
          setOpen(true);
        }}
        style={[
          styles.field,
          { backgroundColor: theme.backgroundElement, borderColor: error ? theme.danger : theme.border },
          disabled && { opacity: 0.55 },
        ]}>
        <ThemedText numberOfLines={1} style={styles.value} themeColor={selected ? 'text' : 'textSecondary'}>
          {selected?.label ?? placeholder}
        </ThemedText>
        <Ionicons name="chevron-down" size={18} color={theme.textSecondary} />
      </Pressable>
      {error ? (
        <ThemedText type="caption" themeColor="danger" accessibilityRole="alert">
          {error}
        </ThemedText>
      ) : null}

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close" />
        <View style={[styles.sheet, { backgroundColor: theme.background }]}>
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />
          <ThemedText type="heading" style={styles.title}>
            {label}
          </ThemedText>
          {options.length > 8 ? (
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search"
              placeholderTextColor={theme.textSecondary}
              autoCorrect={false}
              style={[styles.search, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement, fontFamily: Fonts.body }]}
              accessibilityLabel={`Search ${label}`}
            />
          ) : null}
          <FlatList
            data={shown}
            keyExtractor={(option) => String(option.value)}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <ThemedText themeColor="textSecondary" style={styles.empty}>
                Nothing matches.
              </ThemedText>
            }
            renderItem={({ item }) => {
              const isSelected = item.value === value;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    onChange(item.value);
                    setOpen(false);
                  }}
                  style={({ pressed }) => [styles.option, { borderBottomColor: theme.border }, pressed && { backgroundColor: theme.backgroundSelected }]}>
                  <View style={styles.optionText}>
                    <ThemedText type={isSelected ? 'bodyStrong' : 'body'}>{item.label}</ThemedText>
                    {item.detail ? (
                      <ThemedText type="caption" themeColor="textSecondary">
                        {item.detail}
                      </ThemedText>
                    ) : null}
                  </View>
                  {isSelected ? <Ionicons name="checkmark" size={20} color={theme.primary} /> : null}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  field: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderWidth: 1.5, borderRadius: Radius.md },
  value: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(15,27,21,0.45)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '75%', borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 6 },
  title: { paddingHorizontal: 20, paddingBottom: 8 },
  search: { marginHorizontal: 20, marginBottom: 6, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  optionText: { flex: 1, gap: 1 },
  empty: { padding: 24, textAlign: 'center' },
});
