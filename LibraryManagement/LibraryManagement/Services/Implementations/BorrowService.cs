using LibraryManagement.Exceptions;
using LibraryManagement.Models;
using LibraryManagement.Repositories.Interfaces;
using LibraryManagement.Services.Interfaces;
using LibraryManagement.Services;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Services.Implementations;

public class BorrowService : IBorrowService
{
    private readonly IBookRepository _bookRepository;
    private readonly IUserRepository _userRepository;
    private readonly IBorrowTransactionRepository
        _borrowRepository;
    private readonly BorrowingPolicy _policy;
    private readonly IAvailabilityService _availability;

    public BorrowService(
        IBookRepository bookRepository,
        IUserRepository userRepository,
        IBorrowTransactionRepository borrowRepository,
        BorrowingPolicy policy,
        IAvailabilityService availability)
    {
        _policy = policy;
        _availability = availability;
        _bookRepository = bookRepository;
        _userRepository = userRepository;
        _borrowRepository = borrowRepository;
    }

    public async Task<BorrowTransaction> BorrowAsync(
        int bookId,
        int memberId)
    {
        // 1. Check book
        var book =
            await _bookRepository.GetByIdAsync(bookId);

        if (book == null)
        {
            throw new NotFoundException(
                "Book not found.");
        }

        // 2. Check member
        var member =
            await _userRepository.GetByIdAsync(memberId);

        if (member == null)
        {
            throw new NotFoundException(
                "Member not found.");
        }

        if (!member.IsActive)
        {
            throw new BusinessRuleException(
                "Member account is inactive.");
        }

        if (member.Role != "Member")
        {
            throw new BusinessRuleException(
                "Only members can borrow books.");
        }

        // 3. Check available copies
        if (book.AvailableCopies <= 0)
        {
            throw new BusinessRuleException(
                "No available copies of this book.");
        }

        // 4. Check duplicate active borrowing
        var existingBorrow =
            await _borrowRepository
                .GetActiveBorrowingAsync(
                    bookId,
                    memberId);

        if (existingBorrow != null)
        {
            throw new BusinessRuleException(
                "This member has already borrowed this book.");
        }

        // 5. Decrease available copies
        book.AvailableCopies--;

        _bookRepository.Update(book);

        // 6. Create transaction
        // Dates are set here, on the server; the client cannot supply them.
        var borrowedAt = DateTime.UtcNow;

        var transaction = new BorrowTransaction
        {
            BookId = bookId,
            MemberId = memberId,
            BorrowDate = borrowedAt,
            DueDate = _policy.ComputeDueDate(borrowedAt),
            ReturnDate = null,
            Status = "Borrowed"
        };

        await _borrowRepository.AddAsync(transaction);

        // 7. Save changes
        await _borrowRepository.SaveChangesAsync();

        // The member got the book, so any "tell me when available" request is done.
        // Never lets a notification problem undo or fail a completed borrow.
        try { await _availability.MarkFulfilledAsync(memberId, bookId); }
        catch (Exception) { /* informational only */ }

        _policy.Apply(transaction, DateTime.UtcNow);

        return transaction;
    }
    

    public async Task<BorrowTransaction> ReturnAsync(
        int transactionId)
    {
        // 1. Find transaction
        var transaction =
            await _borrowRepository
                .GetByIdAsync(transactionId);

        if (transaction == null)
        {
            throw new NotFoundException(
                "Borrow transaction not found.");
        }

        // 2. Check already returned
        if (transaction.Status == "Returned" ||
            transaction.ReturnDate.HasValue)
        {
            throw new BusinessRuleException(
                "This book has already been returned.");
        }

        // 3. Find book
        var book =
            await _bookRepository
                .GetByIdAsync(transaction.BookId);

        if (book == null)
        {
            throw new NotFoundException(
                "Book not found.");
        }

        // 4. Mark transaction returned
        transaction.ReturnDate = DateTime.UtcNow;
        transaction.Status = "Returned";

        // Final fine, from the actual return date. Loans that predate due
        // dates have no deadline and therefore no fine.
        // A renewal's carried fine is part of it: renewing never waives a fine.
        transaction.FineAmount = transaction.CarriedFine + (transaction.DueDate is { } dueDate
            ? _policy.CalculateFine(dueDate, transaction.ReturnDate.Value)
            : 0m);

        // 5. Increase available copies
        if (book.AvailableCopies < book.TotalCopies)
        {
            book.AvailableCopies++;
        }

        _borrowRepository.Update(transaction);
        _bookRepository.Update(book);

        // 6. Save
        try
        {
            await _borrowRepository.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            // Returned or renewed by someone else a moment ago.
            throw new BusinessRuleException(
                "This loan was just changed. Please refresh and try again.");
        }

        // A copy is back: let the first people in the queue know. Runs in the
        // background so the return itself is never slowed down or failed by email.
        _availability.NotifyForBookInBackground(book.BookId);

        _policy.Apply(transaction, DateTime.UtcNow);

        return transaction;
    }

    public async Task<(BorrowTransaction Transaction, RenewalInfo Renewal)> GetRenewalAsync(
        int transactionId)
    {
        var transaction = await _borrowRepository.GetByIdAsync(transactionId)
            ?? throw new NotFoundException("Borrow transaction not found.");

        var waiting = await _borrowRepository.HasOtherMembersWaitingAsync(
            transaction.BookId, transaction.MemberId);

        return (transaction, _policy.EvaluateRenewal(transaction, waiting, DateTime.UtcNow));
    }

    public async Task<(BorrowTransaction Transaction, RenewalInfo Renewal, DateTime PreviousDueDate)> RenewAsync(
        int transactionId)
    {
        var (transaction, renewal) = await GetRenewalAsync(transactionId);

        if (!renewal.CanRenew)
        {
            throw new BusinessRuleException(renewal.BlockedReason ?? "This book cannot be renewed.");
        }

        var now = DateTime.UtcNow;
        var previousDue = transaction.DueDate!.Value;

        // Keep the fine that has built up so far: the due date moves, the fine does not disappear.
        transaction.CarriedFine += _policy.CalculateFine(previousDue, now);
        transaction.DueDate = renewal.NextDueDate;
        transaction.RenewalCount++;
        transaction.LastRenewedAt = now;

        _borrowRepository.Update(transaction);

        try
        {
            // The UPDATE only matches while the loan is still in the state we read (same renewal count and status),
            // so a duplicate or simultaneous request, or a return in between, cannot also succeed.
            await _borrowRepository.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new BusinessRuleException(
                "This loan was just renewed or returned. Please refresh and check its due date.");
        }

        _policy.Apply(transaction, now);

        return (
            transaction,
            _policy.EvaluateRenewal(transaction, otherMembersWaiting: false, now),
            previousDue);
    }
}