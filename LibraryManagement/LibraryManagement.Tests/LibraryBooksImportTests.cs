using LibraryManagement.Data;
using LibraryManagement.Models;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace LibraryManagement.Tests;

public class LibraryBooksImportTests
{
    [Fact]
    public async Task Adds_only_missing_books_and_can_run_twice()
    {
        using var connection = new SqliteConnection("Data Source=:memory:");
        connection.Open();
        await using var db = new ApplicationDbContext(
            new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlite(connection).Options);
        await db.Database.EnsureCreatedAsync();
        db.Books.Add(new Book
        {
            Title = "Edited title", ISBN = "9780132350884", TotalCopies = 9, AvailableCopies = 4,
            Author = new Author { AuthorName = "Robert C. Martin" },
            Category = new Category { CategoryName = "Programming" }
        });
        await db.SaveChangesAsync();
        var path = Path.Combine(AppContext.BaseDirectory, LibraryBooksImport.RelativePath);

        Assert.Equal(30, await LibraryBooksImport.RunAsync(db, path));
        Assert.Equal(0, await LibraryBooksImport.RunAsync(db, path));

        Assert.Equal(31, await db.Books.CountAsync());
        Assert.Equal(1, await db.Authors.CountAsync(a => a.AuthorName == "Robert C. Martin"));
        var existing = await db.Books.SingleAsync(b => b.ISBN == "9780132350884");
        Assert.Equal(("Edited title", 4), (existing.Title, existing.AvailableCopies));
    }
}
