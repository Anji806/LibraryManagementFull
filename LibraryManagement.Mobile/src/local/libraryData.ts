import type { Author, Book, BookStats, BooksPage, Category, Loan, Quote, RenewalPreview, Role, UserProfile } from '@/types/api';

// The library kept in one file on the phone. This module is pure logic (no React Native): it reads a data file and
// answers the same requests the server API answers, so the screens do not know the difference.

type StoredBook = Omit<Book, 'authorName' | 'categoryName'>;
type StoredLoan = {
  transactionId: number; bookId: number; memberId: number; borrowDate: string; dueDate: string;
  returnDate: string | null; renewalCount: number; carriedFine: number; fineAmount: number;
};
type StoredQuote = Pick<Quote, 'quoteId' | 'bookId' | 'text' | 'pageNumber' | 'note' | 'createdAt' | 'updatedAt'> & { userId: number };

type StoredUser = {
  userId: number; fullName: string; email: string; role: Role; isActive: boolean; address: string;
  salt: string; passwordHash: string; recoveryHash: string | null;
  /** File name of the profile photo kept on this phone. */
  photo?: string | null;
};

export interface LibraryData {
  format: 'greenleaf-library';
  version: 1;
  lastId: number;
  /** Never reused, so a new account cannot take over a deleted one's loans. */
  lastUserId: number;
  users: StoredUser[];
  authors: Author[];
  categories: Category[];
  books: StoredBook[];
  loans: StoredLoan[];
  quotes: StoredQuote[];
}

export type LocalRequest = {
  method: string; path: string; params?: Record<string, unknown>; body?: Record<string, unknown>; userId?: number; now?: number;
};
export type LocalResponse = { status: number; data: unknown };

class Problem extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');
const optional = (value: unknown) => text(value) || null;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const emptyData = (): LibraryData => ({
  format: 'greenleaf-library', version: 1, lastId: 0, lastUserId: 0, users: [], authors: [], categories: [], books: [], loans: [], quotes: [],
});

const nextId = (data: LibraryData) => ++data.lastId;

function authorIdFor(data: LibraryData, name: string): number {
  let found = data.authors.find((a) => same(a.authorName, name));
  if (!found) data.authors.push((found = { authorId: nextId(data), authorName: name }));
  return found.authorId;
}

function categoryIdFor(data: LibraryData, name: string): number {
  let found = data.categories.find((c) => same(c.categoryName, name));
  if (!found) data.categories.push((found = { categoryId: nextId(data), categoryName: name }));
  return found.categoryId;
}

// Copies saved before accounts existed have no users.
type Backup = Omit<LibraryData, 'users' | 'lastUserId'> & Partial<Pick<LibraryData, 'users' | 'lastUserId'>>;

const isBackup = (value: unknown): value is Backup => {
  const data = value as Backup | null;
  return (
    typeof data === 'object' && data !== null && data.format === 'greenleaf-library' && data.version === 1 &&
    typeof data.lastId === 'number' &&
    [data.authors, data.categories, data.books, data.loans, data.quotes, data.users ?? []].every(Array.isArray)
  );
};

/**
 * Reads a data file. A plain list of books ([...] or { "books": [...] }) adds new books and updates the ones already
 * here (matched by ISBN), keeping loans and quotes. A copy saved by this app replaces everything
 * (the accounts too, when it has any).
 */
export function readLibraryFile(content: string, current: LibraryData | null): LibraryData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('This file is not a library data file (it is not valid JSON).');
  }
  if (isBackup(parsed)) {
    const source = parsed.users ? parsed : current;
    return { ...parsed, users: source?.users ?? [], lastUserId: source?.lastUserId ?? 0 };
  }

  const list = Array.isArray(parsed) ? parsed : (parsed as { books?: unknown } | null)?.books;
  if (!Array.isArray(list) || list.length === 0) throw new Error('No books were found in this file.');

  const data: LibraryData = current ? JSON.parse(JSON.stringify(current)) : emptyData();
  list.forEach((entry: Record<string, unknown> | null, index) => {
    const title = text(entry?.title);
    if (!entry || !title) throw new Error(`Book number ${index + 1} in the file has no title.`);

    const isbn = text(entry.isbn);
    const authorId = authorIdFor(data, text(entry.author) || 'Unknown author');
    const existing = data.books.find((b) => (isbn ? same(b.isbn, isbn) : same(b.title, title) && b.authorId === authorId));
    const lent = existing ? existing.totalCopies - existing.availableCopies : 0;
    const totalCopies = Math.max(lent, 1, Math.floor(Number(entry.totalCopies)) || 1);
    const fields = {
      title, isbn, authorId,
      categoryId: categoryIdFor(data, text(entry.category) || 'General'),
      totalCopies, availableCopies: totalCopies - lent,
      publishedYear: Math.floor(Number(entry.publishedYear)) || 0,
      previewIntroduction: optional(entry.previewIntroduction), previewTheme: optional(entry.previewTheme),
      previewAbstract: optional(entry.previewAbstract), previewMotto: optional(entry.previewMotto),
      previewWhyRead: optional(entry.previewWhyRead), coverUrl: optional(entry.coverUrl),
    };
    if (existing) Object.assign(existing, fields);
    else data.books.push({ bookId: nextId(data), ...fields });
  });
  return data;
}

