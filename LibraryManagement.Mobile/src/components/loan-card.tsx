import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Shadow, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Loan } from '@/types/api';
import { formatDate, formatMoney } from '@/utils/format';
import { Badge, type BadgeTone } from './badge';
import { BookCover } from './book-cover';
import { Button } from './button';
import { ThemedText } from './themed-text';

type Props = {
  loan: Loan;
  onOpen: (loan: Loan) => void;
  onReturn?: (loan: Loan) => void;
  /** Shown for loans that are still out; opens the renewal sheet. */
  onRenew?: (loan: Loan) => void;
  returning?: boolean;
};

const TONES: Record<Loan['displayStatus'], BadgeTone> = {
  Borrowed: 'primary',
  'Due Soon': 'warning',
  Overdue: 'danger',
  'Fine Pending': 'warning',
  Returned: 'success',
};

function dueText(loan: Loan): string {
  if (loan.returnDate) return `Returned ${formatDate(loan.returnDate)}`;
  if (!loan.dueDate) return 'No due date';
  if (loan.isOverdue) return `Overdue by ${loan.overdueDays} day${loan.overdueDays === 1 ? '' : 's'}`;
  if (loan.daysRemaining === 0) return 'Due today';
  if (loan.daysRemaining != null) return `${loan.daysRemaining} day${loan.daysRemaining === 1 ? '' : 's'} left`;
  return `Due ${formatDate(loan.dueDate)}`;
}

// Share of the loan period already used (0-1), from the real borrow and due dates.
function elapsed(loan: Loan): number | null {
  if (loan.returnDate || !loan.dueDate) return null;
  const start = new Date(loan.borrowDate).getTime();
  const end = new Date(loan.dueDate).getTime();
  if (!(end > start)) return null;
  return Math.min(1, Math.max(0, (Date.now() - start) / (end - start)));
}

export function LoanCard({ loan, onOpen, onReturn, onRenew, returning }: Props) {
  const theme = useTheme();
  const title = loan.book?.title ?? `Book #${loan.bookId}`;
  const author = loan.book?.author?.authorName;
  const progress = elapsed(loan);
  const urgent = !loan.returnDate && loan.isOverdue;
  // Renewable loans: still out, with a due date, and the library allows renewals.
  const renewable = !loan.returnDate && !!loan.dueDate && (loan.maxRenewals ?? 0) > 0;
  const progressColor: ThemeColor = urgent ? 'danger' : loan.displayStatus === 'Due Soon' ? 'warning' : 'primary';

  return (
    <View style={[styles.card, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${dueText(loan)}`}
        onPress={() => onOpen(loan)}
        style={styles.row}>
        <BookCover coverUrl={loan.book?.coverUrl} isbn={loan.book?.isbn} title={title} author={author} width={72} />
        <View style={styles.info}>
          <ThemedText type="cardTitle" numberOfLines={2}>
            {title}
          </ThemedText>
          {author ? (
            <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
              {author}
            </ThemedText>
          ) : null}
          <ThemedText type="caption" themeColor="textSecondary">
            Borrowed {formatDate(loan.borrowDate)}
          </ThemedText>
          <ThemedText type="captionStrong" themeColor={urgent ? 'danger' : 'text'}>
            {dueText(loan)}
            {loan.dueDate && !loan.returnDate ? ` · ${formatDate(loan.dueDate)}` : ''}
          </ThemedText>
          <View style={styles.badges}>
            <Badge label={loan.displayStatus} tone={TONES[loan.displayStatus] ?? 'textSecondary'} />
            {loan.outstandingFine > 0 ? <Badge label={`Fine ${formatMoney(loan.outstandingFine)}`} tone="danger" /> : null}
          </View>
          {renewable ? (
            <ThemedText type="caption" themeColor="textSecondary" style={styles.renewals}>
              {loan.renewalCount ?? 0}/{loan.maxRenewals} renewals used
            </ThemedText>
          ) : null}
        </View>
      </Pressable>

      {progress !== null ? (
        <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
          <View style={[styles.fill, { width: `${Math.max(4, progress * 100)}%`, backgroundColor: theme[progressColor] }]} />
        </View>
      ) : null}

      {onRenew && renewable && !loan.canRenew && loan.renewalBlockedReason ? (
        <ThemedText type="caption" themeColor="textSecondary">
          {loan.renewalBlockedReason}
        </ThemedText>
      ) : null}

      {onRenew || onReturn ? (
        <View style={styles.actions}>
          {onRenew && renewable ? (
            <View style={styles.action}>
              <Button title="Renew book" icon="refresh-outline" variant="secondary" compact disabled={!loan.canRenew} onPress={() => onRenew(loan)} />
            </View>
          ) : null}
          {onReturn ? (
            <View style={styles.action}>
              <Button title="Return book" variant="secondary" compact loading={returning} onPress={() => onReturn(loan)} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 12, borderRadius: Radius.lg },
  row: { flexDirection: 'row', gap: 14 },
  info: { flex: 1, gap: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  renewals: { marginTop: 4 },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});
