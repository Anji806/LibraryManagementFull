import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { useQuickActionBack } from '@/store/navStore';
import { SegmentedControl } from '@/components/segmented-control';
import { ManageBooksPanel } from '@/components/staff/manage-books-panel';
import { NamedEntityPanel } from '@/components/staff/named-entity-panel';
import { useTheme } from '@/hooks/use-theme';

type Section = 'books' | 'authors' | 'categories';

// Staff (Admin and Librarian). A link such as "Authors & categories" arrives with ?section=authors.
export default function ManageScreen() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  return <ManageContent key={section ?? 'books'} initial={section === 'authors' || section === 'categories' ? section : 'books'} />;
}

function ManageContent({ initial }: { initial: Section }) {
  const theme = useTheme();
  const [section, setSection] = useState<Section>(initial);
  const onBack = useQuickActionBack();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={styles.header}>
        <AppHeader title="Manage" subtitle="Books, authors and categories" onBack={onBack} />
        <SegmentedControl
          value={section}
          onChange={setSection}
          options={[
            { value: 'books', label: 'Books' },
            { value: 'authors', label: 'Authors' },
            { value: 'categories', label: 'Categories' },
          ]}
        />
      </View>

      {section === 'books' ? <ManageBooksPanel /> : <NamedEntityPanel key={section} kind={section} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, gap: 14 },
});
