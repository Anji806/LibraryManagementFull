// Shapes used by the Admin / Librarian screens (the same API the web app's management pages use).

import type { Role } from './api';

export interface UserAccount {
  userId: number;
  fullName: string;
  email: string;
  role: Role;
  isActive: boolean;
  address: string;
}

// A member as listed for staff (GET /members): active members only.
export interface MemberOption {
  userId: number;
  fullName: string;
  email: string;
}

export interface BookInput {
  title: string;
  /** Only sent when creating: a book's ISBN cannot be changed afterwards. */
  isbn?: string;
  authorId: number;
  categoryId: number;
  totalCopies: number;
  publishedYear: number;
  previewIntroduction?: string;
  previewTheme?: string;
  previewAbstract?: string;
  previewMotto?: string;
  previewWhyRead?: string;
  coverUrl?: string;
}

export interface LoginRecord {
  loginLogId: number;
  username: string;
  loginStatus: 'Success' | 'Failed' | string;
  loginDateTime: string;
  logoutDateTime?: string | null;
  ipAddress?: string | null;
  browser?: string | null;
  operatingSystem?: string | null;
  failureReason?: string | null;
  sessionStatus?: string | null;
}

export interface LoginHistoryFilters {
  username?: string;
  status?: 'Success' | 'Failed';
  fromUtc?: string;
  toUtc?: string;
}

export interface LoginHistoryPage {
  items: LoginRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export type NotificationType = 'DueReminder' | 'Overdue' | 'BookAvailable';
export type NotificationStatus = 'Sent' | 'Failed' | 'Pending';

export interface NotificationRecord {
  id: number;
  notificationType: NotificationType | string;
  status: NotificationStatus | string;
  attempts: number;
  createdAt: string;
  lastAttemptAt?: string | null;
  sentAt?: string | null;
  errorMessage?: string | null;
  userName: string;
  userEmail: string;
  bookTitle: string;
}

export interface NotificationPage {
  items: NotificationRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface NotificationRunResult {
  dueReminders: number;
  overdueNotices: number;
  availabilityNotices: number;
  failed: number;
  alreadyHandled: number;
  emailNotConfigured: boolean;
}
