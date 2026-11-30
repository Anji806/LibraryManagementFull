import { useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { useBookFileInfo } from '@/hooks/use-reading';
import { useTheme } from '@/hooks/use-theme';
import { deleteBookPdf, setBookPdfEnabled, uploadBookPdf, type PickedPdf } from '@/services/catalogAdminService';
import type { Book } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';
import { formatDate } from '@/utils/format';
import { Button } from '../button';
import { ReadingProgressBar } from '../reading/reading-progress-bar';
import { SkeletonBox, SkeletonGroup } from '../skeleton/skeleton';
import { ThemedText } from '../themed-text';
import { FormSheet } from './form-sheet';

const MAX_MB = 100;

const sizeText = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

type Props = { book: Book; canRemove: boolean; onClose: () => void };

// Upload, replace, hide or remove the complete PDF of a book (the same actions as the web "PDF" dialog).
export function BookPdfSheet({ book, canRemove, onClose }: Props) {
  const theme = useTheme();
  const client = useQueryClient();
  const info = useBookFileInfo(book.bookId);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');

  const current = info.data;
  const hasPdf = Boolean(current?.hasPdf);

  async function run(action: () => Promise<void>, doneMessage: string) {
    setBusy(true);
    setError('');
    try {
      await action();
      await client.invalidateQueries({ queryKey: ['book-file', book.bookId] });
      Alert.alert(doneMessage);
    } catch (e) {
      setError(getApiErrorMessage(e, 'The request could not be completed.'));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function choose() {
    setError('');
    const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    if (!asset.name.toLowerCase().endsWith('.pdf')) return setError('Choose a .pdf file.');
    if (asset.size && asset.size > MAX_MB * 1024 * 1024) return setError(`That PDF is larger than ${MAX_MB} MB.`);

    const pdf: PickedPdf = { uri: asset.uri, name: asset.name, mimeType: asset.mimeType ?? 'application/pdf', size: asset.size, file: asset.file };

    const start = () =>
      void run(async () => {
        await uploadBookPdf(book.bookId, pdf, { replace: hasPdf, onProgress: setProgress });
      }, hasPdf ? 'The PDF was replaced.' : 'The PDF was uploaded.');

    if (!hasPdf) return start();
    Alert.alert('Replace the PDF?', 'Readers keep their saved place, but page numbers may change.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Replace', onPress: start },
    ]);
  }

  function remove() {
    Alert.alert('Remove the PDF?', `Readers will no longer be able to read "${book.title}".`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void run(() => deleteBookPdf(book.bookId), 'The PDF was removed.') },
    ]);
  }

  const detail = (label: string, value: string) => (
    <View style={styles.detail} key={label}>
      <ThemedText type="caption" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="captionStrong" numberOfLines={1} style={styles.detailValue}>
        {value}
      </ThemedText>
    </View>
  );

  return (
    <FormSheet
      title="Reading copy (PDF)"
      subtitle={book.title}
      onClose={onClose}
      footer={
        <>
          {error ? (
            <ThemedText type="caption" themeColor="danger" accessibilityRole="alert">
              {error}
            </ThemedText>
          ) : null}
          <Button
            title={busy && progress !== null ? `Uploading ${progress}%…` : hasPdf ? 'Replace PDF' : 'Upload PDF'}
            icon="cloud-upload-outline"
            onPress={() => void choose()}
            loading={busy && progress === null}
            disabled={busy || info.isPending}
          />
          {hasPdf ? (
            <Button
              title={current?.isEnabled ? 'Hide from readers' : 'Make available to readers'}
              variant="secondary"
              disabled={busy}
              onPress={() => void run(() => setBookPdfEnabled(book.bookId, !current?.isEnabled), current?.isEnabled ? 'The PDF is hidden from readers.' : 'The PDF is available to readers again.')}
            />
          ) : null}
          {hasPdf && canRemove ? <Button title="Remove PDF" variant="ghost" disabled={busy} onPress={remove} /> : null}
        </>
      }>
      {info.isPending ? (
        <SkeletonGroup label="Loading PDF details" style={styles.skeleton}>
          <SkeletonBox height={96} radius={14} />
        </SkeletonGroup>
      ) : info.isError ? (
        <ThemedText themeColor="danger">{getApiErrorMessage(info.error, 'Could not load the PDF details.')}</ThemedText>
      ) : hasPdf && current ? (
        <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          {detail('Status', current.isEnabled ? 'Available to readers' : 'Hidden from readers')}
          {detail('Pages', String(current.pageCount))}
          {detail('Size', sizeText(current.sizeBytes))}
          {detail('Version', String(current.version))}
          {current.originalFileName ? detail('File', current.originalFileName) : null}
          {current.updatedAt ? detail('Updated', formatDate(current.updatedAt)) : null}
        </View>
      ) : (
        <ThemedText themeColor="textSecondary">
          This book has no PDF yet. Upload the complete book to let members read it in the app.
        </ThemedText>
      )}

      {progress !== null ? <ReadingProgressBar fraction={progress / 100} label="Upload progress" height={8} /> : null}

      <ThemedText type="caption" themeColor="textSecondary">
        PDF files up to {MAX_MB} MB. Only upload books the library is allowed to distribute.
      </ThemedText>
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  skeleton: { gap: 8 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  detailValue: { flex: 1, textAlign: 'right' },
});
