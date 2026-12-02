import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { borrowBook, getActiveLoans, getLoanHistory, getRenewal, renewLoan, returnBook } from '@/services/borrowingService';

export function useActiveLoans(memberId?: number) {
  return useQuery({
    queryKey: ['loans', 'active', memberId],
    queryFn: () => getActiveLoans(memberId as number),
    enabled: memberId !== undefined,
  });
}

export function useLoanHistory(memberId?: number) {
  return useQuery({
    queryKey: ['loans', 'history', memberId],
    queryFn: () => getLoanHistory(memberId as number),
    enabled: memberId !== undefined,
  });
}

// Borrowing or returning changes copy counts and loans, so refresh both.
function useRefreshAfterChange() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ['books'] }),
      client.invalidateQueries({ queryKey: ['book'] }),
      client.invalidateQueries({ queryKey: ['loans'] }),
    ]);
}

export function useBorrow(memberId: number) {
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: (bookId: number) => borrowBook(bookId, memberId),
    onSuccess: refresh,
  });
}

// The preview is always fetched fresh: the waiting list and the due date can change while a screen is open.
export function useRenewalPreview(transactionId: number | undefined) {
  return useQuery({
    queryKey: ['loans', 'renewal', transactionId],
    queryFn: () => getRenewal(transactionId as number),
    enabled: transactionId !== undefined,
    staleTime: 0,
    gcTime: 0,
  });
}

export function useRenew() {
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: (transactionId: number) => renewLoan(transactionId),
    onSuccess: refresh,
  });
}

export function useReturn() {
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: (transactionId: number) => returnBook(transactionId),
    onSuccess: refresh,
  });
}
