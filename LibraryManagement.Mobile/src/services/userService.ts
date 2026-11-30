import type { SessionInfo, UserSummary } from '@/types/api';
import api from './api';

// There is no member-facing profile endpoint: name, email and role come from the sign-in response
// (kept in the auth store). These are the account calls members can use.
export async function getMySessions(): Promise<SessionInfo[]> {
  const { data } = await api.get<SessionInfo[]>('/auth/sessions');
  return data;
}

export async function logoutAllDevices(): Promise<void> {
  await api.post('/auth/logout-all');
}

// Admin only (the API answers 403 to anyone else): all accounts, for the registered / active user counts.
export async function getUserSummaries(): Promise<UserSummary[]> {
  const { data } = await api.get<UserSummary[]>('/users');
  return data;
}
