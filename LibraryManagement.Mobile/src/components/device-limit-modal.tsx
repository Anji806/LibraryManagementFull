import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';

import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { completeLogin } from '@/services/authService';
import { useAuthStore } from '@/store/authStore';
import type { DeviceLimit } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';
import { formatDate } from '@/utils/format';
import { Button } from './button';
import { ThemedText } from './themed-text';

type Props = { limit: DeviceLimit | null; onClose: () => void };

// The account is already signed in on two devices: pick one to sign out, then this phone signs in.
export function DeviceLimitModal({ limit, onClose }: Props) {
  const theme = useTheme();
  const setSession = useAuthStore((state) => state.setSession);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');

  async function choose(sessionId: number) {
    if (!limit || busyId !== null) return;
    setBusyId(sessionId);
    setError('');
    try {
      await setSession(await completeLogin(limit.challengeToken, sessionId));
    } catch (e) {
      setError(getApiErrorMessage(e, 'Could not sign out that device. Try signing in again.'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Modal visible={limit !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.background }]}>
          <ThemedText type="title" style={styles.title}>
            Device limit reached
          </ThemedText>
          <ThemedText themeColor="textSecondary">{limit?.message ?? 'Select a device to sign out.'}</ThemedText>

          <ScrollView style={styles.list} contentContainerStyle={styles.listBody}>
            {limit?.sessions.map((session) => (
              <View key={session.id} style={[styles.session, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="phone-portrait-outline" size={22} color={theme.primary} />
                <View style={styles.sessionInfo}>
                  <ThemedText type="bodyStrong">{session.deviceName}</ThemedText>
                  <ThemedText type="caption" themeColor="textSecondary">
                    Last active {formatDate(session.lastActivityAt)}
                  </ThemedText>
                </View>
                <Button
                  title="Sign out"
                  variant="secondary"
                  compact
                  loading={busyId === session.id}
                  disabled={busyId !== null}
                  onPress={() => choose(session.id)}
                />
              </View>
            ))}
          </ScrollView>

          {error ? (
            <ThemedText type="caption" themeColor="danger" accessibilityRole="alert">
              {error}
            </ThemedText>
          ) : null}
          <Button title="Cancel" variant="ghost" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,27,21,0.55)', justifyContent: 'center', padding: 20 },
  card: { borderRadius: Radius.xl, padding: 22, gap: 12, maxHeight: '80%' },
  title: { fontSize: 22, lineHeight: 30 },
  list: { flexGrow: 0 },
  listBody: { gap: 10, paddingVertical: 4 },
  session: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: Radius.md },
  sessionInfo: { flex: 1 },
});
