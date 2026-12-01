import { StyleSheet, View } from 'react-native';

import { useMembers } from '@/hooks/use-staff';
import { Button } from '../button';
import { ThemedText } from '../themed-text';
import { PickerField } from './picker-field';

type Props = { memberId: number | null; onSelect: (memberId: number | null) => void };

// Staff act on a member's behalf, so they choose one first: a dropdown of the active members (searchable by name or
// email), the same for Admin and Librarian. Nobody has to remember a member ID.
export function MemberPicker({ memberId, onSelect }: Props) {
  const members = useMembers();

  return (
    <View style={styles.wrap}>
      <PickerField
        label="Member"
        value={memberId ?? undefined}
        placeholder={members.isPending ? 'Loading members…' : 'Choose a member'}
        disabled={members.isPending}
        options={(members.data ?? []).map((member) => ({
          value: member.userId,
          label: member.fullName,
          detail: member.email,
        }))}
        onChange={onSelect}
      />
      {members.isSuccess && members.data.length === 0 ? (
        <ThemedText type="caption" themeColor="textSecondary">
          There are no active members yet.
        </ThemedText>
      ) : null}
      {members.isError ? (
        <View style={styles.error}>
          <ThemedText type="caption" themeColor="danger">
            The members could not be loaded.
          </ThemedText>
          <Button title="Try again" variant="secondary" compact onPress={() => void members.refetch()} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  error: { gap: 8, alignItems: 'flex-start' },
});
