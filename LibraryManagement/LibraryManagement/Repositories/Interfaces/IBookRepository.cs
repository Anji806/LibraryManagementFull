using LibraryManagement.Models;

namespace LibraryManagement.Repositories.Interfaces;

public interface IBookRepository
{
    Task<List<Book>> GetAllAsync();

    // One page of books (ordered by BookId). `search` has the same rules as the
    // catalog search: every space-separated term must match the title, author,
    // any category, published year or ISBN.
    Task<(List<Book> Items, int TotalCount)> GetPageAsync(
        string? search, bool availableOnly, int? authorId, int? categoryId,
        string? sort, int page, int pageSize);

    Task<Book?> GetByIdAsync(int id);

    Task<List<Book>> SearchAsync(string title);

    Task AddAsync(Book book);

    void Update(Book book);

    void Delete(Book book);

    Task<bool> HasBorrowHistoryAsync(int bookId);

    Task<bool> ExistsAsync(int bookId);

    Task SaveChangesAsync();
}