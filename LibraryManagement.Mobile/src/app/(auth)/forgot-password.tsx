import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AuthLayout } from '@/components/auth-layout';
import { FormError } from '@/components/auth/form-parts';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { FILE_MODE } from '@/constants/config';
import { forgotPassword, resetPassword, resetWithRecoveryWord } from '@/services/authService';
import { getApiErrorMessage } from '@/utils/errors';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The reset email links to the web app with ?token=...&email=.... Accepts that whole link or just the token.
function parseResetLink(text: string, fallbackEmail: string): { email: string; token: string } {
  const value = text.trim();
  try {
    const url = new URL(value);
    const token = url.searchParams.get('token');
    if (token) return { token, email: url.searchParams.get('email') || fallbackEmail };
  } catch {
    /* not a link: treat the text as the token itself */
  }
  return { token: value, email: fallbackEmail };
}

export default FILE_MODE ? RecoveryWordScreen : ForgotPasswordScreen;

// File mode has no email: the recovery word chosen at sign-up proves who it is.
function RecoveryWordScreen() {
  const [email, setEmail] = useState('');
  const [word, setWord] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function reset() {
    if (busy) return;
    if (!EMAIL_PATTERN.test(email.trim())) return setError('Enter a valid email address.');
    if (!word.trim()) return setError('Enter your recovery word.');
    if (password.length < 6) return setError('The password must be at least 6 characters.');
    if (password !== confirm) return setError('The passwords do not match.');
    setBusy(true);
    setError('');
    try {
      await resetWithRecoveryWord(email.trim(), word, password);
      setDone(true);
    } catch (e) {
      setError(getApiErrorMessage(e, 'The password could not be reset.'));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <AuthLayout headline="All set" subtitle="Your password has been changed.">
        <Button title="Back to sign in" onPress={() => router.replace('/login')} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout headline="Reset your password" subtitle="Use the recovery word you chose when you created the account.">
      <TextField label="Email" icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" placeholder="you@example.com" />
      <TextField label="Recovery word" icon="key-outline" value={word} onChangeText={setWord} autoCorrect={false} placeholder="Your recovery word" />
      <TextField label="New password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 6 characters" />
      <TextField label="Confirm new password" icon="lock-closed-outline" value={confirm} onChangeText={setConfirm} secureTextEntry placeholder="Repeat the password" onSubmitEditing={reset} />
      <FormError message={error} />
      <Button title="Set new password" onPress={reset} loading={busy} />
      <Button title="Back to sign in" variant="ghost" onPress={() => router.replace('/login')} />
    </AuthLayout>
  );
}

function ForgotPasswordScreen() {
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [email, setEmail] = useState('');
  const [link, setLink] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function request() {
    if (busy) return;
    if (!EMAIL_PATTERN.test(email.trim())) return setError('Enter a valid email address.');
    setBusy(true);
    setError('');
    try {
      await forgotPassword(email.trim());
      setStep('reset');
    } catch (e) {
      setError(getApiErrorMessage(e, 'The request could not be sent.'));
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (busy) return;
    if (!link.trim()) return setError('Paste the link from the email.');
    if (password.length < 6) return setError('The password must be at least 6 characters.');
    if (password !== confirm) return setError('The passwords do not match.');

    const { token, email: resetEmail } = parseResetLink(link, email.trim());
    setBusy(true);
    setError('');
    try {
      await resetPassword(resetEmail, token, password);
      setStep('done');
    } catch (e) {
      setError(getApiErrorMessage(e, 'The password could not be reset.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      headline={step === 'done' ? 'All set' : 'Reset your password'}
      subtitle={
        step === 'request'
          ? "Enter your account email and we'll send you a reset link."
          : step === 'reset'
            ? 'Open the email, copy the reset link and paste it below.'
            : 'Your password has been changed.'
      }>
      {step === 'request' ? (
        <>
          <TextField
            label="Email"
            icon="mail-outline"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoComplete="email"
            placeholder="you@example.com"
            onSubmitEditing={request}
          />
          <FormError message={error} />
          <Button title="Send reset link" onPress={request} loading={busy} />
        </>
      ) : null}

      {step === 'reset' ? (
        <>
          <ThemedText themeColor="textSecondary">
            If an account exists for {email.trim()}, a reset email is on its way. The link expires after a short time.
          </ThemedText>
          <TextField
            label="Link from the email"
            icon="link-outline"
            value={link}
            onChangeText={setLink}
            placeholder="Paste the reset link"
            autoCorrect={false}
          />
          <TextField label="New password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 6 characters" />
          <TextField label="Confirm new password" icon="lock-closed-outline" value={confirm} onChangeText={setConfirm} secureTextEntry placeholder="Repeat the password" onSubmitEditing={reset} />
          <FormError message={error} />
          <Button title="Set new password" onPress={reset} loading={busy} />
          <Button title="Send the email again" variant="ghost" onPress={() => { setError(''); setStep('request'); }} />
        </>
      ) : null}

      {step === 'done' ? <Button title="Back to sign in" onPress={() => router.replace('/login')} /> : null}

      {step !== 'done' ? (
        <View style={styles.footer}>
          <Button title="Back to sign in" variant="ghost" compact onPress={() => router.replace('/login')} />
        </View>
      ) : null}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  footer: { alignItems: 'center' },
});
