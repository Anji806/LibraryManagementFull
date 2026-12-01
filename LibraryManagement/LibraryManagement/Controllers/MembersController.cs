using System.Security.Claims;
using LibraryManagement.Data;
using LibraryManagement.Repositories.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class MembersController : ControllerBase
{
    private readonly IBorrowTransactionRepository
        _borrowRepository;
    private readonly ApplicationDbContext _db;

    public MembersController(
        IBorrowTransactionRepository borrowRepository,
        ApplicationDbContext db)
    {
        _borrowRepository = borrowRepository;
        _db = db;
    }

    private bool IsOtherMember(int memberId) =>
        User.IsInRole("Member") &&
        User.FindFirstValue(ClaimTypes.NameIdentifier) !=
            memberId.ToString();

    // GET: api/members
    // The active members, by name, so staff can pick one to lend to or look up. (GET api/users lists every account
    // but is Admin only; a Librarian needs this.) Only what is needed to choose a member is returned.
    [HttpGet]
    [Authorize(Roles = "Admin,Librarian")]
    public async Task<IActionResult> GetActiveMembers()
    {
        var members = await _db.Users
            .AsNoTracking()
            .Where(user => user.Role == "Member" && user.IsActive)
            .OrderBy(user => user.FullName)
            .ThenBy(user => user.UserId)
            .Select(user => new { user.UserId, user.FullName, user.Email })
            .ToListAsync();

        return Ok(members);
    }

    // GET: api/members/1/borrowed-books
    [HttpGet("{memberId:int}/borrowed-books")]
    [Authorize(Roles = "Admin,Librarian,Member")]
    public async Task<IActionResult> GetBorrowedBooks(
        int memberId)
    {
        if (IsOtherMember(memberId))
        {
            return Forbid();
        }

        var transactions =
            await _borrowRepository
                .GetActiveBorrowingsByMemberAsync(memberId);

        return Ok(transactions);
    }

    // GET: api/members/1/borrow-history
    [HttpGet("{memberId:int}/borrow-history")]
    [Authorize(Roles = "Admin,Librarian,Member")]
    public async Task<IActionResult> GetBorrowHistory(
        int memberId)
    {
        if (IsOtherMember(memberId))
        {
            return Forbid();
        }

        var transactions =
            await _borrowRepository
                .GetBorrowHistoryByMemberAsync(memberId);

        return Ok(transactions);
    }
}