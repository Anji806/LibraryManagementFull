
using System.Security.Claims;
using LibraryManagement.Repositories.Interfaces;
using LibraryManagement.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class BorrowTransactionsController : ControllerBase
{
    private readonly IBorrowService _borrowService;
    private readonly IBorrowTransactionRepository _borrowRepository;

    public BorrowTransactionsController(
        IBorrowService borrowService,
        IBorrowTransactionRepository borrowRepository)
    {
        _borrowService = borrowService;
        _borrowRepository = borrowRepository;
    }

    private int? CurrentUserId =>
        int.TryParse(
            User.FindFirstValue(ClaimTypes.NameIdentifier),
            out var id) ? id : null;

    // POST: api/borrowtransactions/borrow
    [HttpPost("borrow")]
    [Authorize(Roles = "Admin,Librarian,Member")]
    public async Task<IActionResult> BorrowBook(
        int bookId,
        int memberId)
    {
        if (User.IsInRole("Member") && memberId != CurrentUserId)
        {
            return Forbid();
        }

        var transaction =
            await _borrowService.BorrowAsync(
                bookId,
                memberId);

        return Ok(new
        {
            message = "Book borrowed successfully.",
            transaction
        });
    }

    // PUT: api/borrowtransactions/return/1
    [HttpPut("return/{transactionId:int}")]
    [Authorize(Roles = "Admin,Librarian,Member")]
    public async Task<IActionResult> ReturnBook(
        int transactionId)
    {
        if (User.IsInRole("Member"))
        {
            var existing =
                await _borrowRepository.GetByIdAsync(transactionId);

            if (existing != null && existing.MemberId != CurrentUserId)
            {
                return Forbid();
            }
        }

        var transaction =
            await _borrowService.ReturnAsync(
                transactionId);

        return Ok(new
        {
            message = "Book returned successfully.",
            transaction
        });
    }

    // A Member may only touch their own loans; staff may act for anyone (as with return).
    private async Task<bool> IsOtherMembersLoanAsync(int transactionId)
    {
        if (!User.IsInRole("Member")) return false;

        var existing = await _borrowRepository.GetByIdAsync(transactionId);
        return existing != null && existing.MemberId != CurrentUserId;
    }

    // GET: api/borrowtransactions/1/renewal
    // What renewing would do: the current and the new due date, the renewals used, the fine so far, or why it is not allowed.
    [HttpGet("{transactionId:int}/renewal")]
    [Authorize(Roles = "Admin,Librarian,Member")]
    public async Task<IActionResult> GetRenewal(int transactionId)
    {
        if (await IsOtherMembersLoanAsync(transactionId)) return Forbid();

        var (transaction, renewal) = await _borrowService.GetRenewalAsync(transactionId);

        return Ok(ToRenewalResponse(transaction, renewal));
    }

    // POST: api/borrowtransactions/1/renew
    [HttpPost("{transactionId:int}/renew")]
    [Authorize(Roles = "Admin,Librarian,Member")]
    public async Task<IActionResult> RenewBook(int transactionId)
    {
        if (await IsOtherMembersLoanAsync(transactionId)) return Forbid();

        var (transaction, renewal, previousDueDate) = await _borrowService.RenewAsync(transactionId);

        return Ok(new
        {
            message = "Book renewed successfully.",
            previousDueDate,
            newDueDate = transaction.DueDate,
            transaction,
            renewal = ToRenewalResponse(transaction, renewal)
        });
    }

    private static object ToRenewalResponse(Models.BorrowTransaction transaction, Services.RenewalInfo renewal) => new
    {
        transactionId = transaction.TransactionId,
        canRenew = renewal.CanRenew,
        blockedReason = renewal.BlockedReason,
        renewalCount = renewal.RenewalCount,
        maxRenewals = renewal.MaxRenewals,
        currentDueDate = renewal.CurrentDueDate,
        newDueDate = renewal.NextDueDate,
        isOverdue = transaction.IsOverdue,
        overdueDays = transaction.OverdueDays,
        currentFine = transaction.CurrentFine,
        outstandingFine = transaction.OutstandingFine
    };
}