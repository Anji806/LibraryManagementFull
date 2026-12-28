import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { LoanCard } from '@/components/loan-card';
import { RenewSheet } from '@/components/renew-sheet';
import { SearchBar } from '@/components/search-bar';
import { SkeletonLoanList } from '@/components/skeleton/layouts';
import { SkeletonStaffRows } from '@/components/skeleton/staff-skeleton';
import { EmptyView, ErrorView } from '@/components/state-views';
import { useBooks } from '@/hooks/use-books';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useActiveLoans, useBorrow, useLoanHistory, useReturn } from '@/hooks/use-loans';
import type { Loan } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';
import { StaffRow } from './staff-row';

// These panels sit inside the Lending screen's scrolling page, so their lists are plain stacks of rows.

const openBook = (bookId: number) => router.push({ pathname: '/book/[id]', params: { id: String(bookId) } });

// Staff choose an available book and issue it to the selected member.
export function IssuePanel({ memberId, memberName }: { memberId: number; memberName: string }) {
  const [input, setInput] = useState('');
  const search = useDebouncedValue(input.trim(), 300);
  const books = useBooks({ search, availableOnly: true });
  const borrow = useBorrow(memberId);
  const [issuingId, setIssuingId] = useState<number | null>(null);

  function confirmIssue(bookId: number, title: string) {
    Alert.alert('Issue this book?', `"${title}" will be lent to ${memberName}.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Issue',
        onPress: () => {
          setIssuingId(bookId);
          borrow.mutate(bookId, {
            onSuccess: () => Alert.alert('Book issued', `"${title}" was lent to ${memberName}.`),
            onError: (error) => Alert.alert('The book could not be issued', getApiErrorMessage(error)),
            onSettled: () => setIssuingId(null),
          });
        },
      },
    ]);
  }

  return (
    <View style={styles.stack}>
      <SearchBar value={input} onChangeText={setInput} placeholder="Search available books" />

      {books.isPending ? (
        <SkeletonStaffRows count={5} actions={1} label="Loading available books" />
      ) : books.isError && books.books.length === 0 ? (
        <ErrorView message={getApiErrorMessage(books.error, 'Could not load books.')} onRetry={() => void books.refetch()} />
      ) : books.books.length === 0 ? (
        <EmptyView icon="book-outline" title="No books available" message={search ? 'Try a different search.' : 'Every copy is currently on loan.'} />
      ) : (
        <>
          {books.books.map((book) => (
            <StaffRow
              key={book.bookId}
              title={book.title}
              subtitle={book.authorName}
              detail={`${book.availableCopies} cop${book.availableCopies === 1 ? 'y' : 'ies'} available`}
              onPress={() => openBook(book.bookId)}
              actions={[
                {
                  icon: issuingId === book.bookId ? 'hourglass-outline' : 'add-circle-outline',
                  label: 'Issue book',
                  onPress: () => issuingId === null && confirmIssue(book.bookId, book.title),
                },
              ]}
            />
          ))}
          {books.hasNextPage ? (
            <Button
              title="Show more books"
              variant="secondary"
              compact
              loading={books.isFetchingNextPage}
              onPress={() => void books.fetchNextPage()}
            />
          ) : null}
        </>
      )}
    </View>
  );
}

// A member's books on loan, ready to be returned.
export function ReturnsPanel({ memberId, memberName }: { memberId: number; memberName: string }) {
  const loans = useActiveLoans(memberId);
  const giveBack = useReturn();
  const [returningId, setReturningId] = useState<number | null>(null);
  const [renewing, setRenewing] = useState<Loan | null>(null);

  function confirmReturn(loan: Loan) {
    const title = loan.book?.title ?? `Book #${loan.bookId}`;
    Alert.alert('Process this return?', `"${title}" will be returned to the library.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Return',
        onPress: () => {
          setReturningId(loan.transactionId);
          giveBack.mutate(loan.transactionId, {
            onError: (error) => Alert.alert('The book could not be returned', getApiErrorMessage(error)),
            onSettled: () => setReturningId(null),
          });
        },
      },
    ]);
  }

  if (loans.isPending) return <SkeletonLoanList count={3} />;
  if (loans.isError) return <ErrorView message={getApiErrorMessage(loans.error, 'Could not load the loans.')} onRetry={() => void loans.refetch()} />;
  if (loans.data.length === 0) {
    return <EmptyView icon="bookmarks-outline" title="Nothing to return" message={`${memberName} has no books on loan.`} />;
  }

  return (
    <View style={styles.stack}>
      {loans.data.map((loan) => (
        <LoanCard key={loan.transactionId} loan={loan} onOpen={(l) => openBook(l.bookId)} onReturn={confirmReturn} onRenew={setRenewing} returning={returningId === loan.transactionId} />
      ))}
      <RenewSheet loan={renewing} onClose={() => setRenewing(null)} />
    </View>
  );
}

// A member's complete borrowing history (the web "Member lookup").
export function MemberHistoryPanel({ memberId, memberName }: { memberId: number; memberName: string }) {
  const history = useLoanHistory(memberId);

  if (history.isPending) return <SkeletonLoanList count={3} active={false} />;
  if (history.isError) return <ErrorView message={getApiErrorMessage(history.error, 'Could not load the history.')} onRetry={() => void history.refetch()} />;
  if (history.data.length === 0) {
    return <EmptyView icon="time-outline" title="No borrowing history" message={`${memberName} has not borrowed any books.`} />;
  }

  return (
    <View style={styles.stack}>
      {history.data.map((loan) => (
        <LoanCard key={loan.transactionId} loan={loan} onOpen={(l) => openBook(l.bookId)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
});
