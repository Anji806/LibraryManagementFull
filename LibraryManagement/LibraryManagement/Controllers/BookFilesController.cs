using System.Security.Claims;
using System.Security.Cryptography;
using LibraryManagement.Data;
using LibraryManagement.DTOs.Reading;
using LibraryManagement.Models;
using LibraryManagement.Services.BookFiles;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.Net.Http.Headers;
using UglyToad.PdfPig;

namespace LibraryManagement.Controllers;

/// <summary>
/// The complete PDF of a book. Staff upload, replace, disable and remove it; signed-in users read it through
/// the authenticated download below. The file is never reachable by a path, only through these endpoints.
/// </summary>
[ApiController]
[Route("api/books/{bookId:int}/pdf")]
[Authorize(Roles = "Admin,Librarian,Member")]
public class BookFilesController : ControllerBase
{
    // Request-body ceiling for the upload endpoints (the configured size limit is checked separately and may be lower).
    private const long MaxRequestBytes = 110L * 1024 * 1024;

    private readonly ApplicationDbContext _db;
    private readonly IBookFileStorage _storage;
    private readonly BookFileOptions _options;
    private readonly ILogger<BookFilesController> _logger;

    public BookFilesController(
        ApplicationDbContext db,
        IBookFileStorage storage,
        IOptions<BookFileOptions> options,
        ILogger<BookFilesController> logger)
    {
        _db = db;
        _storage = storage;
        _options = options.Value;
        _logger = logger;
    }

    private int? CurrentUserId =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    private bool IsStaff => User.IsInRole("Admin") || User.IsInRole("Librarian");

    // GET: api/books/1/pdf/info
    [HttpGet("info")]
    public async Task<IActionResult> GetInfo(int bookId)
    {
        var file = await _db.BookFiles.AsNoTracking().FirstOrDefaultAsync(f => f.BookId == bookId);

        if (file == null || (!file.IsEnabled && !IsStaff))
        {
            return Ok(new BookFileInfoDto { BookId = bookId, HasPdf = false });
        }

        return Ok(ToInfo(file));
    }

    // GET: api/books/1/pdf   (the PDF itself; supports Range requests)
    [HttpGet]
    public async Task<IActionResult> Download(int bookId)
    {
        var file = await _db.BookFiles.AsNoTracking().FirstOrDefaultAsync(f => f.BookId == bookId);

        if (file == null || (!file.IsEnabled && !IsStaff))
        {
            return NotFound(new { message = "This book has no reading copy yet." });
        }

        if (_options.RequireActiveLoan && User.IsInRole("Member") && !await HasActiveLoanAsync(bookId))
        {
            return StatusCode(StatusCodes.Status403Forbidden,
                new { message = "Borrow this book to read it." });
        }

        if (!_storage.Exists(file.StoredFileName))
        {
            _logger.LogError("Book {BookId} has a file record but {File} is missing from storage.", bookId, file.StoredFileName);
            return NotFound(new { message = "The reading copy is temporarily unavailable." });
        }

        Response.Headers[HeaderNames.CacheControl] = "private, no-cache";
        Response.Headers[HeaderNames.XContentTypeOptions] = "nosniff";

        return File(
            _storage.OpenRead(file.StoredFileName),
            "application/pdf",
            new DateTimeOffset(DateTime.SpecifyKind(file.UpdatedAt, DateTimeKind.Utc)),
            new EntityTagHeaderValue($"\"{file.Sha256}\""),
            enableRangeProcessing: true);
    }

