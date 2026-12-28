using System.Text.Json;
using LibraryManagement.Models;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Data;

/// <summary>
/// Adds the books listed in Data/library-books.json that the database does not
/// have yet (matched by ISBN, ignoring case). Books already in the database are
/// never changed, so edits and loans made in the app are kept. Idempotent.
/// Runs on startup when Database:ImportBooksOnStartup is true. A listed book
/// that is deleted in the app comes back on the next start: remove it here too.
/// </summary>
public static class LibraryBooksImport
{
    public const string RelativePath = "Data/library-books.json";

    private sealed record Entry(
        string Title, string Isbn, string Author, string Category, int TotalCopies, int PublishedYear,
        string? PreviewIntroduction, string? PreviewTheme, string? PreviewAbstract,
        string? PreviewMotto, string? PreviewWhyRead, string? CoverUrl);

    public static async Task<int> RunAsync(ApplicationDbContext db, string path)
    {
        await using var file = File.OpenRead(path);
        var entries = await JsonSerializer.DeserializeAsync<List<Entry>>(file, JsonSerializerOptions.Web) ?? [];

        var known = (await db.Books.Select(b => b.ISBN).ToListAsync())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var authors = (await db.Authors.OrderBy(a => a.AuthorId).ToListAsync())
            .DistinctBy(a => a.AuthorName).ToDictionary(a => a.AuthorName);
        var categories = (await db.Categories.OrderBy(c => c.CategoryId).ToListAsync())
            .DistinctBy(c => c.CategoryName).ToDictionary(c => c.CategoryName);
        var added = 0;

        foreach (var entry in entries)
        {
            if (!known.Add(entry.Isbn)) continue;

            if (!authors.TryGetValue(entry.Author, out var author))
                authors[entry.Author] = author = new Author { AuthorName = entry.Author };
            if (!categories.TryGetValue(entry.Category, out var category))
                categories[entry.Category] = category = new Category { CategoryName = entry.Category };

            db.Books.Add(new Book
            {
                Title = entry.Title,
                ISBN = entry.Isbn,
                Author = author,
                Category = category,
                TotalCopies = entry.TotalCopies,
                AvailableCopies = entry.TotalCopies,
                PublishedYear = entry.PublishedYear,
                PreviewIntroduction = entry.PreviewIntroduction,
                PreviewTheme = entry.PreviewTheme,
                PreviewAbstract = entry.PreviewAbstract,
                PreviewMotto = entry.PreviewMotto,
                PreviewWhyRead = entry.PreviewWhyRead,
                CoverUrl = entry.CoverUrl
            });
            added++;
        }

        // One SaveChanges is one transaction: either every missing book is added or none.
        if (added > 0) await db.SaveChangesAsync();
        return added;
    }
}
