import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Fonts, Radius } from '@/constants/theme';
import { useUpdateQuoteNote } from '@/hooks/use-reading';
import { useTheme } from '@/hooks/use-theme';
import { NOTE_MAX_LENGTH, type Quote } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';
import { Button } from '../button';
import { ThemedText } from '../themed-text';

type Props = { quote: Quote; onClose: () => void };

// Edit (or add, or clear) the personal note on a saved quote. Mounted fresh for each quote (parent sets the key).
export function EditNoteSheet({ quote, onClose }: Props) {
  const theme = useTheme();
  const update = useUpdateQuoteNote();
  const [note, setNote] = useState(quote.note ?? '');
  const [error, setError] = useState('');

  function save() {
    setError('');
    update.mutate(
      { quoteId: quote.quoteId, note: note.trim() },
      { onSuccess: onClose, onError: (e) => setError(getApiErrorMessage(e, 'The note could not be saved.')) },
    );
  }

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.sheet, { backgroundColor: theme.background }]}>
          <ThemedText type="heading">{quote.note ? 'Edit your note' : 'Add a note'}</ThemedText>
          <ThemedText type="reading" themeColor="textSecondary" numberOfLines={3} style={styles.preview}>
            “{quote.text}”
          </ThemedText>
          <TextInput
            autoFocus
            multiline
            value={note}
            onChangeText={(value) => setNote(value.slice(0, NOTE_MAX_LENGTH))}
            placeholder="Why does this passage matter to you?"
            placeholderTextColor={theme.textSecondary}
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
            accessibilityLabel="Personal note"
          />
          <ThemedText type="caption" themeColor="textSecondary" style={styles.counter}>
            {note.length}/{NOTE_MAX_LENGTH}
          </ThemedText>
          {error ? (
            <ThemedText type="caption" themeColor="danger" accessibilityRole="alert">
              {error}
            </ThemedText>
          ) : null}
          <Button title="Save note" onPress={save} loading={update.isPending} />
          <Button title="Cancel" variant="ghost" onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,27,21,0.45)' },
  sheet: { padding: 20, gap: 10, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl },
  preview: { fontSize: 14, lineHeight: 21 },
  input: { minHeight: 100, borderWidth: 1, borderRadius: Radius.md, padding: 14, fontSize: 15, fontFamily: Fonts.body, textAlignVertical: 'top' },
  counter: { textAlign: 'right' },
});
