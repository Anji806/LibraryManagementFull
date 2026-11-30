import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useUsers } from '@/hooks/use-staff';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/authStore';
import { Button } from '../button';
import { TextField } from '../text-field';
import { ThemedText } from '../themed-text';
import { Radius, Shadow } from '@/constants/theme';
import { PickerField } from './picker-field';

type Props = { memberId: number | null; onSelect: (memberId: number | null) => void };

// Staff act on a member's behalf, so they choose one first. Like the web app: an Admin picks from the list of
// members; a Librarian, who cannot list accounts, enters the member's ID number.
export function MemberPicker({ memberId, onSelect }: Props) {
  const theme = useTheme();
  const role = useAuthStore((state) => state.user?.role);

  const admin = role === 'Admin';
  const users = useUsers(admin);
  const [idText, setIdText] = useState('');

  const members = (users.data ?? []).filter((user) => user.role === 'Member');

  if (admin) {
    return (
      <View style={styles.wrap}>
        <PickerField
          label="Select member"
          value={memberId ?? undefined}
          placeholder={users.isPending ? 'Loading members…' : 'Choose a member'}
          disabled={users.isPending}
          options={members.map((member) => ({
            value: member.userId,
            label: member.fullName,
            detail: `${member.email}${member.isActive ? '' : ' · inactive'}`,
          }))}
          onChange={onSelect}
        />
        {users.isError ? (
          <ThemedText type="caption" themeColor="danger">
            The members could not be loaded.
          </ThemedText>
        ) : null}
      </View>
    );
  }

  if (memberId !== null) {
    return (
      <View style={[styles.chosen, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
        <Ionicons name="person-circle-outline" size={26} color={theme.primary} />
        <View style={styles.chosenText}>
          <ThemedText type="caption" themeColor="textSecondary">
            Member ID
          </ThemedText>
          <ThemedText type="bodyStrong">#{memberId}</ThemedText>
        </View>
        <Button
          title="Change"
          variant="secondary"
          compact
          onPress={() => {
            setIdText('');
            onSelect(null);
          }}
        />
      </View>
    );
  }

  const id = Number(idText);
  const valid = Number.isInteger(id) && id > 0;

  return (
    <View style={styles.wrap}>
      <TextField
        label="Member ID"
        icon="person-outline"
        value={idText}
        onChangeText={(text) => setIdText(text.replace(/\D/g, '').slice(0, 9))}
        keyboardType="number-pad"
        placeholder="Enter the member's ID number"
        returnKeyType="go"
        onSubmitEditing={() => valid && onSelect(id)}
      />
      <Button title="Find member" disabled={!valid} onPress={() => onSelect(id)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: Radius.lg },
  chosenText: { flex: 1 },
});
