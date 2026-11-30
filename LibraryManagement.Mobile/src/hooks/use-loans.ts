import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { borrowBook, getActiveLoans, getLoanHistory, returnBook } from '@/services/borrowingService';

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

export function useReturn() {
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: (transactionId: number) => returnBook(transactionId),
    onSuccess: refresh,
  });
}