// ---- borrowing rules: the server's (BorrowingPolicy): 2-day loans, 5 per overdue day, 2 renewals, days in India time ----

const LOAN_DAYS = 2;
const FINE_PER_DAY = 5;
const MAX_RENEWALS = 2;
const DAY = 24 * 60 * 60 * 1000;
const ZONE = 330 * 60 * 1000;
const dayOf = (time: number) => Math.floor((time + ZONE) / DAY);
const endOfDay = (day: number) => new Date((day + 1) * DAY - ZONE - 1).toISOString();
const daysLate = (due: string, end: number) => Math.max(0, dayOf(end) - dayOf(Date.parse(due)));

function renewalOf(loan: StoredLoan, now: number): RenewalPreview {
  const overdueDays = loan.returnDate ? 0 : daysLate(loan.dueDate, now);
  const fine = loan.returnDate ? loan.fineAmount : loan.carriedFine + overdueDays * FINE_PER_DAY;
  const blockedReason = loan.returnDate
    ? 'This book has already been returned.'
    : loan.renewalCount >= MAX_RENEWALS
      ? `All ${MAX_RENEWALS} renewals for this loan have been used.`
      : null;
  return {
    transactionId: loan.transactionId, canRenew: !blockedReason, blockedReason,
    renewalCount: loan.renewalCount, maxRenewals: MAX_RENEWALS, currentDueDate: loan.dueDate,
    newDueDate: blockedReason ? null : endOfDay(Math.max(dayOf(Date.parse(loan.dueDate)), dayOf(now)) + LOAN_DAYS),
    isOverdue: overdueDays > 0, overdueDays, currentFine: fine, outstandingFine: fine,
  };
}

function toLoan(data: LibraryData, loan: StoredLoan, now: number): Loan {
  const renewal = renewalOf(loan, now);
  const remaining = dayOf(Date.parse(loan.dueDate)) - dayOf(now);
  const book = data.books.find((b) => b.bookId === loan.bookId);
  return {
    transactionId: loan.transactionId, bookId: loan.bookId, memberId: loan.memberId,
    borrowDate: loan.borrowDate, returnDate: loan.returnDate, dueDate: loan.dueDate,
    status: loan.returnDate ? 'Returned' : 'Borrowed',
    displayStatus: loan.returnDate
      ? loan.fineAmount > 0 ? 'Fine Pending' : 'Returned'
      : renewal.isOverdue ? 'Overdue' : remaining <= 1 ? 'Due Soon' : 'Borrowed',
    isOverdue: renewal.isOverdue,
    overdueDays: loan.returnDate ? daysLate(loan.dueDate, Date.parse(loan.returnDate)) : renewal.overdueDays,
    daysRemaining: loan.returnDate || renewal.isOverdue ? null : remaining,
    currentFine: renewal.currentFine, outstandingFine: renewal.outstandingFine,
    renewalCount: loan.renewalCount, maxRenewals: MAX_RENEWALS,
    canRenew: renewal.canRenew, renewalBlockedReason: renewal.blockedReason, nextDueDate: renewal.newDueDate,
    book: book
      ? { title: book.title, isbn: book.isbn, coverUrl: book.coverUrl, author: { authorName: toBook(data, book).authorName } }
      : null,
  };
}

