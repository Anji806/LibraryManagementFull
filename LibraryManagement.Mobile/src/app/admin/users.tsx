import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, FlatList, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { CategoryChip } from '@/components/category-chip';
import { SearchBar } from '@/components/search-bar';
import { SkeletonStaffRows } from '@/components/skeleton/staff-skeleton';
import { EmptyView, ErrorView } from '@/components/state-views';
import { FormSheet } from '@/components/staff/form-sheet';
import { PickerField } from '@/components/staff/picker-field';
import { ScreenHeader } from '@/components/staff/screen-header';
import { StaffRow } from '@/components/staff/staff-row';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useUsers } from '@/hooks/use-staff';
import { useTheme } from '@/hooks/use-theme';
import { createUser, deleteUser, updateUser } from '@/services/userAdminService';
import type { Role } from '@/types/api';
import type { UserAccount } from '@/types/staff';
import { getApiErrorMessage } from '@/utils/errors';

const ROLES: Role[] = ['Admin', 'Librarian', 'Member'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Admin: create, edit (name, role, active, address) and delete accounts.
export default function UsersScreen() {
  const theme = useTheme();
  const client = useQueryClient();
  const users = useUsers();
  const [filter, setFilter] = useState('');
  const [role, setRole] = useState<Role | 'All'>('All');
  const [editor, setEditor] = useState<{ user?: UserAccount } | null>(null);

  const needle = filter.trim().toLowerCase();
  const shown = (users.data ?? []).filter(
    (user) => (role === 'All' || user.role === role) && (!needle || `${user.fullName} ${user.email}`.toLowerCase().includes(needle)),
  );

  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: ['users'] })]);

  function confirmDelete(user: UserAccount) {
    Alert.alert('Delete this user?', `${user.fullName} (${user.email}) will be permanently removed. Users with borrowing records cannot be deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteUser(user.userId)
            .then(refresh)
            .catch((error: unknown) => Alert.alert('The user could not be deleted', getApiErrorMessage(error)));
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <ScreenHeader title="Users" subtitle="Create and manage accounts and roles" />

      <View style={styles.tools}>
        <SearchBar value={filter} onChangeText={setFilter} placeholder="Search by name or email" />
        <View style={styles.chips}>
          {(['All', ...ROLES] as const).map((value) => (
            <CategoryChip key={value} label={value} selected={role === value} onPress={() => setRole(value)} />
          ))}
        </View>
        <Button title="Add a user" icon="person-add-outline" onPress={() => setEditor({})} />
      </View>

      {users.isPending ? (
        <View style={styles.pad}>
          <SkeletonStaffRows count={6} actions={2} label="Loading users" />
        </View>
      ) : users.isError ? (
        <ErrorView message={getApiErrorMessage(users.error, 'Could not load users.')} onRetry={() => void users.refetch()} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(user) => String(user.userId)}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.gap} />}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onRefresh={() => void users.refetch()}
          refreshing={users.isRefetching}
          renderItem={({ item }) => (
            <StaffRow
              title={item.fullName}
              subtitle={item.email}
              badge={<Badge label={item.isActive ? item.role : `${item.role} · inactive`} tone={item.isActive ? 'primary' : 'textSecondary'} />}
              actions={[
                { icon: 'create-outline', label: 'Edit user', onPress: () => setEditor({ user: item }) },
                { icon: 'trash-outline', label: 'Delete user', tone: 'danger', onPress: () => confirmDelete(item) },
              ]}
            />
          )}
          ListEmptyComponent={<EmptyView icon="people-outline" title="No matching users" message="Try a different search or role." />}
        />
      )}

      {editor ? (
        <UserFormSheet
          key={editor.user?.userId ?? 'new'}
          user={editor.user}
          onClose={() => setEditor(null)}
          onSaved={async (message) => {
            await refresh();
            setEditor(null);
            Alert.alert(message);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

function UserFormSheet({ user, onClose, onSaved }: { user?: UserAccount; onClose: () => void; onSaved: (message: string) => Promise<void> }) {
  const theme = useTheme();
  const editing = Boolean(user);
  const [form, setForm] = useState({
    fullName: user?.fullName ?? '',
    email: user?.email ?? '',
    password: '',
    role: (user?.role ?? 'Member') as Role,
    isActive: user?.isActive ?? true,
    address: user?.address ?? '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const problems = {
    fullName: form.fullName.trim() ? '' : 'Enter the full name.',
    email: editing || EMAIL_PATTERN.test(form.email.trim()) ? '' : 'Enter a valid email address.',
    password: editing || form.password.length >= 6 ? '' : 'The password must be at least 6 characters.',
  };
  const shown = (key: keyof typeof problems) => (submitted ? problems[key] : '');

  async function save() {
    setSubmitted(true);
    if (Object.values(problems).some(Boolean)) return;
    setBusy(true);
    setError('');
    try {
      if (user) {
        await updateUser(user.userId, { fullName: form.fullName.trim(), role: form.role, isActive: form.isActive, address: form.address.trim() });
        await onSaved('The user was updated.');
      } else {
        await createUser({ ...form, fullName: form.fullName.trim(), email: form.email.trim(), address: form.address.trim() });
        await onSaved('The user was created.');
      }
    } catch (e) {
      setError(getApiErrorMessage(e, 'The user could not be saved.'));
      setBusy(false);
    }
  }

  return (
    <FormSheet
      title={editing ? 'Edit user' : 'Add a user'}
      subtitle={user?.email}
      onClose={onClose}
      footer={
        <>
          {error ? (
            <ThemedText type="caption" themeColor="danger" accessibilityRole="alert">
              {error}
            </ThemedText>
          ) : null}
          <Button title={editing ? 'Save changes' : 'Create user'} onPress={() => void save()} loading={busy} />
          <Button title="Cancel" variant="ghost" onPress={onClose} />
        </>
      }>
      <TextField label="Full name" value={form.fullName} onChangeText={(fullName) => setForm({ ...form, fullName })} autoCapitalize="words" error={shown('fullName')} />
      <TextField
        label={editing ? 'Email (cannot be changed)' : 'Email'}
        value={form.email}
        onChangeText={(email) => setForm({ ...form, email })}
        keyboardType="email-address"
        editable={!editing}
        style={editing ? { opacity: 0.6 } : undefined}
        error={shown('email')}
      />
      {!editing ? (
        <TextField label="Password" value={form.password} onChangeText={(password) => setForm({ ...form, password })} secureTextEntry placeholder="At least 6 characters" error={shown('password')} />
      ) : null}
      <PickerField label="Role" value={form.role} options={ROLES.map((value) => ({ value, label: value }))} onChange={(value) => setForm({ ...form, role: value })} />
      <View style={styles.switchRow}>
        <View style={styles.switchText}>
          <ThemedText type="bodyStrong">Active account</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            Inactive accounts cannot sign in.
          </ThemedText>
        </View>
        <Switch value={form.isActive} onValueChange={(isActive) => setForm({ ...form, isActive })} trackColor={{ true: theme.primary }} />
      </View>
      <TextField label="Address (optional)" value={form.address} onChangeText={(address) => setForm({ ...form, address })} multiline autoCapitalize="sentences" style={styles.address} />
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  tools: { paddingHorizontal: 20, paddingBottom: 12, gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pad: { paddingHorizontal: 20 },
  list: { paddingHorizontal: 20, paddingBottom: 40, flexGrow: 1 },
  gap: { height: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchText: { flex: 1 },
  address: { minHeight: 72, textAlignVertical: 'top' },
});
