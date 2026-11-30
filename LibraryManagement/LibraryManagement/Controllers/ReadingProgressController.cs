using System.Security.Claims;
using LibraryManagement.Data;
using LibraryManagement.DTOs.Reading;
using LibraryManagement.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Controllers;

/// <summary>The signed-in user's own reading position in each book. A user never sees anyone else's.</summary>
[ApiController]
[Route("api/reading-progress")]
[Authorize(Roles = "Admin,Librarian,Member")]
public class ReadingProgressController : ControllerBase
{
    private readonly ApplicationDbContext _db;

    public ReadingProgressController(ApplicationDbContext db)
    {
        _db = db;
    }

    private int? CurrentUserId =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    // GET: api/reading-progress   (most recently read first)
    [HttpGet]
    public async Task<IActionResult> GetMine()
    {
        if (CurrentUserId is not { } userId) return Unauthorized();

        var rows = await Query(userId).ToListAsync();
        return Ok(rows.Select(ToDto));
    }

    // GET: api/reading-progress/5
    [HttpGet("{bookId:int}")]
    public async Task<IActionResult> GetForBook(int bookId)
    {
        if (CurrentUserId is not { } userId) return Unauthorized();

        var row = await Query(userId, bookId).FirstOrDefaultAsync();
        return row == null ? NotFound(new { message = "You have not started this book." }) : Ok(ToDto(row));
    }

    // PUT: api/reading-progress/5   { "currentPage": 12, "isCompleted": false }
    [HttpPut("{bookId:int}")]
    public async Task<IActionResult> Save(int bookId, UpdateReadingProgressDto dto)
    {
        if (CurrentUserId is not { } userId) return Unauthorized();

        var file = await _db.BookFiles.AsNoTracking()
            .FirstOrDefaultAsync(f => f.BookId == bookId && f.IsEnabled);
        if (file == null) return NotFound(new { message = "This book has no reading copy." });

        // The server knows the real page count, so a stale or wrong client value cannot skew the numbers.
        var total = file.PageCount;
        var page = Math.Clamp(dto.CurrentPage, 1, total);
        var now = DateTime.UtcNow;

        for (var attempt = 0; ; attempt++)
        {
            var row = await _db.ReadingProgress.FirstOrDefaultAsync(p => p.UserId == userId && p.BookId == bookId);
            if (row == null)
            {
                row = new ReadingProgress { UserId = userId, BookId = bookId, StartedAt = now };
                _db.ReadingProgress.Add(row);
            }

            row.CurrentPage = page;
            row.TotalPages = total;
            row.LastReadAt = now;

            if (dto.IsCompleted == true && !row.IsCompleted)
            {
                row.IsCompleted = true;
                row.CompletedAt = now;
            }
            else if (dto.IsCompleted == false)
            {
                row.IsCompleted = false;
                row.CompletedAt = null;
            }

            try
            {
                await _db.SaveChangesAsync();
            }
            catch (DbUpdateException) when (attempt == 0)
            {
                // Two quick saves both tried to create the row; the second now updates it.
                _db.ChangeTracker.Clear();
                continue;
            }

            var saved = await Query(userId, bookId).FirstAsync();
            return Ok(ToDto(saved));
        }
    }

    // DELETE: api/reading-progress/5   (start over / remove from the reading list)
    [HttpDelete("{bookId:int}")]
    public async Task<IActionResult> Reset(int bookId)
    {
        if (CurrentUserId is not { } userId) return Unauthorized();

        var row = await _db.ReadingProgress.FirstOrDefaultAsync(p => p.UserId == userId && p.BookId == bookId);
        if (row == null) return NotFound(new { message = "You have not started this book." });

        _db.ReadingProgress.Remove(row);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    private sealed record Row(ReadingProgress Progress, string Title, string AuthorName, string? CoverUrl, string Isbn, int? FilePages, bool FileEnabled);

    // Filtering and ordering happen before the projection: EF cannot translate them on the projected record.
    private IQueryable<Row> Query(int userId, int? bookId = null)
        => from p in _db.ReadingProgress.AsNoTracking()
           where p.UserId == userId && (bookId == null || p.BookId == bookId)
           orderby p.LastReadAt descending
           join b in _db.Books.AsNoTracking() on p.BookId equals b.BookId
           join a in _db.Authors.AsNoTracking() on b.AuthorId equals a.AuthorId
           join f in _db.BookFiles.AsNoTracking() on p.BookId equals f.BookId into files
           from f in files.DefaultIfEmpty()
           select new Row(p, b.Title, a.AuthorName, b.CoverUrl, b.ISBN, f == null ? null : f.PageCount, f != null && f.IsEnabled);

    private static ReadingProgressDto ToDto(Row row)
    {
        var p = row.Progress;
        // A replaced PDF can have a different length; report against the current one.
        var total = Math.Max(1, row.FilePages ?? p.TotalPages);
        var current = Math.Clamp(p.CurrentPage, 1, total);

        return new ReadingProgressDto
        {
            BookId = p.BookId,
            CurrentPage = current,
            TotalPages = total,
            PagesRemaining = p.IsCompleted ? 0 : total - current,
            ProgressPercent = p.IsCompleted ? 100 : Math.Round(current * 100.0 / total, 1),
            IsCompleted = p.IsCompleted,
            StartedAt = p.StartedAt,
            LastReadAt = p.LastReadAt,
            CompletedAt = p.CompletedAt,
            CanRead = row.FileEnabled,
            Book = new ReadingBookDto { Title = row.Title, AuthorName = row.AuthorName, CoverUrl = row.CoverUrl, Isbn = row.Isbn }
        };
    }
}
