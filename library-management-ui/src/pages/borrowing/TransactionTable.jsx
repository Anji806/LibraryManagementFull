import { useState } from 'react'
import { ConfirmDialog, Modal } from '../../components/ui/Modal.jsx'
import { StatusBadge } from '../../components/ui/PageParts.jsx'
import { useSingleFlight } from '../../hooks/useSingleFlight.js'
import { useToast } from '../../hooks/useToast.js'
import { getApiErrorMessage } from '../../services/api.js'
import { getRenewal, renewBook, returnBook } from '../../services/borrowingService.js'
import { formatCurrency } from '../../utils/currency.js'
import { formatDate, formatDueDate } from '../../utils/date.js'
import { handleTableKeyDown } from '../../utils/keyboard.js'

function dueNote(transaction) {
  if (transaction.returnDate || !transaction.dueDate) return ''
  if (transaction.isOverdue) {
    const days = transaction.overdueDays
    return `${days} day${days === 1 ? '' : 's'} overdue`
  }
  const left = transaction.daysRemaining
  if (left === 0) return 'Due today'
  return left > 0 ? `${left} day${left === 1 ? '' : 's'} left` : ''
}

// "Renewals 1/2", for loans that are still out.
function renewalNote(transaction) {
  if (transaction.returnDate || !transaction.dueDate || !(transaction.maxRenewals > 0)) return ''
  return `Renewals ${transaction.renewalCount ?? 0}/${transaction.maxRenewals}`
}

function fineNote(transaction) {
  if (!(transaction.currentFine > 0)) return ''
  if (transaction.isOverdue) return 'so far'
  return Number(transaction.outstandingFine) > 0 ? 'unpaid' : 'paid'
}

