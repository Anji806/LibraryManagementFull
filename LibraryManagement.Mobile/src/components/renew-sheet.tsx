import { Ionicons } from '@expo/vector-icons';
import { isAxiosError } from 'axios';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { useRenew, useRenewalPreview } from '@/hooks/use-loans';
import { useTheme } from '@/hooks/use-theme';
import type { Loan } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';
import { formatDate, formatMoney } from '@/utils/format';
import { Button } from './button';
import { SkeletonBox } from './skeleton/skeleton';
import { ThemedText } from './themed-text';

type Props = { loan: Loan | null; onClose: () => void };

function Fact({ label, value, tone }: { label: string; value: string; tone?: 'danger' | 'primary' }) {
  const theme = useTheme();
  return (
    <View style={[styles.fact, { borderBottomColor: theme.border }]}>
      <ThemedText themeColor="textSecondary">{label}</ThemedText>
      <ThemedText type="bodyStrong" themeColor={tone}>
        {value}
      </ThemedText>
    </View>
  );
}

// Bottom sheet for renewing a loan: the current and the new due date, the renewals used and any fine, then Renew.
// Renewal never clears a fine, and the server decides whether it is allowed (returned, limit reached, someone waiting).
export function RenewSheet({ loan, onClose }: Props) {
  const theme = useTheme();
  const preview = useRenewalPreview(loan?.transactionId);
  const renew = useRenew();

  const title = loan?.book?.title ?? `Book #${loan?.bookId}`;
  const info = preview.data;
  const done = renew.data;

  function close() {
    if (renew.isPending) return;
    renew.reset();
    onClose();
  }

  return (
    <Modal visible={loan !== null} animationType="slide" transparent onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: theme.background }]}>
        <View style={[styles.grabber, { backgroundColor: theme.border }]} />
        <View style={styles.body}>
          <ThemedText type="heading">{done ? 'Book renewed' : 'Renew this book?'}</ThemedText>
          <ThemedText themeColor="textSecondary" numberOfLines={2}>
            {title}
          </ThemedText>

          {done ? (
            <>
              <View style={styles.success}>
                <Ionicons name="checkmark-circle" size={44} color={theme.success} />
                <ThemedText type="bodyStrong">New due date: {formatDate(done.newDueDate)}</ThemedText>
              </View>
              <Fact label="Was due" value={formatDate(done.previousDueDate)} />
              <Fact label="Renewals used" value={`${done.renewal.renewalCount}/${done.renewal.maxRenewals}`} />
              {done.renewal.outstandingFine > 0 ? (
                <Fact label="Fine still owed" value={formatMoney(done.renewal.outstandingFine)} tone="danger" />
              ) : null}
              <Button title="Done" onPress={close} />
            </>
          ) : preview.isPending ? (
            <View style={styles.skeleton}>
              <SkeletonBox width="100%" height={20} radius={8} />
              <SkeletonBox width="100%" height={20} radius={8} />
              <SkeletonBox width="70%" height={20} radius={8} />
            </View>
          ) : preview.isError || !info ? (
            <>
              <ThemedText themeColor="danger" accessibilityRole="alert">
                {isAxiosError(preview.error) && !preview.error.response
                  ? 'Could not reach the library. Check your connection and try again.'
                  : getApiErrorMessage(preview.error, 'Could not check whether this book can be renewed.')}
              </ThemedText>
              <Button title="Try again" variant="secondary" onPress={() => void preview.refetch()} />
              <Button title="Close" variant="ghost" onPress={close} />
            </>
          ) : (
            <>
              <Fact label="Current due date" value={formatDate(info.currentDueDate)} tone={info.isOverdue ? 'danger' : undefined} />
              {info.canRenew ? <Fact label="New due date" value={formatDate(info.newDueDate)} tone="primary" /> : null}
              <Fact label="Renewals used" value={`${info.renewalCount}/${info.maxRenewals}`} />
              {info.isOverdue ? (
                <Fact label="Overdue" value={`${info.overdueDays} day${info.overdueDays === 1 ? '' : 's'}`} tone="danger" />
              ) : null}
              {info.outstandingFine > 0 ? <Fact label="Fine so far" value={formatMoney(info.outstandingFine)} tone="danger" /> : null}
              {info.outstandingFine > 0 ? (
                <ThemedText type="caption" themeColor="textSecondary">
                  Renewing does not clear this fine. It stays on the loan until it is paid.
                </ThemedText>
              ) : null}

              {!info.canRenew ? (
                <View style={[styles.blocked, { backgroundColor: theme.backgroundSelected }]}>
                  <Ionicons name="information-circle-outline" size={20} color={theme.danger} />
                  <ThemedText style={styles.blockedText} accessibilityRole="alert">
                    {info.blockedReason ?? 'This book cannot be renewed.'}
                  </ThemedText>
                </View>
              ) : null}

              {renew.isError ? (
                <ThemedText themeColor="danger" accessibilityRole="alert">
                  {isAxiosError(renew.error) && !renew.error.response
                    ? 'Could not reach the library. Your book was not renewed; please try again.'
                    : getApiErrorMessage(renew.error, 'The book could not be renewed.')}
                </ThemedText>
              ) : null}

              {info.canRenew ? (
                <Button
                  title="Renew book"
                  icon="refresh-outline"
                  loading={renew.isPending}
                  onPress={() => loan && renew.mutate(loan.transactionId)}
                />
              ) : null}
              <Button title={info.canRenew ? 'Cancel' : 'Close'} variant={info.canRenew ? 'ghost' : 'secondary'} onPress={close} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,27,21,0.45)' },
  sheet: { borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 6 },
  body: { padding: 20, paddingBottom: 32, gap: 12 },
  fact: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  skeleton: { gap: 14, paddingVertical: 10 },
  success: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  blocked: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: Radius.md, alignItems: 'flex-start' },
  blockedText: { flex: 1 },
});
