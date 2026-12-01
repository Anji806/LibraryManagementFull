import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Fonts, Radius, Palette } from '@/constants/theme';
import { NumText } from '@/components/numerals';
import { useCreateQuote } from '@/hooks/use-reading';
import { NOTE_MAX_LENGTH, QUOTE_MAX_LENGTH } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';
import { Button } from '../button';
import type { READER_COLORS } from './reader-colors';

type Colors = (typeof READER_COLORS)[keyof typeof READER_COLORS];

type Props = {
  visible: boolean;
  bookId: number;
  bookTitle: string;
  /** The text selected in the reader, if any. */
  initialText: string;
  currentPage: number;
  totalPages: number;
  colors: Colors;
  onClose: () => void;
  onSaved: () => void;
};

// Bottom sheet for saving a quotation. The text comes from the reader's selection, or can be typed or pasted
// when nothing is selected. Mounted fresh each time it opens (the parent gives it a new key), so fields start clean.
export function QuoteSheet({ visible, bookId, bookTitle, initialText, currentPage, totalPages, colors, onClose, onSaved }: Props) {
  const create = useCreateQuote();
  const [text, setText] = useState(initialText.slice(0, QUOTE_MAX_LENGTH));
  const [page, setPage] = useState(String(currentPage));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const tooLong = initialText.length > QUOTE_MAX_LENGTH;

  function save() {
    const pageNumber = Number.parseInt(page, 10);
    if (!text.trim()) return setError('Select some text in the book, or type the passage you want to keep.');
    if (page.trim() && (!Number.isFinite(pageNumber) || pageNumber < 1 || pageNumber > totalPages)) {
      return setError(`Enter a page from 1 to ${totalPages}.`);
    }
    setError('');

    create.mutate(
      { bookId, text: text.trim(), pageNumber: page.trim() ? pageNumber : undefined, note: note.trim() || undefined },
      { onSuccess: onSaved, onError: (e) => setError(getApiErrorMessage(e, 'The quotation could not be saved.')) },
    );
  }

  const input = [styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.page, fontFamily: Fonts.body }];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.sheet, { backgroundColor: colors.bar }]}>
          <View style={[styles.grabber, { backgroundColor: colors.border }]} />
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <NumText style={[styles.title, { color: colors.text, fontFamily: Fonts.heading }]}>Save a quote</NumText>
            <NumText style={[styles.sub, { color: colors.muted, fontFamily: Fonts.body }]} numberOfLines={1}>
              {bookTitle}
            </NumText>

            <NumText style={[styles.label, { color: colors.muted, fontFamily: Fonts.medium }]}>Quotation</NumText>
            <TextInput
              value={text}
              onChangeText={(value) => setText(value.slice(0, QUOTE_MAX_LENGTH))}
              multiline
              placeholder="Select text on the page, or type or paste a passage"
              placeholderTextColor={colors.muted}
              style={[...input, styles.multiline, { fontFamily: Fonts.reading }]}
              accessibilityLabel="Quotation"
            />
            <NumText style={[styles.counter, { color: text.length >= QUOTE_MAX_LENGTH ? Palette.danger : colors.muted, fontFamily: Fonts.body }]}>
              {text.length}/{QUOTE_MAX_LENGTH}
              {tooLong ? ' · the selection was shortened to fit' : ''}
            </NumText>

            <View style={styles.row}>
              <View style={styles.pageField}>
                <NumText style={[styles.label, { color: colors.muted, fontFamily: Fonts.medium }]}>Page</NumText>
                <TextInput
                  value={page}
                  onChangeText={(value) => setPage(value.replace(/\D/g, '').slice(0, 5))}
                  keyboardType="number-pad"
                  style={[...input, { fontFamily: Fonts.numeric }]}
                  accessibilityLabel="Page number"
                />
              </View>
              <NumText style={[styles.of, { color: colors.muted, fontFamily: Fonts.body }]}>of {totalPages}</NumText>
            </View>

            <NumText style={[styles.label, { color: colors.muted, fontFamily: Fonts.medium }]}>Your note (optional)</NumText>
            <TextInput
              value={note}
              onChangeText={(value) => setNote(value.slice(0, NOTE_MAX_LENGTH))}
              multiline
              placeholder="Why does this passage matter to you?"
              placeholderTextColor={colors.muted}
              style={[...input, styles.noteInput]}
              accessibilityLabel="Personal note"
            />

            {error ? (
              <NumText accessibilityRole="alert" style={[styles.error, { fontFamily: Fonts.body }]}>
                {error}
              </NumText>
            ) : null}

            <Button title="Save quote" icon="bookmark-outline" onPress={save} loading={create.isPending} />
            <Button title="Cancel" variant="ghost" onPress={onClose} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,27,21,0.45)' },
  sheet: { maxHeight: 640, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 6 },
  body: { padding: 20, paddingTop: 8, gap: 8 },
  title: { fontSize: 22, lineHeight: 30 },
  sub: { fontSize: 13, marginBottom: 6 },
  label: { fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 6 },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15 },
  multiline: { minHeight: 110, textAlignVertical: 'top', lineHeight: 22 },
  noteInput: { minHeight: 70, textAlignVertical: 'top' },
  counter: { fontSize: 12, textAlign: 'right' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  pageField: { width: 110 },
  of: { fontSize: 14, paddingBottom: 12 },
  error: { color: Palette.danger, fontSize: 13 },
});
