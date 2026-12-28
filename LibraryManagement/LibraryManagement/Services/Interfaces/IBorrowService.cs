using LibraryManagement.Models;
using LibraryManagement.Services;

namespace LibraryManagement.Services.Interfaces;

public interface IBorrowService
{
    Task<BorrowTransaction> BorrowAsync(
        int bookId,
        int memberId);

    Task<BorrowTransaction> ReturnAsync(
        int transactionId);

    // What a renewal would do, without doing it.
    Task<(BorrowTransaction Transaction, RenewalInfo Renewal)> GetRenewalAsync(
        int transactionId);

    // Extends the loan by one loan period. Updates the same borrowing record.
    Task<(BorrowTransaction Transaction, RenewalInfo Renewal, DateTime PreviousDueDate)> RenewAsync(
        int transactionId);
}