using LibraryManagement.Data;
using LibraryManagement.DTOs.Books;
using LibraryManagement.Models;
using LibraryManagement.Repositories.Interfaces;
using LibraryManagement.Services.BookFiles;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Admin,Librarian,Member")]
public class BooksController : ControllerBase
{
  
    private const int MaxPageSize = 100;

    private readonly IBookRepository _bookRepository;
    private readonly IBorrowTransactionRepository _borrowRepository;
    private readonly ApplicationDbContext _db;
    private readonly IBookFileStorage _bookFiles;

    public BooksController(
        IBookRepository bookRepository,
        IBorrowTransactionRepository borrowRepository,
        ApplicationDbContext db,
        IBookFileStorage bookFiles)
    {
        _bookRepository = bookRepository;
        _borrowRepository = borrowRepository;
        _db = db;
        _bookFiles = bookFiles;
    }
    // GET: api/books
    [HttpGet]
    public async Task<IActionResult> GetBooks()
    {
        var books = await _bookRepository.GetAllAsync();

        var result = books.Select(book => new BookResponseDto
        {
            BookId = book.BookId,
            Title = book.Title,
            ISBN = book.ISBN,
            AuthorId = book.AuthorId,
            AuthorName = book.Author.AuthorName,
            CategoryId = book.CategoryId,
            CategoryName = book.CategoryNames ?? book.Category.CategoryName,
            TotalCopies = book.TotalCopies,
            AvailableCopies = book.AvailableCopies,
            PublishedYear = book.PublishedYear,
            PreviewIntroduction = book.PreviewIntroduction,
            PreviewTheme = book.PreviewTheme,
            PreviewAbstract = book.PreviewAbstract,
            PreviewMotto = book.PreviewMotto,
            PreviewWhyRead = book.PreviewWhyRead,
            CoverUrl = book.CoverUrl
        });

        return Ok(result);
    }

    // GET: api/books/stats   (library totals for the Overview screens, without sending every book)
    [HttpGet("stats")]
    public async Task<IActionResult> GetStats()
    {
        var totalTitles = await _db.Books.CountAsync();
        var totalCopies = await _db.Books.SumAsync(book => book.TotalCopies);
        var availableCopies = await _db.Books.SumAsync(book => book.AvailableCopies);

        return Ok(new BookStatsDto
        {
            TotalTitles = totalTitles,
            TotalCopies = totalCopies,
            AvailableCopies = availableCopies,
            BorrowedCopies = Math.Max(0, totalCopies - availableCopies)
        });
    }

