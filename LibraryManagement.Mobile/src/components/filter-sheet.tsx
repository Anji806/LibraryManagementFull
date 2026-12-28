import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { useAuthors, useCategories } from '@/hooks/use-books';
import { useTheme } from '@/hooks/use-theme';
import type { BookSort } from '@/types/api';
import { haptics } from '@/utils/haptics';
import { Button } from './button';
import { CategoryChip } from './category-chip';
import { ThemedText } from './themed-text';

export type CatalogFilters = {
  /** Any of these authors; empty means all. */
  authorIds: number[];
  /** Any of these categories; empty means all. */
  categoryIds: number[];
  availableOnly: boolean;
  sort?: BookSort;
};

export const NO_FILTERS: CatalogFilters = { authorIds: [], categoryIds: [], availableOnly: false };

// Adds the id if it is not selected yet, removes it if it is.
export function toggleId(ids: number[], id: number): number[] {
  return ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id];
}

type Props = {
  visible: boolean;
  value: CatalogFilters;
  onChange: (next: CatalogFilters) => void;
  onClose: () => void;
  /** Shown on the button, so the choice can be judged before closing. */
  resultCount?: number;
};

const SORTS: { value: BookSort | undefined; label: string }[] = [
  { value: undefined, label: 'Default' },
  { value: 'newest', label: 'Newest' },
  { value: 'title', label: 'Title A–Z' },
];

// Bottom sheet: sort order, availability, and any number of categories and authors. A book has to be in one of the
// chosen categories AND by one of the chosen authors (when both are chosen).
export function FilterSheet({ visible, value, onChange, onClose, resultCount }: Props) {
  const theme = useTheme();
  const authors = useAuthors();
  const categories = useCategories();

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
            onPress={() => onChange(NO_FILTERS)}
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
              onValueChange={(availableOnly) => {
                haptics.select();
                onChange({ ...value, availableOnly });
              }}
              trackColor={{ true: theme.primary }}
            />
          </View>

          <View style={styles.groupHeader}>
            <ThemedText type="overline" themeColor="textSecondary">
              {value.categoryIds.length ? `Categories · ${value.categoryIds.length} selected` : 'Categories · choose any'}
            </ThemedText>
            {value.categoryIds.length ? (
              <Pressable onPress={() => onChange({ ...value, categoryIds: [] })} accessibilityRole="button" hitSlop={8}>
                <ThemedText type="captionStrong" themeColor="primary">
                  Clear
                </ThemedText>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.chips}>
            {categories.data?.map((category) => (
              <CategoryChip
                key={category.categoryId}
                label={category.categoryName}
                selected={value.categoryIds.includes(category.categoryId)}
                onPress={() => onChange({ ...value, categoryIds: toggleId(value.categoryIds, category.categoryId) })}
              />
            ))}
          </View>
          {categories.isError ? (
            <ThemedText type="caption" themeColor="danger">
              Categories could not be loaded.
            </ThemedText>
          ) : null}

          <View style={styles.groupHeader}>
            <ThemedText type="overline" themeColor="textSecondary">
              {value.authorIds.length ? `Authors · ${value.authorIds.length} selected` : 'Authors · choose any'}
            </ThemedText>
            {value.authorIds.length ? (
              <Pressable onPress={() => onChange({ ...value, authorIds: [] })} accessibilityRole="button" hitSlop={8}>
                <ThemedText type="captionStrong" themeColor="primary">
                  Clear
                </ThemedText>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.chips}>
            {authors.data?.map((author) => (
              <CategoryChip
                key={author.authorId}
                label={author.authorName}
                selected={value.authorIds.includes(author.authorId)}
                onPress={() => onChange({ ...value, authorIds: toggleId(value.authorIds, author.authorId) })}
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
          <Button
            title={resultCount === undefined ? 'Show results' : `Show ${resultCount} book${resultCount === 1 ? '' : 's'}`}
            onPress={onClose}
          />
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
  groupHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  footer: { padding: 20, paddingTop: 8 },
});
