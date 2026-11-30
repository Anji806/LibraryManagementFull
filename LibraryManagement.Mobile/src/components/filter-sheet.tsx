import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { useAuthors } from '@/hooks/use-books';
import { useTheme } from '@/hooks/use-theme';
import type { BookSort } from '@/types/api';
import { Button } from './button';
import { CategoryChip } from './category-chip';
import { ThemedText } from './themed-text';

export type CatalogFilters = {
  authorId?: number;
  categoryId?: number;
  availableOnly: boolean;
  sort?: BookSort;
};

type Props = {
  visible: boolean;
  value: CatalogFilters;
  onChange: (next: CatalogFilters) => void;
  onClose: () => void;
};

const SORTS: { value: BookSort | undefined; label: string }[] = [
  { value: undefined, label: 'Default' },
  { value: 'newest', label: 'Newest' },
  { value: 'title', label: 'Title A–Z' },
];

// Bottom sheet: sort order, availability and author. (Categories are the chips on the Explore screen.)
export function FilterSheet({ visible, value, onChange, onClose }: Props) {
  const theme = useTheme();
  const authors = useAuthors();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close filters" />
      <View style={[styles.sheet, { backgroundColor: theme.background }]}>
        <View style={[styles.grabber, { backgroundColor: theme.border }]} />
        <View style={styles.header}>
          <ThemedText type="title" style={styles.heading}>
            Sort &amp; filter
          </ThemedText>
          <Button
            title="Reset"
            variant="ghost"
            compact
            onPress={() => onChange({ categoryId: value.categoryId, availableOnly: false })}
          />
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          <ThemedText type="overline" themeColor="textSecondary">
            Sort by
          </ThemedText>
          <View style={styles.chips}>
            {SORTS.map((option) => (
              <CategoryChip
                key={option.label}
                label={option.label}
                selected={value.sort === option.value}
                onPress={() => onChange({ ...value, sort: option.value })}
              />
            ))}
          </View>

          <View style={[styles.switchRow, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText type="bodyStrong">Available books only</ThemedText>
            <Switch
              value={value.availableOnly}
              onValueChange={(availableOnly) => onChange({ ...value, availableOnly })}
              trackColor={{ true: theme.primary }}
            />
          </View>

          <ThemedText type="overline" themeColor="textSecondary">
            Author
          </ThemedText>
          <View style={styles.chips}>
            <CategoryChip label="All authors" selected={value.authorId === undefined} onPress={() => onChange({ ...value, authorId: undefined })} />
            {authors.data?.map((author) => (
              <CategoryChip
                key={author.authorId}
                label={author.authorName}
                selected={value.authorId === author.authorId}
                onPress={() => onChange({ ...value, authorId: author.authorId })}
              />
            ))}
          </View>
          {authors.isError ? (
            <ThemedText type="caption" themeColor="danger">
              Authors could not be loaded.
            </ThemedText>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          <Button title="Show results" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,27,21,0.45)' },
  sheet: { maxHeight: '82%', borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 6 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  heading: { fontSize: 22, lineHeight: 30 },
  body: { padding: 20, gap: 14 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: Radius.md,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  footer: { padding: 20, paddingTop: 8 },
});