    // GET: api/books/paged?page=1&pageSize=20&search=dotnet&availableOnly=false
    //      &authorIds=1&authorIds=2&categoryIds=3   (any of the authors AND any of the categories)
    // authorId / categoryId (a single value) still work.
    [HttpGet("paged")]
    public async Task<IActionResult> GetBooksPage(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? search = null,
        [FromQuery] bool availableOnly = false,
        [FromQuery] int? authorId = null,
        [FromQuery] int? categoryId = null,
        [FromQuery] List<int>? authorIds = null,
        [FromQuery] List<int>? categoryIds = null,
        [FromQuery] string? sort = null)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);

        var (books, total) = await _bookRepository.GetPageAsync(
            search, availableOnly,
            Merge(authorIds, authorId), Merge(categoryIds, categoryId),
            sort, page, pageSize);

        return Ok(new PagedBooksResponseDto
        {
            Items = books.Select(book => new BookResponseDto
            {
                BookId = book.BookId,
                Title = book.Title,
                ISBN = book.ISBN,
                AuthorId = book.AuthorId,
                AuthorName = book.Author.AuthorName,
                CategoryId = book.CategoryId,
                CategoryName = book.CategoryNames ?? book.Category.CategoryName,
                TotalCopies = book.TotalCopies,
                AvailableCopies = book.AvailableCopies,
                PublishedYear = book.PublishedYear,
                PreviewIntroduction = book.PreviewIntroduction,
                PreviewTheme = book.PreviewTheme,
                PreviewAbstract = book.PreviewAbstract,
                PreviewMotto = book.PreviewMotto,
                PreviewWhyRead = book.PreviewWhyRead,
                CoverUrl = book.CoverUrl
            }).ToList(),
            Page = page,
            PageSize = pageSize,
            TotalCount = total,
            HasMore = (long)page * pageSize < total
        });
    }

    // The list of ids plus the single legacy id, without duplicates.
    private static List<int> Merge(List<int>? ids, int? single)
        => (ids ?? new List<int>()).Concat(single is { } one ? new[] { one } : Array.Empty<int>()).Distinct().ToList();

    // GET: api/books/1
    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetBook(int id)
    {
        var book = await _bookRepository.GetByIdAsync(id);

        if (book==null) //
        {
            return NotFound(new
            {
                message = "The Book  You Searching was not found."
            });
        }


        //this is to map the book entity to the BookResponseDto
        var result = new BookResponseDto
        {
            BookId=book.BookId,
            Title=book.Title,
            ISBN=book.ISBN,
            AuthorId=book.AuthorId,
            AuthorName = book.Author.AuthorName,
            CategoryId = book.CategoryId,
            CategoryName = book.CategoryNames ?? book.Category.CategoryName,
            TotalCopies = book.TotalCopies,
            AvailableCopies = book.AvailableCopies,
            PublishedYear = book.PublishedYear,
            PreviewIntroduction = book.PreviewIntroduction,
            PreviewTheme = book.PreviewTheme,
            PreviewAbstract = book.PreviewAbstract,
            PreviewMotto = book.PreviewMotto,
            PreviewWhyRead = book.PreviewWhyRead,
            CoverUrl = book.CoverUrl
        };

        return Ok(result);
    }
    // GET: api/books/1/borrow-history
    [HttpGet("{bookId:int}/borrow-history")]
    [Authorize(Roles = "Admin,Librarian")]
    public async Task<IActionResult> GetBorrowHistory(
        int bookId)
    {
        var history =
            await _borrowRepository
                .GetBorrowHistoryByBookAsync(bookId);

        return Ok(history);
    }

    // GET: api/books/search?title=dotnet
    [HttpGet("search")]
    public async Task<IActionResult> Search([FromQuery] string title)
    {
        if (string.IsNullOrWhiteSpace(title))
        {
            return BadRequest(new
            {
                message = "Title is required."
            });
        }

        var books = await _bookRepository.SearchAsync(title);

        var result = books.Select(book => new BookResponseDto
        {
            BookId = book.BookId,
            Title = book.Title,
            ISBN = book.ISBN,
            AuthorId = book.AuthorId,
            AuthorName = book.Author.AuthorName,
            CategoryId = book.CategoryId,
            CategoryName = book.CategoryNames ?? book.Category.CategoryName,
            TotalCopies = book.TotalCopies,
            AvailableCopies = book.AvailableCopies,
            PublishedYear = book.PublishedYear,
            PreviewIntroduction = book.PreviewIntroduction,
            PreviewTheme = book.PreviewTheme,
            PreviewAbstract = book.PreviewAbstract,
            PreviewMotto = book.PreviewMotto,
            PreviewWhyRead = book.PreviewWhyRead,
            CoverUrl = book.CoverUrl
        });

        return Ok(result);
    }

    // POST: api/books
    [HttpPost]
    [Authorize(Roles = "Admin,Librarian")]
    public async Task<IActionResult> CreateBook(CreateBookDto dto)
    {
        var book = new Book
        {
            Title = dto.Title,
            ISBN = dto.ISBN,
            AuthorId = dto.AuthorId,
            CategoryId = dto.CategoryId,
            TotalCopies = dto.TotalCopies,
            AvailableCopies = dto.TotalCopies,
            PublishedYear = dto.PublishedYear,
            PreviewIntroduction = dto.PreviewIntroduction,
            PreviewTheme = dto.PreviewTheme,
            PreviewAbstract = dto.PreviewAbstract,
            PreviewMotto = dto.PreviewMotto,
            PreviewWhyRead = dto.PreviewWhyRead,
            CoverUrl = dto.CoverUrl
        };

        await _bookRepository.AddAsync(book);
        await _bookRepository.SaveChangesAsync();

        return CreatedAtAction(
            nameof(GetBook),
            new { id = book.BookId },
            book
        );
    }

    // PUT: api/books/1
    [HttpPut("{id:int}")]
    [Authorize(Roles = "Admin,Librarian")]
    public async Task<IActionResult> UpdateBook(
        int id,
        UpdateBookDto dto)
    {
        var book = await _bookRepository.GetByIdAsync(id);

        if (book == null)
        {
            return NotFound(new
            {
                message = "Book not found."
            });
        }

        int borrowedCopies =
            book.TotalCopies - book.AvailableCopies;

        if (dto.TotalCopies < borrowedCopies)
        {
            return BadRequest(new
            {
                message =
                    $"Total copies cannot be less than currently borrowed copies ({borrowedCopies})."
            });
        }

        book.Title = dto.Title;
        book.AuthorId = dto.AuthorId;
        book.CategoryId = dto.CategoryId;

        book.TotalCopies = dto.TotalCopies;

        book.AvailableCopies =
            dto.TotalCopies - borrowedCopies;

        book.PublishedYear = dto.PublishedYear;
        book.PreviewIntroduction = dto.PreviewIntroduction;
        book.PreviewTheme = dto.PreviewTheme;
        book.PreviewAbstract = dto.PreviewAbstract;
        book.PreviewMotto = dto.PreviewMotto;
        book.PreviewWhyRead = dto.PreviewWhyRead;
        book.CoverUrl = dto.CoverUrl;

        _bookRepository.Update(book);

        await _bookRepository.SaveChangesAsync();

        return Ok(new
        {
            message = "Book updated successfully.",
            book
        });
    }

    // DELETE: api/books/1
    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> DeleteBook(int id)
    {
        var book = await _bookRepository.GetByIdAsync(id);

        if (book == null)
        {
            return NotFound(new
            {
                message = "Book not found."
            });
        }

        bool hasBorrowHistory =
            await _bookRepository.HasBorrowHistoryAsync(id);

        if (hasBorrowHistory)
        {
            return Conflict(new
            {
                message =
                    "This book cannot be deleted because it has borrowing history."
            });
        }

        // The PDF record goes with the book (cascade); remember its file so the bytes can be removed too.
        var storedPdf = await _db.BookFiles.AsNoTracking()
            .Where(f => f.BookId == id)
            .Select(f => f.StoredFileName)
            .FirstOrDefaultAsync();

        try
        {
            _bookRepository.Delete(book);

            await _bookRepository.SaveChangesAsync();

            if (storedPdf != null)
            {
                try { _bookFiles.Delete(storedPdf); } catch { /* an orphan file is harmless */ }
            }
        }
        catch (DbUpdateException)
        {
            // A borrowing may have been created after the check above.
            return Conflict(new
            {
                message =
                    "This book cannot be deleted because it is referenced by other records."
            });
        }

        return NoContent();
    }
}
