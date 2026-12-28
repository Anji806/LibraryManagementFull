import { isAxiosError } from 'axios';
import { Platform } from 'react-native';

import type { AuthResponse, DeviceLimit } from '@/types/api';
import { getDeviceId } from '@/utils/deviceId';
import api from './api';

export type LoginResult =
  | { kind: 'success'; auth: AuthResponse }
  | { kind: 'deviceLimit'; limit: DeviceLimit };

const deviceName = () => `Library app (${Platform.OS})`;

function isDeviceLimit(data: unknown): data is DeviceLimit {
  return typeof data === 'object' && data !== null && (data as DeviceLimit).code === 'DEVICE_LIMIT_REACHED';
}

export async function login(email: string, password: string): Promise<LoginResult> {
  try {
    const { data } = await api.post<AuthResponse>(
      '/auth/login',
      { email, password, deviceId: await getDeviceId(), deviceName: deviceName() },
      { skipAuth: true },
    );
    return { kind: 'success', auth: data };
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 409 && isDeviceLimit(error.response.data)) {
      return { kind: 'deviceLimit', limit: error.response.data };
    }
    throw error;
  }
}

// Finishes a sign-in held at the two-device limit: the chosen device is signed out.
export async function completeLogin(challengeToken: string, sessionToRevokeId: number): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>(
    '/auth/complete-login',
    { challengeToken, sessionToRevokeId },
    { skipAuth: true },
  );
  return data;
}

export async function register(fullName: string, email: string, password: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>(
    '/auth/register',
    { fullName, email, password, deviceId: await getDeviceId(), deviceName: deviceName() },
    { skipAuth: true },
  );
  return data;
}

// Releases this device's slot on the server; the local session is cleared by the caller either way.
export async function logout(): Promise<void> {
  await api.post('/auth/logout');
}

// Always answers the same way for known and unknown addresses (by design of the API).
export async function forgotPassword(email: string): Promise<void> {
  await api.post('/auth/forgot-password', { email }, { skipAuth: true });
}

// The token comes from the link in the reset email.
export async function resetPassword(email: string, token: string, newPassword: string): Promise<void> {
  await api.post(
    '/auth/reset-password',
    { email, token, newPassword, confirmPassword: newPassword },
    { skipAuth: true },
  );
}
