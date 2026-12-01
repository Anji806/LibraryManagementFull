import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Fonts, Radius, Palette } from '@/constants/theme';
import { NumText } from '@/components/numerals';
import { Button } from '../button';
import type { READER_COLORS } from './reader-colors';

type Props = {
  visible: boolean;
  currentPage: number;
  totalPages: number;
  colors: (typeof READER_COLORS)[keyof typeof READER_COLORS];
  onGo: (page: number) => void;
  onClose: () => void;
};

// A small dialog to jump to a page number. Mounted fresh each time it opens (new key from the parent).
export function GoToPageSheet({ visible, currentPage, totalPages, colors, onGo, onClose }: Props) {
  const [value, setValue] = useState(String(currentPage));
  const page = Number.parseInt(value, 10);
  const valid = Number.isFinite(page) && page >= 1 && page <= totalPages;

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.center} pointerEvents="box-none">
        <View style={[styles.card, { backgroundColor: colors.bar }]}>
          <NumText style={[styles.title, { color: colors.text, fontFamily: Fonts.heading }]}>Go to page</NumText>
          <View style={styles.row}>
            <TextInput
              autoFocus
              selectTextOnFocus
              value={value}
              onChangeText={(next) => setValue(next.replace(/\D/g, '').slice(0, 5))}
              keyboardType="number-pad"
              returnKeyType="go"
              onSubmitEditing={() => valid && onGo(page)}
              style={[styles.input, { color: colors.text, borderColor: valid ? colors.border : Palette.danger, backgroundColor: colors.page, fontFamily: Fonts.numeric }]}
              accessibilityLabel="Page number"
            />
            <NumText style={[styles.of, { color: colors.muted, fontFamily: Fonts.body }]}>of {totalPages}</NumText>
          </View>
          <Button title="Go" disabled={!valid} onPress={() => onGo(page)} />
          <Button title="Cancel" variant="ghost" onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(15,27,21,0.5)' },
  center: { flex: 1, justifyContent: 'center', padding: 24 },
  card: { borderRadius: Radius.xl, padding: 22, gap: 12 },
  title: { fontSize: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  input: { width: 110, borderWidth: 1.5, borderRadius: Radius.md, paddingHorizontal: 14, paddingVertical: 10, fontSize: 20, textAlign: 'center' },
  of: { fontSize: 16 },
});
