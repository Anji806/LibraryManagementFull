import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useAuthors, useCategories } from '@/hooks/use-books';
import { createBook, updateBook } from '@/services/catalogAdminService';
import type { Book } from '@/types/api';
import type { BookInput } from '@/types/staff';
import { getApiErrorMessage } from '@/utils/errors';
import { Button } from '../button';
import { TextField } from '../text-field';
import { ThemedText } from '../themed-text';
import { FormSheet } from './form-sheet';
import { PickerField } from './picker-field';

type Props = { book?: Book; onClose: () => void; onSaved: (message: string) => void };

// Add a new book, or edit an existing one (the same fields and rules as the web "Manage books" form).
export function BookFormSheet({ book, onClose, onSaved }: Props) {
  const editing = Boolean(book);
  const client = useQueryClient();
  const authors = useAuthors();
  const categories = useCategories();

  const [form, setForm] = useState({
    title: book?.title ?? '',
    isbn: book?.isbn ?? '',
    authorId: book?.authorId,
    categoryId: book?.categoryId,
    totalCopies: String(book?.totalCopies ?? 1),
    publishedYear: String(book?.publishedYear ?? new Date().getFullYear()),
    coverUrl: book?.coverUrl ?? '',
    previewIntroduction: book?.previewIntroduction ?? '',
    previewTheme: book?.previewTheme ?? '',
    previewAbstract: book?.previewAbstract ?? '',
    previewMotto: book?.previewMotto ?? '',
    previewWhyRead: book?.previewWhyRead ?? '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const set = <K extends keyof typeof form>(key: K) => (value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

  const copies = Number.parseInt(form.totalCopies, 10);
  const year = Number.parseInt(form.publishedYear, 10);
  const problems = {
    title: form.title.trim() ? '' : 'Enter the title.',
    isbn: editing || form.isbn.trim() ? '' : 'Enter the ISBN.',
    authorId: form.authorId ? '' : 'Choose an author.',
    categoryId: form.categoryId ? '' : 'Choose a category.',
    totalCopies: Number.isFinite(copies) && copies >= 1 && copies <= 10000 ? '' : 'Copies must be from 1 to 10000.',
    publishedYear: Number.isFinite(year) && year >= 1 && year <= 9999 ? '' : 'Enter a valid year.',
  };
  const shown = (key: keyof typeof problems) => (submitted ? problems[key] : '');

  const save = useMutation({
    mutationFn: async () => {
      const input: BookInput = {
        title: form.title.trim(),
        isbn: form.isbn.trim(),
        authorId: form.authorId as number,
        categoryId: form.categoryId as number,
        totalCopies: copies,
        publishedYear: year,
        previewIntroduction: form.previewIntroduction.trim() || undefined,
        previewTheme: form.previewTheme.trim() || undefined,
        previewAbstract: form.previewAbstract.trim() || undefined,
        previewMotto: form.previewMotto.trim() || undefined,
        previewWhyRead: form.previewWhyRead.trim() || undefined,
        coverUrl: form.coverUrl.trim() || undefined,
      };
      if (book) await updateBook(book.bookId, input);
      else await createBook(input);
    },
    onSuccess: async () => {
      await Promise.all([client.invalidateQueries({ queryKey: ['books'] }), client.invalidateQueries({ queryKey: ['book'] })]);
      onSaved(editing ? 'The book was updated.' : 'The book was added.');
    },
    onError: (e) => setError(getApiErrorMessage(e, 'The book could not be saved.')),
  });

  function submit() {
    setSubmitted(true);
    if (Object.values(problems).some(Boolean)) return;
    setError('');
    save.mutate();
  }

  const multiline = (label: string, key: 'previewIntroduction' | 'previewTheme' | 'previewAbstract' | 'previewMotto' | 'previewWhyRead', lines: number) => (
    <TextField
      label={label}
      value={form[key]}
      onChangeText={set(key)}
      multiline
      autoCapitalize="sentences"
      style={{ minHeight: lines * 24, textAlignVertical: 'top' }}
    />
  );

  return (
    <FormSheet
      title={editing ? 'Edit book' : 'Add a book'}
      subtitle={book?.title}
      onClose={onClose}
      footer={
        <>
          {error ? (
            <ThemedText type="caption" themeColor="danger" accessibilityRole="alert">
              {error}
            </ThemedText>
          ) : null}
          <Button title={editing ? 'Save changes' : 'Add book'} onPress={submit} loading={save.isPending} />
          <Button title="Cancel" variant="ghost" onPress={onClose} />
        </>
      }>
      <TextField label="Title" value={form.title} onChangeText={set('title')} autoCapitalize="words" error={shown('title')} />
      <TextField
        label={editing ? 'ISBN (cannot be changed)' : 'ISBN'}
        value={form.isbn}
        onChangeText={set('isbn')}
        editable={!editing}
        error={shown('isbn')}
        style={editing ? { opacity: 0.6 } : undefined}
      />
      <PickerField
        label="Author"
        value={form.authorId}
        placeholder={authors.isPending ? 'Loading…' : 'Choose an author'}
        options={(authors.data ?? []).map((a) => ({ value: a.authorId, label: a.authorName }))}
        onChange={set('authorId')}
        error={shown('authorId')}
      />
      <PickerField
        label="Category"
        value={form.categoryId}
        placeholder={categories.isPending ? 'Loading…' : 'Choose a category'}
        options={(categories.data ?? []).map((c) => ({ value: c.categoryId, label: c.categoryName }))}
        onChange={set('categoryId')}
        error={shown('categoryId')}
      />
      <TextField label="Total copies" value={form.totalCopies} onChangeText={(t) => set('totalCopies')(t.replace(/\D/g, ''))} keyboardType="number-pad" error={shown('totalCopies')} />
      <TextField label="Published year" value={form.publishedYear} onChangeText={(t) => set('publishedYear')(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" error={shown('publishedYear')} />
      <TextField label="Cover image URL (optional)" value={form.coverUrl} onChangeText={set('coverUrl')} keyboardType="url" placeholder="https://…" />
      {multiline('Introduction', 'previewIntroduction', 4)}
      {multiline('Theme', 'previewTheme', 3)}
      {multiline('Abstract', 'previewAbstract', 4)}
      {multiline('Motto', 'previewMotto', 2)}
      {multiline('Why read this book', 'previewWhyRead', 3)}
    </FormSheet>
  );
}