// Table of borrow transactions. When `onChanged` is given, active loans get a
// Return action (the API restricts Members to their own transactions).
export function TransactionTable({ transactions, onChanged, showMember = false, onPreviewBook }) {
  const toast = useToast()
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)
  // The renewal dialog: { transaction, info, loading, error }
  const [renewal, setRenewal] = useState(null)

  // Asks the API what renewing would do (it also checks the waiting list), then shows the dialog.
  async function openRenewal(transaction) {
    setRenewal({ transaction, info: null, loading: true, error: '' })
    try {
      const info = await getRenewal(transaction.transactionId)
      setRenewal({ transaction, info, loading: false, error: '' })
    } catch (error) {
      setRenewal({ transaction, info: null, loading: false, error: getApiErrorMessage(error, 'Could not check whether this book can be renewed.') })
    }
  }

  const handleRenew = useSingleFlight(async () => {
    if (!renewal?.info?.canRenew) return
    setBusy(true)
    try {
      const result = await renewBook(renewal.transaction.transactionId)
      toast.success(`"${renewal.transaction.book?.title ?? 'Book'}" renewed. New due date: ${formatDueDate(result.newDueDate)}.`)
      setRenewal(null)
      onChanged?.()
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'The book could not be renewed.'))
      setRenewal(null)
      onChanged?.() // the loan may have changed (renewed or returned elsewhere): show the real state
    } finally {
      setBusy(false)
    }
  })

  const handleReturn = useSingleFlight(async () => {
    setBusy(true)
    try {
      const result = await returnBook(pending.transactionId)
      const fine = Number(result?.transaction?.fineAmount) || 0
      toast.success(
        fine > 0
          ? `"${pending.book?.title ?? 'Book'}" returned. Late fine: ${formatCurrency(fine)}.`
          : `"${pending.book?.title ?? 'Book'}" returned.`,
      )
      setPending(null)
      onChanged?.()
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'The book could not be returned.'))
      setPending(null)
    } finally {
      setBusy(false)
    }
  })

  return (
    <>
      <div className="table-wrap">
        <table className="data-table" aria-label="Borrowing transactions" onKeyDown={handleTableKeyDown}>
          <thead>
            <tr>
              <th>Book</th>
              {showMember && <th>Member</th>}
              <th>Borrowed</th>
              <th>Due</th>
              <th>Returned</th>
              <th>Status</th>
              <th>Fine</th>
              {onChanged && <th aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {transactions.map((transaction) => (
              <tr key={transaction.transactionId}>
                <td data-label="Book">
                  {onPreviewBook && transaction.book ? (
                    <button
                      className="book-title-button"
                      type="button"
                      onClick={() => onPreviewBook(transaction.book)}
                      aria-label={`View book details for ${transaction.book.title}`}
                    >
                      <strong>{transaction.book.title}</strong>
                      <span>View book details</span>
                    </button>
                  ) : (
                    <strong>{transaction.book?.title ?? `Book #${transaction.bookId}`}</strong>
                  )}
                  {transaction.book?.author?.authorName && (
                    <span className="cell-sub">{transaction.book.author.authorName}</span>
                  )}
                </td>
                {showMember && (
                  <td data-label="Member">
                    {transaction.member?.fullName ?? `Member #${transaction.memberId}`}
                  </td>
                )}
                <td data-label="Borrowed">{formatDate(transaction.borrowDate)}</td>
                <td data-label="Due">
                  {formatDueDate(transaction.dueDate)}
                  {dueNote(transaction) && (
                    <span className={`cell-sub${transaction.isOverdue ? ' cell-overdue' : ''}`}>
                      {dueNote(transaction)}
                    </span>
                  )}
                  {renewalNote(transaction) && <span className="cell-sub">{renewalNote(transaction)}</span>}
                </td>
                <td data-label="Returned">{formatDate(transaction.returnDate)}</td>
                <td data-label="Status">
                  <StatusBadge status={transaction.displayStatus ?? transaction.status} />
                </td>
                <td data-label="Fine">
                  {/* Always an amount, including ₹0.00; calculated by the API. */}
                  <span className={transaction.isOverdue && transaction.currentFine > 0 ? 'cell-overdue' : undefined}>
                    {formatCurrency(transaction.currentFine ?? transaction.fineAmount)}
                  </span>
                  {fineNote(transaction) && <span className="cell-sub">{fineNote(transaction)}</span>}
                </td>
                {onChanged && (
                  <td className="row-actions">
                    {transaction.status !== 'Returned' && transaction.maxRenewals > 0 && (
                      <button
                        className="secondary-button small"
                        type="button"
                        onClick={() => openRenewal(transaction)}
                        title={transaction.canRenew ? 'Renew this loan' : transaction.renewalBlockedReason ?? undefined}
                      >
                        Renew
                      </button>
                    )}
                    {transaction.status !== 'Returned' && (
                      <button
                        className="secondary-button small"
                        type="button"
                        onClick={() => setPending(transaction)}
                      >
                        Return
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {renewal && (
        <Modal title="Renew this book?" onClose={() => !busy && setRenewal(null)} busy={busy}>
          <p className="modal-text">
            <strong>{renewal.transaction.book?.title ?? 'This book'}</strong>
          </p>
          {renewal.loading && <p className="modal-text">Checking…</p>}
          {renewal.error && <p className="form-error" role="alert">{renewal.error}</p>}
          {renewal.info && (
            <>
              <dl className="renew-facts">
                <div><dt>Current due date</dt><dd>{formatDueDate(renewal.info.currentDueDate)}</dd></div>
                {renewal.info.canRenew && <div><dt>New due date</dt><dd>{formatDueDate(renewal.info.newDueDate)}</dd></div>}
                <div><dt>Renewals used</dt><dd>{renewal.info.renewalCount}/{renewal.info.maxRenewals}</dd></div>
                {renewal.info.isOverdue && (
                  <div>
                    <dt>Overdue</dt>
                    <dd className="cell-overdue">{renewal.info.overdueDays} day{renewal.info.overdueDays === 1 ? '' : 's'}</dd>
                  </div>
                )}
                {Number(renewal.info.outstandingFine) > 0 && (
                  <div><dt>Fine so far</dt><dd className="cell-overdue">{formatCurrency(renewal.info.outstandingFine)}</dd></div>
                )}
              </dl>
              {Number(renewal.info.outstandingFine) > 0 && (
                <p className="modal-text">Renewing does not clear this fine; it stays on the loan until it is paid.</p>
              )}
              {!renewal.info.canRenew && <p className="form-error" role="alert">{renewal.info.blockedReason}</p>}
            </>
          )}
          <div className="modal-actions">
            <button className="secondary-button" type="button" onClick={() => setRenewal(null)} disabled={busy}>
              {renewal.info?.canRenew ? 'Cancel' : 'Close'}
            </button>
            {renewal.info?.canRenew && (
              <button className="primary-button" type="button" onClick={handleRenew} disabled={busy}>
                {busy ? 'Renewing...' : 'Renew book'}
              </button>
            )}
          </div>
        </Modal>
      )}
      {pending && (
        <ConfirmDialog
          title="Return this book?"
          message={
            `Mark "${pending.book?.title ?? 'this book'}" as returned. This will restore one copy to available inventory.` +
            (pending.isOverdue && pending.currentFine > 0
              ? ` It is ${pending.overdueDays} day${pending.overdueDays === 1 ? '' : 's'} overdue, so a late fine of ${formatCurrency(pending.currentFine)} will be recorded.`
              : '')
          }
          confirmLabel="Return book"
          busy={busy}
          onConfirm={handleReturn}
          onCancel={() => setPending(null)}
        />
      )}
    </>
  )
}
