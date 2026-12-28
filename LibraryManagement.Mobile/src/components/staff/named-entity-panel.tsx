import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { SearchBar } from '@/components/search-bar';
import { SkeletonStaffRows } from '@/components/skeleton/staff-skeleton';
import { EmptyView, ErrorView } from '@/components/state-views';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useAuthors, useCategories } from '@/hooks/use-books';
import {
  createAuthor,
  createCategory,
  deleteAuthor,
  deleteCategory,
  updateAuthor,
  updateCategory,
} from '@/services/catalogAdminService';
import { useAuthStore } from '@/store/authStore';
import { getApiErrorMessage } from '@/utils/errors';
import { FormSheet } from './form-sheet';
import { StaffRow } from './staff-row';

type Kind = 'authors' | 'categories';
type Item = { id: number; name: string };

const CONFIG = {
  authors: { singular: 'author', title: 'Authors', create: createAuthor, update: updateAuthor, remove: deleteAuthor, queryKey: 'authors' },
  categories: { singular: 'category', title: 'Categories', create: createCategory, update: updateCategory, remove: deleteCategory, queryKey: 'categories' },
} as const;

// Authors or categories. Everyone with staff access can browse them; only an Admin can add, rename or delete.
export function NamedEntityPanel({ kind }: { kind: Kind }) {
  const config = CONFIG[kind];
  const client = useQueryClient();
  const canManage = useAuthStore((state) => state.user?.role) === 'Admin';
  const authors = useAuthors();
  const categories = useCategories();
  const query = kind === 'authors' ? authors : categories;

  const items: Item[] =
    kind === 'authors'
      ? (authors.data ?? []).map((a) => ({ id: a.authorId, name: a.authorName }))
      : (categories.data ?? []).map((c) => ({ id: c.categoryId, name: c.categoryName }));

  const [filter, setFilter] = useState('');
  const [editor, setEditor] = useState<{ item?: Item } | null>(null);

  const shown = filter.trim() ? items.filter((item) => item.name.toLowerCase().includes(filter.trim().toLowerCase())) : items;

  async function refresh() {
    // Book cards show these names too.
    await Promise.all([client.invalidateQueries({ queryKey: [config.queryKey] }), client.invalidateQueries({ queryKey: ['books'] })]);
  }

  function confirmDelete(item: Item) {
    Alert.alert(`Delete this ${config.singular}?`, `"${item.name}" will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          config
            .remove(item.id)
            .then(refresh)
            .catch((error: unknown) =>
              Alert.alert(`The ${config.singular} could not be deleted`, getApiErrorMessage(error, 'It may still be used by books.')),
            );
        },
      },
    ]);
  }

  return (
    <View style={styles.fill}>
      <View style={styles.tools}>
        <SearchBar value={filter} onChangeText={setFilter} placeholder={`Search ${kind}`} />
        {canManage ? <Button title={`Add ${config.singular}`} icon="add" onPress={() => setEditor({})} /> : null}
        <ThemedText type="caption" themeColor="textSecondary">
          {canManage ? `Add, rename and remove ${kind} in the catalog.` : `Browse the ${kind} in the catalog.`}
        </ThemedText>
      </View>

      {query.isPending ? (
        <View style={styles.pad}>
          <SkeletonStaffRows count={6} actions={canManage ? 2 : 0} label={`Loading ${kind}`} />
        </View>
      ) : query.isError ? (
        <ErrorView message={getApiErrorMessage(query.error, `Could not load ${kind}.`)} onRetry={() => void query.refetch()} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.gap} />}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onRefresh={() => void query.refetch()}
          refreshing={query.isRefetching}
          renderItem={({ item }) => (
            <StaffRow
              title={item.name}
              actions={
                canManage
                  ? [
                      { icon: 'create-outline', label: `Rename ${config.singular}`, onPress: () => setEditor({ item }) },
                      { icon: 'trash-outline', label: `Delete ${config.singular}`, tone: 'danger', onPress: () => confirmDelete(item) },
                    ]
                  : []
              }
            />
          )}
          ListEmptyComponent={
            <EmptyView icon="pricetag-outline" title={filter ? `No matching ${kind}` : `No ${kind} yet`} message={filter ? 'Try a different search.' : undefined} />
          }
        />
      )}

      {editor ? (
        <NameSheet
          key={editor.item?.id ?? 'new'}
          singular={config.singular}
          item={editor.item}
          onClose={() => setEditor(null)}
          onSave={async (name) => {
            if (editor.item) await config.update(editor.item.id, name);
            else await config.create(name);
            await refresh();
            setEditor(null);
          }}
        />
      ) : null}
    </View>
  );
}

function NameSheet({ singular, item, onClose, onSave }: { singular: string; item?: Item; onClose: () => void; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState(item?.name ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!name.trim()) return setError('Name is required.');
    setBusy(true);
    setError('');
    try {
      await onSave(name.trim());
    } catch (e) {
      setError(getApiErrorMessage(e, `The ${singular} could not be saved.`));
      setBusy(false);
    }
  }

  return (
    <FormSheet
      title={item ? `Rename ${singular}` : `Add ${singular}`}
      onClose={onClose}
      footer={
        <>
          <Button title={item ? 'Save' : `Add ${singular}`} onPress={() => void save()} loading={busy} />
          <Button title="Cancel" variant="ghost" onPress={onClose} />
        </>
      }>
      <TextField label="Name" value={name} onChangeText={setName} autoCapitalize="words" autoFocus placeholder={`Enter ${singular} name`} error={error} onSubmitEditing={() => void save()} />
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tools: { paddingHorizontal: 20, paddingBottom: 12, gap: 10 },
  pad: { paddingHorizontal: 20 },
  list: { paddingHorizontal: 20, paddingBottom: 40, flexGrow: 1 },
  gap: { height: 10 },
});