function toBook(data: LibraryData, book: StoredBook): Book {
  return {
    ...book,
    authorName: data.authors.find((a) => a.authorId === book.authorId)?.authorName ?? 'Unknown author',
    categoryName: data.categories.find((c) => c.categoryId === book.categoryId)?.categoryName ?? 'General',
  };
}

function toQuote(data: LibraryData, { userId: _userId, ...quote }: StoredQuote): Quote {
  const stored = data.books.find((b) => b.bookId === quote.bookId);
  const book = stored ? toBook(data, stored) : null;
  return {
    ...quote, bookTitle: book?.title ?? 'Removed book', authorName: book?.authorName ?? '',
    coverUrl: book?.coverUrl ?? null, isbn: book?.isbn ?? '',
  };
}

function booksPage(data: LibraryData, params: Record<string, unknown>): BooksPage {
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize) || 20));
  const authorIds = (params.authorIds as number[] | undefined) ?? [];
  const categoryIds = (params.categoryIds as number[] | undefined) ?? [];
  const terms = text(params.search).toLowerCase().split(/\s+/).filter(Boolean);

  const items = data.books
    .map((b) => toBook(data, b))
    .filter((b) => {
      const words = [b.title, b.authorName, b.categoryName, b.isbn, String(b.publishedYear)].map((w) => w.toLowerCase());
      return (
        (authorIds.length === 0 || authorIds.includes(b.authorId)) &&
        (categoryIds.length === 0 || categoryIds.includes(b.categoryId)) &&
        (!params.availableOnly || b.availableCopies > 0) &&
        terms.every((term) => words.some((w) => w.includes(term)))
      );
    });
  if (params.sort === 'newest') items.sort((a, b) => b.bookId - a.bookId);
  else if (params.sort === 'title') items.sort((a, b) => a.title.localeCompare(b.title) || a.bookId - b.bookId);
  else items.sort((a, b) => a.bookId - b.bookId);

  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page, pageSize, totalCount: items.length, hasMore: page * pageSize < items.length,
  };
}

function find<T>(list: T[], match: (item: T) => boolean, name: string): T {
  const item = list.find(match);
  if (!item) throw new Problem(404, `${name} not found.`);
  return item;
}

function bookFields(data: LibraryData, body: Record<string, unknown>) {
  const title = text(body.title);
  const totalCopies = Number(body.totalCopies);
  if (!title) throw new Problem(400, 'Enter a title.');
  if (!Number.isInteger(totalCopies) || totalCopies < 1) throw new Problem(400, 'Enter at least 1 copy.');
  return {
    title, totalCopies, publishedYear: Number(body.publishedYear) || 0,
    authorId: find(data.authors, (a) => a.authorId === body.authorId, 'Author').authorId,
    categoryId: find(data.categories, (c) => c.categoryId === body.categoryId, 'Category').categoryId,
    previewIntroduction: optional(body.previewIntroduction), previewTheme: optional(body.previewTheme),
    previewAbstract: optional(body.previewAbstract), previewMotto: optional(body.previewMotto),
    previewWhyRead: optional(body.previewWhyRead), coverUrl: optional(body.coverUrl),
  };
}

/** Marks a profile photo that is a file on this phone rather than an address on the server. */
export const LOCAL_PHOTO = 'photo:';

const toProfile = ({ userId, fullName, email, role, address, photo }: StoredUser): UserProfile => ({
  userId, fullName, email, role, address, profilePhotoUrl: photo ? LOCAL_PHOTO + photo : null,
});

// Sign-up, sign-in and password reset. The secrets arrive already hashed (see accounts.ts).
function authenticate(data: LibraryData, action: string, body: Record<string, unknown>): unknown {
  const email = text(body.email);
  const account = data.users.find((u) => same(u.email, email));
  const session = (u: StoredUser) => ({ ...toProfile(u), token: 'file' });

  switch (action) {
    case 'register': {
      const fullName = text(body.fullName);
      if (!fullName || !email) throw new Problem(400, 'Enter a name and an email.');
      if (Number(body.passwordLength) < 6) throw new Problem(400, 'The password must be at least 6 characters.');
      if (account) throw new Problem(409, 'An account with this email already exists.');
      const created: StoredUser = {
        userId: ++data.lastUserId, fullName, email,
        // Someone has to manage the library: the first account does, and can change roles afterwards.
        role: data.users.length === 0 ? 'Admin' : 'Member',
        isActive: true, address: '',
        salt: text(body.salt), passwordHash: text(body.passwordHash), recoveryHash: optional(body.recoveryHash),
      };
      data.users.push(created);
      return session(created);
    }
    case 'login':
      if (!account || account.passwordHash !== body.passwordHash) throw new Problem(400, 'The email or password is not correct.');
      if (!account.isActive) throw new Problem(403, 'This account is inactive.');
      return session(account);
    case 'reset-password':
      if (!account?.recoveryHash || account.recoveryHash !== body.recoveryHash) throw new Problem(400, 'The email or recovery word is not correct.');
      if (Number(body.passwordLength) < 6) throw new Problem(400, 'The password must be at least 6 characters.');
      account.passwordHash = text(body.passwordHash);
      return null;
    case 'logout':
      return null;
  }
  throw new Problem(404, 'This is not available when the app uses a data file.');
}

