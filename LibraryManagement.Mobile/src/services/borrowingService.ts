import type { Loan } from '@/types/api';
import api from './api';

export async function borrowBook(bookId: number, memberId: number): Promise<void> {
  await api.post('/borrowtransactions/borrow', null, { params: { bookId, memberId } });
}

export async function returnBook(transactionId: number): Promise<void> {
  await api.put(`/borrowtransactions/return/${transactionId}`);
}

export async function getActiveLoans(memberId: number): Promise<Loan[]> {
  const { data } = await api.get<Loan[]>(`/members/${memberId}/borrowed-books`);
  return data;
}

export async function getLoanHistory(memberId: number): Promise<Loan[]> {
  const { data } = await api.get<Loan[]>(`/members/${memberId}/borrow-history`);
  return data;
}