    // POST: api/books/1/pdf   (first upload; 409 if the book already has one)
    [HttpPost]
    [Authorize(Roles = "Admin,Librarian")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    public Task<IActionResult> Upload(int bookId, IFormFile? file, CancellationToken cancellationToken)
        => SaveAsync(bookId, file, replace: false, cancellationToken);

    // PUT: api/books/1/pdf   (replace the existing PDF; 404 if there is none)
    [HttpPut]
    [Authorize(Roles = "Admin,Librarian")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    public Task<IActionResult> Replace(int bookId, IFormFile? file, CancellationToken cancellationToken)
        => SaveAsync(bookId, file, replace: true, cancellationToken);

    // PATCH: api/books/1/pdf   { "isEnabled": false }   (hide the PDF from readers without deleting it)
    [HttpPatch]
    [Authorize(Roles = "Admin,Librarian")]
    public async Task<IActionResult> SetEnabled(int bookId, SetBookFileEnabledDto dto)
    {
        var file = await _db.BookFiles.FirstOrDefaultAsync(f => f.BookId == bookId);
        if (file == null) return NotFound(new { message = "This book has no PDF." });

        file.IsEnabled = dto.IsEnabled;
        file.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        return Ok(ToInfo(file));
    }

    // DELETE: api/books/1/pdf
    [HttpDelete]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Remove(int bookId)
    {
        var file = await _db.BookFiles.FirstOrDefaultAsync(f => f.BookId == bookId);
        if (file == null) return NotFound(new { message = "This book has no PDF." });

        _db.BookFiles.Remove(file);
        await _db.SaveChangesAsync();

        // The row is gone; now remove the bytes (a failure here only leaves an orphan file behind).
        TryDelete(file.StoredFileName);

        return NoContent();
    }

    private async Task<IActionResult> SaveAsync(int bookId, IFormFile? upload, bool replace, CancellationToken cancellationToken)
    {
        if (!await _db.Books.AnyAsync(b => b.BookId == bookId, cancellationToken))
        {
            return NotFound(new { message = "The book was not found." });
        }

        var existing = await _db.BookFiles.FirstOrDefaultAsync(f => f.BookId == bookId, cancellationToken);

        if (!replace && existing != null)
        {
            return Conflict(new { message = "This book already has a PDF. Use replace to upload a new version." });
        }

        if (replace && existing == null)
        {
            return NotFound(new { message = "This book has no PDF to replace. Upload one first." });
        }

        var problem = await ValidateUploadAsync(upload, cancellationToken);
        if (problem != null) return problem;

        // Written under a new generated name first, so a failed upload never touches the current file.
        string storedName;
        await using (var source = upload!.OpenReadStream())
        {
            storedName = await _storage.SaveAsync(source, cancellationToken);
        }

        int pages;
        string sha256;
        try
        {
            await using var saved = _storage.OpenRead(storedName);
            sha256 = Convert.ToHexString(await SHA256.HashDataAsync(saved, cancellationToken)).ToLowerInvariant();
            saved.Position = 0;
            using var document = PdfDocument.Open(saved);
            pages = document.NumberOfPages;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogInformation(ex, "Rejected an upload for book {BookId}: not a readable PDF.", bookId);
            TryDelete(storedName);
            return BadRequest(new { message = "The file is not a valid PDF (or it is password-protected)." });
        }

        if (pages < 1)
        {
            TryDelete(storedName);
            return BadRequest(new { message = "The PDF has no pages." });
        }

        var now = DateTime.UtcNow;
        string? replacedName = null;
        BookFile record;

        if (existing == null)
        {
            record = new BookFile { BookId = bookId, Version = 1, UploadedAt = now, IsEnabled = true };
            _db.BookFiles.Add(record);
        }
        else
        {
            record = existing;
            replacedName = existing.StoredFileName;
            record.Version += 1;
        }

        record.StoredFileName = storedName;
        record.OriginalFileName = SafeFileName(upload.FileName);
        record.SizeBytes = upload.Length;
        record.PageCount = pages;
        record.Sha256 = sha256;
        record.UploadedByUserId = CurrentUserId;
        record.UpdatedAt = now;

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            TryDelete(storedName);
            throw;
        }

        // The new file is committed; only now is the previous one removed.
        if (replacedName != null) TryDelete(replacedName);

        return existing == null
            ? CreatedAtAction(nameof(GetInfo), new { bookId }, ToInfo(record))
            : Ok(ToInfo(record));
    }

    private async Task<IActionResult?> ValidateUploadAsync(IFormFile? upload, CancellationToken cancellationToken)
    {
        if (upload == null || upload.Length == 0)
        {
            return BadRequest(new { message = "Choose a PDF file to upload (form field \"file\")." });
        }

        var maxBytes = Math.Min((long)_options.MaxSizeMegabytes, 100L) * 1024 * 1024;
        if (upload.Length > maxBytes)
        {
            return StatusCode(StatusCodes.Status413PayloadTooLarge,
                new { message = $"The PDF is larger than the {maxBytes / 1024 / 1024} MB limit." });
        }

        if (!string.Equals(Path.GetExtension(upload.FileName), ".pdf", StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { message = "Only .pdf files can be uploaded." });
        }

        var contentType = upload.ContentType ?? string.Empty;
        if (!contentType.Equals("application/pdf", StringComparison.OrdinalIgnoreCase) &&
            !contentType.Equals("application/octet-stream", StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { message = "The file must be a PDF (application/pdf)." });
        }

        // The extension and content type are claims by the sender; the first bytes of a real PDF are "%PDF-".
        var header = new byte[5];
        await using var stream = upload.OpenReadStream();
        var read = await stream.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, cancellationToken);
        if (read < header.Length || header[0] != '%' || header[1] != 'P' || header[2] != 'D' || header[3] != 'F' || header[4] != '-')
        {
            return BadRequest(new { message = "The file is not a valid PDF." });
        }

        return null;
    }

    private async Task<bool> HasActiveLoanAsync(int bookId)
    {
        var userId = CurrentUserId;
        return userId != null && await _db.BorrowTransactions.AnyAsync(t =>
            t.BookId == bookId && t.MemberId == userId && t.Status == "Borrowed");
    }

    private void TryDelete(string storedName)
    {
        try
        {
            _storage.Delete(storedName);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not delete stored file {File}.", storedName);
        }
    }

    private static string SafeFileName(string name)
    {
        var clean = Path.GetFileName(name);
        return clean.Length > 260 ? clean[^260..] : clean;
    }

    private BookFileInfoDto ToInfo(BookFile file) => new()
    {
        BookId = file.BookId,
        HasPdf = true,
        PageCount = file.PageCount,
        SizeBytes = file.SizeBytes,
        Version = file.Version,
        UpdatedAt = file.UpdatedAt,
        IsEnabled = IsStaff ? file.IsEnabled : null,
        OriginalFileName = IsStaff ? file.OriginalFileName : null
    };
}
