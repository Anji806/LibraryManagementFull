import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AuthLayout } from '@/components/auth-layout';
import { Button } from '@/components/button';
import { DeviceLimitModal } from '@/components/device-limit-modal';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { login } from '@/services/authService';
import { useAuthStore } from '@/store/authStore';
import type { DeviceLimit } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const theme = useTheme();
  const setSession = useAuthStore((state) => state.setSession);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deviceLimit, setDeviceLimit] = useState<DeviceLimit | null>(null);

  const emailError = !email.trim() ? 'Enter your email.' : !EMAIL_PATTERN.test(email.trim()) ? 'Enter a valid email address.' : '';
  const passwordError = password ? '' : 'Enter your password.';

  async function submit() {
    if (busy) return;
    setSubmitted(true);
    if (emailError || passwordError) return;

    setBusy(true);
    setError('');
    try {
      const result = await login(email.trim(), password);
      if (result.kind === 'deviceLimit') setDeviceLimit(result.limit);
      else await setSession(result.auth);
    } catch (e) {
      setError(getApiErrorMessage(e, 'Sign-in failed. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout headline="Your next favorite book awaits" subtitle="Sign in to browse, borrow and keep track of your reading.">
      <TextField
        label="Email"
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        placeholder="you@example.com"
        error={submitted ? emailError : ''}
      />
      <TextField
        label="Password"
        icon="lock-closed-outline"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
        placeholder="Your password"
        error={submitted ? passwordError : ''}
      />

      <View style={styles.forgot}>
        <Link href="/forgot-password" style={{ color: theme.primary, fontFamily: Fonts.semibold }}>
          Forgot password?
        </Link>
      </View>

      {error ? (
        <ThemedText type="caption" themeColor="danger" accessibilityRole="alert">
          {error}
        </ThemedText>
      ) : null}

      <Button title="Sign in" onPress={submit} loading={busy} />

      <View style={styles.footer}>
        <ThemedText themeColor="textSecondary">New here?</ThemedText>
        <Link href="/register" style={{ color: theme.primary, fontFamily: Fonts.bold }}>
          Create an account
        </Link>
      </View>

      <DeviceLimitModal limit={deviceLimit} onClose={() => setDeviceLimit(null)} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  forgot: { alignItems: 'flex-end', marginTop: -4 },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 4 },
});
