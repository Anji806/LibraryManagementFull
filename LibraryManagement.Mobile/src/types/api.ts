// Shapes returned by the existing ASP.NET Core API (camelCase JSON).

export type Role = 'Admin' | 'Librarian' | 'Member';

export interface AuthUser {
  userId: number;
  fullName: string;
  email: string;
  role: Role;
  profilePhotoUrl?: string | null;
}

export interface UserProfile extends AuthUser {
  address?: string;
}

export interface AuthResponse extends AuthUser {
  token: string;
}

export interface SessionInfo {
  id: number;
  deviceName: string;
  browser?: string | null;
  operatingSystem?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  lastActivityAt: string;
  isCurrent: boolean;
}

// Returned with HTTP 409 instead of a token when two devices are already signed in.
export interface DeviceLimit {
  code: 'DEVICE_LIMIT_REACHED';
  message: string;
  challengeToken: string;
  expiresInSeconds: number;
  sessions: SessionInfo[];
}

export interface Book {
  bookId: number;
  title: string;
  isbn: string;
  authorId: number;
  authorName: string;
  categoryId: number;
  categoryName: string;
  totalCopies: number;
  availableCopies: number;
  publishedYear: number;
  previewIntroduction?: string | null;
  previewTheme?: string | null;
  previewAbstract?: string | null;
  previewMotto?: string | null;
  previewWhyRead?: string | null;
  coverUrl?: string | null;
}

export interface BooksPage {
  items: Book[];
  page: number;
  pageSize: number;
  totalCount: number;
  hasMore: boolean;
}

export type BookSort = 'newest' | 'title';

export interface BookFilters {
  search?: string;
  sort?: BookSort;
  /** Books by any of these authors. */
  authorIds?: number[];
  /** Books in any of these categories. With authors too, a book must match both. */
  categoryIds?: number[];
  availableOnly?: boolean;
}

export interface Author {
  authorId: number;
  authorName: string;
}

export interface Category {
  categoryId: number;
  categoryName: string;
}

export type LoanStatus = 'Borrowed' | 'Due Soon' | 'Overdue' | 'Returned' | 'Fine Pending';

export interface Loan {
  transactionId: number;
  bookId: number;
  memberId?: number | null;
  borrowDate: string;
  returnDate?: string | null;
  dueDate?: string | null;
  status: string;
  displayStatus: LoanStatus;
  isOverdue: boolean;
  overdueDays: number;
  daysRemaining?: number | null;
  currentFine: number;
  outstandingFine: number;
  /** Renewals used so far, and the library's limit. */
  renewalCount?: number;
  maxRenewals?: number;
  /** Whether this loan can be renewed now; if not, renewalBlockedReason says why. */
  canRenew?: boolean;
  renewalBlockedReason?: string | null;
  /** The due date a renewal would give. */
  nextDueDate?: string | null;
  book?: {
    title: string;
    isbn?: string | null;
    coverUrl?: string | null;
    author?: { authorName: string } | null;
  } | null;
}

/** GET /borrowtransactions/{id}/renewal: what renewing would do, or why it is not allowed. */
export interface RenewalPreview {
  transactionId: number;
  canRenew: boolean;
  blockedReason?: string | null;
  renewalCount: number;
  maxRenewals: number;
  currentDueDate?: string | null;
  newDueDate?: string | null;
  isOverdue: boolean;
  overdueDays: number;
  currentFine: number;
  outstandingFine: number;
}

/** POST /borrowtransactions/{id}/renew */
export interface RenewResult {
  message: string;
  previousDueDate: string;
  newDueDate: string;
  renewal: RenewalPreview;
}

// ---- PDF reading, progress and quotes ----

export interface BookFileInfo {
  bookId: number;
  hasPdf: boolean;
  pageCount: number;
  sizeBytes: number;
  /** Changes whenever the PDF is replaced, so a cached copy can be refreshed. */
  version: number;
  updatedAt?: string | null;
  /** Staff only: whether readers can open it, and the uploaded file's name. */
  isEnabled?: boolean | null;
  originalFileName?: string | null;
}

export interface ReadingProgress {
  bookId: number;
  currentPage: number;
  totalPages: number;
  pagesRemaining: number;
  progressPercent: number;
  isCompleted: boolean;
  startedAt: string;
  lastReadAt: string;
  completedAt?: string | null;
  /** False when the PDF was disabled or removed after the reader started the book. */
  canRead: boolean;
  book?: { title: string; authorName: string; coverUrl?: string | null; isbn: string } | null;
}

export interface Quote {
  quoteId: number;
  bookId: number;
  bookTitle: string;
  authorName: string;
  coverUrl?: string | null;
  isbn: string;
  text: string;
  pageNumber?: number | null;
  note?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const QUOTE_MAX_LENGTH = 600;
export const NOTE_MAX_LENGTH = 1000;

// ---- Overview ----

export interface BookStats {
  totalTitles: number;
  totalCopies: number;
  availableCopies: number;
  borrowedCopies: number;
}

/** The fields of an account the Overview needs (the admin-only users list). */
export interface UserSummary {
  userId: number;
  isActive: boolean;
}