function route(data: LibraryData, request: LocalRequest): unknown {
  const { method, params = {}, body = {} } = request;
  const now = request.now ?? Date.now();
  const user = data.users.find((u) => u.userId === request.userId && u.isActive);
  const [root, second, third] = request.path.replace(/^\/+/, '').split('/');
  const key = `${method.toUpperCase()} ${root}`;
  const adminOnly = () => {
    if (user?.role !== 'Admin') throw new Problem(403, 'Only an Admin can do this.');
  };
  const staffOnly = () => {
    if (user?.role !== 'Admin' && user?.role !== 'Librarian') throw new Problem(403, 'Only library staff can do this.');
  };
  // Members only see and change their own loans.
  const ownOnly = (memberId: number) => {
    if (user?.role === 'Member' && user.userId !== memberId) throw new Problem(403, 'You can only do this for yourself.');
  };

  if (root === 'auth') return authenticate(data, second, body);
  if (!user && root !== 'authors' && root !== 'categories') throw new Problem(401, 'Please sign in again.');

  switch (key) {
    case 'GET books': {
      if (second === 'paged') return booksPage(data, params);
      if (second === 'stats') {
        const totalCopies = data.books.reduce((sum, b) => sum + b.totalCopies, 0);
        const availableCopies = data.books.reduce((sum, b) => sum + b.availableCopies, 0);
        return { totalTitles: data.books.length, totalCopies, availableCopies, borrowedCopies: totalCopies - availableCopies } satisfies BookStats;
      }
      const book = find(data.books, (b) => b.bookId === Number(second), 'Book');
      if (third === 'pdf') return { bookId: book.bookId, hasPdf: false, pageCount: 0, sizeBytes: 0, version: 0 };
      return toBook(data, book);
    }
    case 'POST books': {
      staffOnly();
      const isbn = text(body.isbn);
      if (isbn && data.books.some((b) => same(b.isbn, isbn))) throw new Problem(409, 'A book with this ISBN already exists.');
      const fields = bookFields(data, body);
      const book = { bookId: nextId(data), isbn, ...fields, availableCopies: fields.totalCopies };
      data.books.push(book);
      return toBook(data, book);
    }
    case 'PUT books': {
      staffOnly();
      if (third) break;
      const book = find(data.books, (b) => b.bookId === Number(second), 'Book');
      const lent = book.totalCopies - book.availableCopies;
      const fields = bookFields(data, body);
      if (fields.totalCopies < lent) throw new Problem(400, `Total copies cannot be less than currently borrowed copies (${lent}).`);
      Object.assign(book, fields, { availableCopies: fields.totalCopies - lent });
      return toBook(data, book);
    }
    case 'DELETE books': {
      adminOnly();
      if (third) break;
      const book = find(data.books, (b) => b.bookId === Number(second), 'Book');
      if (data.loans.some((l) => l.bookId === book.bookId)) {
        throw new Problem(409, 'This book cannot be deleted because it has borrowing history.');
      }
      data.books = data.books.filter((b) => b !== book);
      data.quotes = data.quotes.filter((q) => q.bookId !== book.bookId);
      return null;
    }

    case 'GET authors':
      return [...data.authors].sort((a, b) => a.authorName.localeCompare(b.authorName));
    case 'GET categories':
      return [...data.categories].sort((a, b) => a.categoryName.localeCompare(b.categoryName));
    case 'POST authors':
    case 'PUT authors': {
      adminOnly();
      const authorName = text(body.authorName);
      if (!authorName) throw new Problem(400, 'Enter a name.');
      if (data.authors.some((a) => same(a.authorName, authorName) && a.authorId !== Number(second))) throw new Problem(409, 'This author already exists.');
      if (second) return Object.assign(find(data.authors, (a) => a.authorId === Number(second), 'Author'), { authorName });
      return data.authors.find((a) => a.authorId === authorIdFor(data, authorName));
    }
    case 'POST categories':
    case 'PUT categories': {
      adminOnly();
      const categoryName = text(body.categoryName);
      if (!categoryName) throw new Problem(400, 'Enter a name.');
      if (data.categories.some((c) => same(c.categoryName, categoryName) && c.categoryId !== Number(second))) throw new Problem(409, 'This category already exists.');
      if (second) return Object.assign(find(data.categories, (c) => c.categoryId === Number(second), 'Category'), { categoryName });
      return data.categories.find((c) => c.categoryId === categoryIdFor(data, categoryName));
    }
    case 'DELETE authors':
      adminOnly();
      if (data.books.some((b) => b.authorId === Number(second))) throw new Problem(409, 'This author still has books.');
      data.authors = data.authors.filter((a) => a.authorId !== Number(second));
      return null;
    case 'DELETE categories':
      adminOnly();
      if (data.books.some((b) => b.categoryId === Number(second))) throw new Problem(409, 'This category still has books.');
      data.categories = data.categories.filter((c) => c.categoryId !== Number(second));
      return null;

    case 'GET members': {
      if (!second) {
        staffOnly();
        return data.users
          .filter((u) => u.role === 'Member' && u.isActive)
          .map(({ userId, fullName, email }) => ({ userId, fullName, email }))
          .sort((a, b) => a.fullName.localeCompare(b.fullName));
      }
      ownOnly(Number(second));
      const loans = data.loans.filter((l) => l.memberId === Number(second) && (third === 'borrow-history' || !l.returnDate));
      return loans.sort((a, b) => b.transactionId - a.transactionId).map((l) => toLoan(data, l, now));
    }
    case 'POST borrowtransactions': {
      if (second === 'borrow') {
        const book = find(data.books, (b) => b.bookId === Number(params.bookId), 'Book');
        const member = find(data.users, (u) => u.userId === Number(params.memberId), 'Member');
        ownOnly(member.userId);
        if (!member.isActive) throw new Problem(400, 'Member account is inactive.');
        if (member.role !== 'Member') throw new Problem(400, 'Only members can borrow books.');
        if (book.availableCopies <= 0) throw new Problem(400, 'No available copies of this book.');
        if (data.loans.some((l) => l.bookId === book.bookId && l.memberId === member.userId && !l.returnDate)) {
          throw new Problem(400, 'This member has already borrowed this book.');
        }
        book.availableCopies--;
        const loan: StoredLoan = {
          transactionId: nextId(data), bookId: book.bookId, memberId: member.userId,
          borrowDate: new Date(now).toISOString(), dueDate: endOfDay(dayOf(now) + LOAN_DAYS),
          returnDate: null, renewalCount: 0, carriedFine: 0, fineAmount: 0,
        };
        data.loans.push(loan);
        return toLoan(data, loan, now);
      }
      if (third !== 'renew') break;
      const loan = find(data.loans, (l) => l.transactionId === Number(second), 'Loan');
      ownOnly(loan.memberId);
      const before = renewalOf(loan, now);
      if (!before.canRenew || !before.newDueDate) throw new Problem(400, before.blockedReason ?? 'This book cannot be renewed.');
      const previousDueDate = loan.dueDate;
      Object.assign(loan, { carriedFine: before.currentFine, dueDate: before.newDueDate, renewalCount: loan.renewalCount + 1 });
      return { message: 'The loan was renewed.', previousDueDate, newDueDate: loan.dueDate, renewal: renewalOf(loan, now) };
    }
    case 'GET borrowtransactions': {
      const loan = find(data.loans, (l) => l.transactionId === Number(second), 'Loan');
      ownOnly(loan.memberId);
      return renewalOf(loan, now);
    }
    case 'PUT borrowtransactions': {
      const loan = find(data.loans, (l) => l.transactionId === Number(third), 'Loan');
      ownOnly(loan.memberId);
      if (loan.returnDate) throw new Problem(400, 'This book has already been returned.');
      loan.fineAmount = renewalOf(loan, now).currentFine;
      loan.returnDate = new Date(now).toISOString();
      const book = data.books.find((b) => b.bookId === loan.bookId);
      if (book && book.availableCopies < book.totalCopies) book.availableCopies++;
      return toLoan(data, loan, now);
    }

    case 'GET quotes':
      return data.quotes
        .filter((q) => q.userId === user?.userId && (params.bookId === undefined || q.bookId === Number(params.bookId)))
        .sort((a, b) => b.quoteId - a.quoteId)
        .map((q) => toQuote(data, q));
    case 'POST quotes': {
      if (!user) break;
      const quoteText = text(body.text).replace(/\s+/g, ' ');
      if (!quoteText || quoteText.length > 600) throw new Problem(400, 'A quotation must have 1 to 600 characters.');
      const at = new Date(now).toISOString();
      const quote: StoredQuote = {
        quoteId: nextId(data), userId: user.userId, bookId: find(data.books, (b) => b.bookId === Number(body.bookId), 'Book').bookId,
        text: quoteText, pageNumber: (body.pageNumber as number | undefined) ?? null, note: optional(body.note), createdAt: at, updatedAt: at,
      };
      data.quotes.push(quote);
      return toQuote(data, quote);
    }
    case 'PUT quotes': {
      const quote = find(data.quotes, (q) => q.quoteId === Number(second) && q.userId === user?.userId, 'Quotation');
      Object.assign(quote, { note: optional(body.note), updatedAt: new Date(now).toISOString() });
      return toQuote(data, quote);
    }
    case 'DELETE quotes': {
      const quote = find(data.quotes, (q) => q.quoteId === Number(second) && q.userId === user?.userId, 'Quotation');
      data.quotes = data.quotes.filter((q) => q !== quote);
      return null;
    }

    // Reading needs a book's PDF, which the data file does not hold.
    case 'GET reading-progress':
      if (second) throw new Problem(404, 'You have not started this book.');
      return [];
    case 'GET profile':
      if (user && !second) return toProfile(user);
      break;
    case 'PUT profile':
    case 'DELETE profile': {
      if (!user || second !== 'photo') break;
      const photo = key === 'PUT profile' ? text(body.photo) : null;
      if (photo !== null && !/^user-\d+-\d+\.jpg$/.test(photo)) throw new Problem(400, 'This photo cannot be used.');
      user.photo = photo;
      return toProfile(user);
    }
    case 'GET users':
      adminOnly();
      return data.users.map((u) => ({ ...toProfile(u), isActive: u.isActive }));
    case 'PUT users': {
      adminOnly();
      const account = find(data.users, (u) => u.userId === Number(second), 'User');
      const role = body.role as Role;
      const fullName = text(body.fullName);
      if (!fullName || !['Admin', 'Librarian', 'Member'].includes(role)) throw new Problem(400, 'Enter a name and a role.');
      if (account === user && (role !== 'Admin' || !body.isActive)) throw new Problem(400, 'You cannot demote or deactivate your own account.');
      Object.assign(account, { fullName, role, isActive: Boolean(body.isActive), address: text(body.address) });
      return toProfile(account);
    }
    case 'DELETE users': {
      adminOnly();
      const account = find(data.users, (u) => u.userId === Number(second), 'User');
      if (account === user) throw new Problem(400, 'You cannot delete your own account.');
      const open = data.loans.filter((l) => l.memberId === account.userId && !l.returnDate).length;
      if (open > 0) throw new Problem(409, `Cannot remove '${account.fullName}' because the user has ${open} book(s) that have not been returned yet.`);
      data.users = data.users.filter((u) => u !== account);
      data.quotes = data.quotes.filter((q) => q.userId !== account.userId);
      return null;
    }
  }
  throw new Problem(404, 'This is not available when the app uses a data file.');
}

/** Answers one request. `next` is the changed library to save, or null when nothing changed. */
export function answer(current: LibraryData, request: LocalRequest): { response: LocalResponse; next: LibraryData | null } {
  // Work on a copy, so a refused request or a failed save never leaves a half-made change.
  const data: LibraryData = JSON.parse(JSON.stringify(current));
  try {
    const result = route(data, request);
    return { response: { status: 200, data: result }, next: request.method.toUpperCase() === 'GET' ? null : data };
  } catch (error) {
    if (error instanceof Problem) return { response: { status: error.status, data: { message: error.message } }, next: null };
    throw error;
  }
}
