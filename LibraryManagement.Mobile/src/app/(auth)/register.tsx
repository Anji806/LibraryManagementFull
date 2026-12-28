import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AuthLayout } from '@/components/auth-layout';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { register } from '@/services/authService';
import { useAuthStore } from '@/store/authStore';
import { getApiErrorMessage } from '@/utils/errors';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterScreen() {
  const theme = useTheme();
  const setSession = useAuthStore((state) => state.setSession);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const errors = {
    fullName: fullName.trim() ? '' : 'Enter your full name.',
    email: !email.trim() ? 'Enter your email.' : !EMAIL_PATTERN.test(email.trim()) ? 'Enter a valid email address.' : '',
    password: password.length < 6 ? 'The password must be at least 6 characters.' : '',
    confirm: confirm !== password ? 'The passwords do not match.' : '',
  };

  async function submit() {
    if (busy) return;
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;

    setBusy(true);
    setError('');
    try {
      await setSession(await register(fullName.trim(), email.trim(), password));
    } catch (e) {
      setError(getApiErrorMessage(e, 'The account could not be created.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout headline="Join the library" subtitle="Create an account to start borrowing books.">
      <TextField
        label="Full name"
        icon="person-outline"
        value={fullName}
        onChangeText={setFullName}
        autoCapitalize="words"
        autoComplete="name"
        placeholder="Your name"
        error={submitted ? errors.fullName : ''}
      />
      <TextField
        label="Email"
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        placeholder="you@example.com"
        error={submitted ? errors.email : ''}
      />
      <TextField
        label="Password"
        icon="lock-closed-outline"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        placeholder="At least 6 characters"
        error={submitted ? errors.password : ''}
      />
      <TextField
        label="Confirm password"
        icon="lock-closed-outline"
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry
        autoComplete="new-password"
        placeholder="Repeat the password"
        onSubmitEditing={submit}
        error={submitted ? errors.confirm : ''}
      />

      {error ? (
        <ThemedText type="caption" themeColor="danger" accessibilityRole="alert">
          {error}
        </ThemedText>
      ) : null}

      <Button title="Create account" onPress={submit} loading={busy} />

      <View style={styles.footer}>
        <ThemedText themeColor="textSecondary">Already registered?</ThemedText>
        <Link href="/login" style={{ color: theme.primary, fontFamily: Fonts.bold }}>
          Sign in
        </Link>
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 4 },
});
