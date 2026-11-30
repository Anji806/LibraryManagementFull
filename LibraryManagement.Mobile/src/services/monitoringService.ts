import type {
  LoginHistoryFilters,
  LoginHistoryPage,
  NotificationPage,
  NotificationRunResult,
} from '@/types/staff';
import api from './api';

// Admin only: who signed in, which notification emails went out, and an email test.

export async function getLoginHistory(page: number, pageSize: number, filters: LoginHistoryFilters = {}): Promise<LoginHistoryPage> {
  const { data } = await api.get<LoginHistoryPage>('/login-history', {
    params: {
      page,
      pageSize,
      username: filters.username || undefined,
      status: filters.status,
      fromUtc: filters.fromUtc || undefined,
      toUtc: filters.toUtc || undefined,
    },
  });
  return data;
}

export async function deleteLoginHistory(loginLogIds: number[]): Promise<void> {
  await api.delete('/login-history', { data: { loginLogIds } });
}

export async function getNotifications(
  page: number,
  pageSize: number,
  filters: { type?: string; status?: string } = {},
): Promise<NotificationPage> {
  const { data } = await api.get<NotificationPage>('/notifications', {
    params: { page, pageSize, type: filters.type || undefined, status: filters.status || undefined },
  });
  return data;
}

// Runs the due-soon, overdue and book-available checks right now instead of waiting for the scheduler.
export async function runNotificationChecks(): Promise<NotificationRunResult> {
  const { data } = await api.post<NotificationRunResult>('/notifications/run-now');
  return data;
}

export async function sendTestEmail(toEmail: string): Promise<string> {
  const { data } = await api.post<{ message?: string }>('/email/test', { toEmail });
  return data?.message ?? 'The test email was sent.';
}
