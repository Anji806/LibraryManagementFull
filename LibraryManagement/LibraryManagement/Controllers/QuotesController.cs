using System.Security.Claims;
using LibraryManagement.Data;
using LibraryManagement.Data.Configurations;
using LibraryManagement.DTOs.Reading;
using LibraryManagement.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Controllers;

/// <summary>The signed-in user's saved quotations. Quotes are short passages (see <see cref="QuoteLimits"/>), private to their owner.</summary>
[ApiController]
[Route("api/quotes")]
[Authorize(Roles = "Admin,Librarian,Member")]
public class QuotesController : ControllerBase
{
    private readonly ApplicationDbContext _db;

    public QuotesController(ApplicationDbContext db)
    {
        _db = db;
    }

    private int? CurrentUserId =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    // GET: api/quotes            (all of mine, newest first)
    // GET: api/quotes?bookId=5   (mine from one book)
    [HttpGet]
    public async Task<IActionResult> GetMine([FromQuery] int? bookId)
    {
        if (CurrentUserId is not { } userId) return Unauthorized();

        var query = Project(userId);
        if (bookId != null) query = query.Where(q => q.BookId == bookId);

        return Ok(await query.OrderByDescending(q => q.CreatedAt).ThenByDescending(q => q.QuoteId).ToListAsync());
    }

    // POST: api/quotes
    [HttpPost]
    public async Task<IActionResult> Create(CreateQuoteDto dto)
    {
        if (CurrentUserId is not { } userId) return Unauthorized();

        var text = Clean(dto.Text);
        if (text.Length == 0) return BadRequest(new { message = "The quotation is empty." });
        if (text.Length > QuoteLimits.TextLength)
        {
            return BadRequest(new { message = $"A quotation can be at most {QuoteLimits.TextLength} characters. Save a shorter passage." });
        }

        var note = CleanNote(dto.Note, out var noteProblem);
        if (noteProblem != null) return BadRequest(new { message = noteProblem });

        if (!await _db.Books.AnyAsync(b => b.BookId == dto.BookId)) return NotFound(new { message = "The book was not found." });

        // A page number past the end of the book's PDF cannot be right (when the PDF is known).
        var pages = await _db.BookFiles.AsNoTracking().Where(f => f.BookId == dto.BookId).Select(f => (int?)f.PageCount).FirstOrDefaultAsync();
        if (dto.PageNumber != null && pages != null && dto.PageNumber > pages)
        {
            return BadRequest(new { message = $"This book has {pages} pages." });
        }

        if (await _db.Quotes.CountAsync(q => q.UserId == userId) >= QuoteLimits.PerUser)
        {
            return BadRequest(new { message = $"You can keep up to {QuoteLimits.PerUser} quotations. Delete some to save more." });
        }

        var now = DateTime.UtcNow;
        var quote = new Quote
        {
            UserId = userId,
            BookId = dto.BookId,
            Text = text,
            PageNumber = dto.PageNumber,
            Note = note,
            CreatedAt = now,
            UpdatedAt = now
        };
        _db.Quotes.Add(quote);
        await _db.SaveChangesAsync();

        var saved = await Project(userId).FirstAsync(q => q.QuoteId == quote.QuoteId);
        return CreatedAtAction(nameof(GetMine), new { bookId = quote.BookId }, saved);
    }

    // PUT: api/quotes/9   { "note": "..." }   (only the personal note can be edited)
    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateNote(int id, UpdateQuoteDto dto)
    {
        if (CurrentUserId is not { } userId) return Unauthorized();

        var note = CleanNote(dto.Note, out var noteProblem);
        if (noteProblem != null) return BadRequest(new { message = noteProblem });

        // Looked up by owner too, so another user's quote id is simply "not found".
        var quote = await _db.Quotes.FirstOrDefaultAsync(q => q.QuoteId == id && q.UserId == userId);
        if (quote == null) return NotFound(new { message = "The quotation was not found." });

        quote.Note = note;
        quote.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        return Ok(await Project(userId).FirstAsync(q => q.QuoteId == id));
    }

    // DELETE: api/quotes/9
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        if (CurrentUserId is not { } userId) return Unauthorized();

        var quote = await _db.Quotes.FirstOrDefaultAsync(q => q.QuoteId == id && q.UserId == userId);
        if (quote == null) return NotFound(new { message = "The quotation was not found." });

        _db.Quotes.Remove(quote);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    private IQueryable<QuoteDto> Project(int userId)
        => from q in _db.Quotes.AsNoTracking()
           where q.UserId == userId
           join b in _db.Books.AsNoTracking() on q.BookId equals b.BookId
           join a in _db.Authors.AsNoTracking() on b.AuthorId equals a.AuthorId
           select new QuoteDto
           {
               QuoteId = q.QuoteId,
               BookId = q.BookId,
               BookTitle = b.Title,
               AuthorName = a.AuthorName,
               CoverUrl = b.CoverUrl,
               Isbn = b.ISBN,
               Text = q.Text,
               PageNumber = q.PageNumber,
               Note = q.Note,
               CreatedAt = q.CreatedAt,
               UpdatedAt = q.UpdatedAt
           };

    // Collapses runs of whitespace (a selection copied from a PDF is full of line breaks).
    private static string Clean(string? value)
        => string.Join(' ', (value ?? string.Empty).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    private static string? CleanNote(string? value, out string? problem)
    {
        problem = null;
        var note = value?.Trim();
        if (string.IsNullOrEmpty(note)) return null;

        if (note.Length > QuoteLimits.NoteLength)
        {
            problem = $"A note can be at most {QuoteLimits.NoteLength} characters.";
            return null;
        }

        return note;
    }
}
