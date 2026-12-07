import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { useQuickActionBack } from '@/store/navStore';
import { SegmentedControl } from '@/components/segmented-control';
import { IssuePanel, MemberHistoryPanel, ReturnsPanel } from '@/components/staff/lending-panels';
import { MemberPicker } from '@/components/staff/member-picker';
import { ThemedText } from '@/components/themed-text';
import { useMembers } from '@/hooks/use-staff';
import { useTheme } from '@/hooks/use-theme';

type Section = 'issue' | 'returns' | 'members';

const DESCRIPTIONS: Record<Section, string> = {
  issue: 'Choose a member, then pick an available book to issue.',
  returns: 'Choose a member to process their book returns.',
  members: 'Choose a member to see their borrowing history.',
};

// Staff (Admin and Librarian): lend books to members, process returns and look members up (the web "Borrowing",
// "Returns" and "Member lookup" pages).
export default function LendingScreen() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  return <LendingContent key={section ?? 'issue'} initial={section === 'returns' || section === 'members' ? section : 'issue'} />;
}

function LendingContent({ initial }: { initial: Section }) {
  const theme = useTheme();
  const [section, setSection] = useState<Section>(initial);
  const [memberId, setMemberId] = useState<number | null>(null);
  const members = useMembers();
  const onBack = useQuickActionBack();
  const memberName = members.data?.find((member) => member.userId === memberId)?.fullName ?? `member #${memberId}`;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <AppHeader title="Lending" subtitle={DESCRIPTIONS[section]} onBack={onBack} />

        <SegmentedControl
          value={section}
          onChange={setSection}
          options={[
            { value: 'issue', label: 'Issue' },
            { value: 'returns', label: 'Returns' },
            { value: 'members', label: 'Members' },
          ]}
        />

        <MemberPicker memberId={memberId} onSelect={setMemberId} />

        {memberId === null ? (
          <ThemedText themeColor="textSecondary" style={styles.hint}>
            {section === 'members' ? 'Choose a member above to view their borrowing history.' : 'Choose a member above to continue.'}
          </ThemedText>
        ) : (
          <View key={`${section}-${memberId}`}>
            {section === 'issue' ? (
              <IssuePanel memberId={memberId} memberName={memberName} />
            ) : section === 'returns' ? (
              <ReturnsPanel memberId={memberId} memberName={memberName} />
            ) : (
              <MemberHistoryPanel memberId={memberId} memberName={memberName} />
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: 20, paddingTop: 8, paddingBottom: 48, gap: 16 },
  hint: { textAlign: 'center', paddingVertical: 20 },
});
