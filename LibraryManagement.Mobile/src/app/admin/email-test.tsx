import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ScreenHeader } from '@/components/staff/screen-header';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { sendTestEmail } from '@/services/monitoringService';
import { getApiErrorMessage } from '@/utils/errors';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Admin: sends a test message through the server's email settings, to check they work.
export default function EmailTestScreen() {
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  async function send() {
    if (!EMAIL_PATTERN.test(email.trim())) return setResult({ ok: false, message: 'Enter a valid email address.' });
    setBusy(true);
    setResult(null);
    try {
      setResult({ ok: true, message: await sendTestEmail(email.trim()) });
    } catch (error) {
      setResult({ ok: false, message: getApiErrorMessage(error, 'The test email could not be sent.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top']}>
      <ScreenHeader title="Email test" subtitle="Check the server's email settings" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <ThemedText themeColor="textSecondary">
          Sends a short test message from the library server to the address below. Use it to confirm that due-date reminders and other emails can be delivered.
        </ThemedText>
        <TextField
          label="Send the test to"
          icon="mail-outline"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoComplete="email"
          placeholder="you@example.com"
          returnKeyType="send"
          onSubmitEditing={() => void send()}
        />
        <Button title="Send test email" icon="send-outline" onPress={() => void send()} loading={busy} />
        {result ? (
          <View
            accessibilityRole="alert"
            style={[styles.result, { backgroundColor: result.ok ? theme.primarySoft : theme.backgroundElement, borderColor: result.ok ? theme.success : theme.danger }]}>
            <Ionicons name={result.ok ? 'checkmark-circle' : 'alert-circle'} size={20} color={result.ok ? theme.success : theme.danger} />
            <ThemedText style={styles.flex}>{result.message}</ThemedText>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  body: { padding: 20, gap: 16 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: Radius.md, borderWidth: 1 },
});
