using LibraryManagement.Data;
using LibraryManagement.Models;
using LibraryManagement.Repositories.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Repositories.Implementations;

public class BookRepository : IBookRepository
{
    private const string BookCategoriesTable = "BookCategories";

    private readonly ApplicationDbContext _context;

    // Books whose primary category must be present in BookCategories when
    // the changes are saved.
    private readonly List<Book> _booksToLink = new();

    public BookRepository(ApplicationDbContext context)
    {
        _context = context;
    }

    private IQueryable<Book> BooksWithRelations()
        => _context.Books
            .Include(book => book.Author)
            .Include(book => book.Category);

    public async Task<List<Book>> GetAllAsync()
    {
        var books = await BooksWithRelations()
            .AsNoTracking()
            .OrderBy(book => book.BookId)
            .ToListAsync();

        await _context.PopulateCategoryNamesAsync(books);

        return books;
    }

    public async Task<(List<Book> Items, int TotalCount)> GetPageAsync(
        string? search, bool availableOnly, IReadOnlyCollection<int>? authorIds, IReadOnlyCollection<int>? categoryIds,
        string? sort, int page, int pageSize)
    {
        var query = BooksWithRelations().AsNoTracking();

        if (authorIds is { Count: > 0 })
        {
            var wantedAuthors = authorIds.ToList();
            query = query.Where(book => wantedAuthors.Contains(book.AuthorId));
        }

        if (categoryIds is { Count: > 0 })
        {
            var wantedCategories = categoryIds.ToList();
            var links = _context.Set<Dictionary<string, object>>(BookCategoriesTable);

            query = query.Where(book =>
                wantedCategories.Contains(book.CategoryId) ||
                links.Any(link =>
                    EF.Property<int>(link, "BookId") == book.BookId &&
                    wantedCategories.Contains(EF.Property<int>(link, "CategoryId"))));
        }

        if (availableOnly)
        {
            query = query.Where(book => book.AvailableCopies > 0);
        }

        var terms = (search ?? string.Empty)
            .ToLower()
            .Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);

        var categoryLinks = _context.Set<Dictionary<string, object>>(
            BookCategoriesTable);

        foreach (var term in terms)
        {
            var current = term;

            query = query.Where(book =>
                book.Title.ToLower().Contains(current) ||
                book.Author.AuthorName.ToLower().Contains(current) ||
                book.Category.CategoryName.ToLower().Contains(current) ||
                book.ISBN.ToLower().Contains(current) ||
                book.PublishedYear.ToString().Contains(current) ||
                categoryLinks.Any(link =>
                    EF.Property<int>(link, "BookId") == book.BookId &&
                    _context.Categories.Any(category =>
                        category.CategoryId == EF.Property<int>(link, "CategoryId") &&
                        category.CategoryName.ToLower().Contains(current))));
        }

        var total = await query.CountAsync();

        // "newest" = most recently added first, "title" = A-Z; anything else keeps the BookId order.
        // BookId is the tie-breaker so pages stay stable.
        var ordered = sort?.ToLowerInvariant() switch
        {
            "newest" => query.OrderByDescending(book => book.BookId),
            "title" => query.OrderBy(book => book.Title).ThenBy(book => book.BookId),
            _ => query.OrderBy(book => book.BookId)
        };

        var books = await ordered
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        await _context.PopulateCategoryNamesAsync(books);

        return (books, total);
    }

    // Tracked: callers modify, borrow against or delete the book.
    public async Task<Book?> GetByIdAsync(int id)
    {
        var book = await BooksWithRelations()
            .FirstOrDefaultAsync(book => book.BookId == id);

        if (book != null)
        {
            await _context.PopulateCategoryNamesAsync([book]);
        }

        return book;
    }

    // Case-insensitive "contains" on the title.
    public async Task<List<Book>> SearchAsync(string title)
    {
        var term = title.ToLower();

        var books = await BooksWithRelations()
            .AsNoTracking()
            .Where(book => book.Title.ToLower().Contains(term))
            .OrderBy(book => book.BookId)
            .ToListAsync();

        await _context.PopulateCategoryNamesAsync(books);

        return books;
    }

    public async Task AddAsync(Book book)
    {
        await _context.Books.AddAsync(book);
        _booksToLink.Add(book);
    }

    public void Update(Book book)
    {
        _context.MarkModifiedIfDetached(book);
        _booksToLink.Add(book);
    }

    public void Delete(Book book)
    {
        // BookCategories rows go with the book (ON DELETE CASCADE).
        _context.Books.Remove(book);
    }

    public async Task<bool> HasBorrowHistoryAsync(int bookId)
    {
        return await _context.BorrowTransactions
            .AnyAsync(t => t.BookId == bookId);
    }

    public async Task<bool> ExistsAsync(int bookId)
    {
        return await _context.Books.AnyAsync(book => book.BookId == bookId);
    }

    public async Task SaveChangesAsync()
    {
        var booksToLink = _booksToLink.ToList();
        _booksToLink.Clear();

        if (booksToLink.Count == 0)
        {
            await _context.SaveChangesAsync();
            return;
        }

        // The book row and its BookCategories link are saved together.
        var strategy = _context.Database.CreateExecutionStrategy();

        await strategy.ExecuteAsync(async () =>
        {
            await using var transaction =
                await _context.Database.BeginTransactionAsync();

            // Needed first so a new book has its generated BookId.
            await _context.SaveChangesAsync();

            var links = _context.Set<Dictionary<string, object>>(
                BookCategoriesTable);

            foreach (var book in booksToLink)
            {
                var linked = await links.AnyAsync(link =>
                    EF.Property<int>(link, "BookId") == book.BookId &&
                    EF.Property<int>(link, "CategoryId") == book.CategoryId);

                if (!linked)
                {
                    links.Add(new Dictionary<string, object>
                    {
                        ["BookId"] = book.BookId,
                        ["CategoryId"] = book.CategoryId
                    });
                }
            }

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();
        });
    }
}
