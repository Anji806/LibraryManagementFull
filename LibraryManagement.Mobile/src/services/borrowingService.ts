import type { Loan, RenewalPreview, RenewResult } from '@/types/api';
import api from './api';

export async function borrowBook(bookId: number, memberId: number): Promise<void> {
  await api.post('/borrowtransactions/borrow', null, { params: { bookId, memberId } });
}

export async function returnBook(transactionId: number): Promise<void> {
  await api.put(`/borrowtransactions/return/${transactionId}`);
}

// What renewing would do (also checks the waiting list), or why it is not allowed.
export async function getRenewal(transactionId: number): Promise<RenewalPreview> {
  const { data } = await api.get<RenewalPreview>(`/borrowtransactions/${transactionId}/renewal`);
  return data;
}

// Extends the loan by one loan period: the same record, the same rules as the web app.
export async function renewLoan(transactionId: number): Promise<RenewResult> {
  const { data } = await api.post<RenewResult>(`/borrowtransactions/${transactionId}/renew`);
  return data;
}

export async function getActiveLoans(memberId: number): Promise<Loan[]> {
  const { data } = await api.get<Loan[]>(`/members/${memberId}/borrowed-books`);
  return data;
}

export async function getLoanHistory(memberId: number): Promise<Loan[]> {
  const { data } = await api.get<Loan[]>(`/members/${memberId}/borrow-history`);
  return data;
}
