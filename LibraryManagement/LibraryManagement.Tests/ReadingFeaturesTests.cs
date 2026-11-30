using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using LibraryManagement.Data;
using LibraryManagement.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace LibraryManagement.Tests;

/// <summary>PDF reading copies, per-user reading progress and saved quotations.</summary>
public class ReadingFeaturesTests : IClassFixture<LibraryApiFactory>
{
    private const string Password = "Test@12345";

    private readonly LibraryApiFactory _factory;

    public ReadingFeaturesTests(LibraryApiFactory factory)
    {
        _factory = factory;
    }

    // ---- helpers -------------------------------------------------------------------------------

    private async Task<(HttpClient Client, int UserId)> ClientForAsync(string role)
    {
        var email = $"{role.ToLower()}-{Guid.NewGuid():N}@test.local";
        var client = _factory.CreateClient();

        (await client.PostAsJsonAsync("/api/auth/register",
            new { fullName = role, email, password = Password })).EnsureSuccessStatusCode();

        int userId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var user = await db.Users.SingleAsync(u => u.Email == email);
            if (role != "Member")
            {
                user.Role = role;
                await db.SaveChangesAsync();
            }
            userId = user.UserId;
        }

        var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password = Password });
        login.EnsureSuccessStatusCode();
        var token = (await login.Content.ReadFromJsonAsync<LoginResult>())!.Token;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return (client, userId);
    }

    private async Task<int> SeedBookAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var suffix = Guid.NewGuid().ToString("N");

        var book = new Book
        {
            Title = "Reading " + suffix,
            ISBN = suffix,
            TotalCopies = 1,
            AvailableCopies = 1,
            PublishedYear = 2020,
            Author = new Author { AuthorName = "A " + suffix },
            Category = new Category { CategoryName = "C " + suffix }
        };
        db.Books.Add(book);
        await db.SaveChangesAsync();
        return book.BookId;
    }

    // A small but valid PDF with the given number of blank pages.
    private static byte[] MakePdf(int pages)
    {
        var sb = new StringBuilder("%PDF-1.4\n");
        var offsets = new List<int>();
        void Obj(string body)
        {
            offsets.Add(sb.Length);
            sb.Append($"{offsets.Count} 0 obj\n{body}\nendobj\n");
        }

        Obj("<< /Type /Catalog /Pages 2 0 R >>");
        Obj($"<< /Type /Pages /Kids [{string.Join(' ', Enumerable.Range(0, pages).Select(i => $"{3 + i} 0 R"))}] /Count {pages} >>");
        for (var i = 0; i < pages; i++)
        {
            Obj("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] >>");
        }

        var xref = sb.Length;
        sb.Append($"xref\n0 {offsets.Count + 1}\n0000000000 65535 f \n");
        foreach (var offset in offsets) sb.Append($"{offset:D10} 00000 n \n");
        sb.Append($"trailer\n<< /Size {offsets.Count + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n");
        return Encoding.ASCII.GetBytes(sb.ToString());
    }

    private static MultipartFormDataContent Form(byte[] bytes, string fileName = "book.pdf", string contentType = "application/pdf")
    {
        var file = new ByteArrayContent(bytes);
        file.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        return new MultipartFormDataContent { { file, "file", fileName } };
    }

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response)
        => await response.Content.ReadFromJsonAsync<JsonElement>();

    private async Task<int> BookWithPdfAsync(HttpClient staff, int pages = 4)
    {
        var bookId = await SeedBookAsync();
        var response = await staff.PostAsync($"/api/books/{bookId}/pdf", Form(MakePdf(pages)));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return bookId;
    }

    private sealed record LoginResult(string Token);

    // ---- PDF files -----------------------------------------------------------------------------

    [Fact]
    public async Task Upload_AsMember_IsForbidden_AndAnonymousIsUnauthorized()
    {
        var (member, _) = await ClientForAsync("Member");
        var bookId = await SeedBookAsync();

        Assert.Equal(HttpStatusCode.Forbidden, (await member.PostAsync($"/api/books/{bookId}/pdf", Form(MakePdf(2)))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().PostAsync($"/api/books/{bookId}/pdf", Form(MakePdf(2)))).StatusCode);
    }

    [Fact]
    public async Task Upload_Replace_AndDuplicateRules()
    {
        var (librarian, _) = await ClientForAsync("Librarian");
        var bookId = await SeedBookAsync();

        var created = await librarian.PostAsync($"/api/books/{bookId}/pdf", Form(MakePdf(3)));
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var info = await JsonAsync(created);
        Assert.Equal(3, info.GetProperty("pageCount").GetInt32());
        Assert.Equal(1, info.GetProperty("version").GetInt32());

        // A second first-upload is refused, so a file is never replaced by accident.
        Assert.Equal(HttpStatusCode.Conflict, (await librarian.PostAsync($"/api/books/{bookId}/pdf", Form(MakePdf(2)))).StatusCode);

        var filesBefore = Directory.GetFiles(_factory.BookFilesRoot).Length;
        var replaced = await librarian.PutAsync($"/api/books/{bookId}/pdf", Form(MakePdf(5)));
        Assert.Equal(HttpStatusCode.OK, replaced.StatusCode);
        var replacedInfo = await JsonAsync(replaced);
        Assert.Equal(5, replacedInfo.GetProperty("pageCount").GetInt32());
        Assert.Equal(2, replacedInfo.GetProperty("version").GetInt32());

        // The old bytes are removed once the new version is committed.
        Assert.Equal(filesBefore, Directory.GetFiles(_factory.BookFilesRoot).Length);

        // Replacing when there is nothing to replace is refused too.
        var other = await SeedBookAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await librarian.PutAsync($"/api/books/{other}/pdf", Form(MakePdf(2)))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await librarian.PostAsync("/api/books/999999/pdf", Form(MakePdf(2)))).StatusCode);
    }

    [Fact]
    public async Task Upload_RejectsBadFiles()
    {
        var (librarian, _) = await ClientForAsync("Librarian");
        var bookId = await SeedBookAsync();
        var url = $"/api/books/{bookId}/pdf";

        Assert.Equal(HttpStatusCode.BadRequest,
            (await librarian.PostAsync(url, Form(Encoding.ASCII.GetBytes("just some text, not a pdf")))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await librarian.PostAsync(url, Form(MakePdf(2), fileName: "book.txt"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await librarian.PostAsync(url, Form(MakePdf(2), contentType: "image/png"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await librarian.PostAsync(url, Form([]))).StatusCode);

        // Starts like a PDF but is not one.
        Assert.Equal(HttpStatusCode.BadRequest,
            (await librarian.PostAsync(url, Form(Encoding.ASCII.GetBytes("%PDF-1.4\nthis is broken")))).StatusCode);

        // Over the configured limit (1 MB in the tests).
        var big = MakePdf(2).Concat(new byte[1_200_000]).ToArray();
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, (await librarian.PostAsync(url, Form(big))).StatusCode);

        // Nothing was stored for any of them.
        var info = await JsonAsync(await librarian.GetAsync(url + "/info"));
        Assert.False(info.GetProperty("hasPdf").GetBoolean());
    }

    [Fact]
    public async Task Download_RequiresSignIn_AndSupportsRanges()
    {
        var (librarian, _) = await ClientForAsync("Librarian");
        var (member, _) = await ClientForAsync("Member");
        var bookId = await BookWithPdfAsync(librarian, 3);
        var url = $"/api/books/{bookId}/pdf";

        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().GetAsync(url)).StatusCode);

        var full = await member.GetAsync(url);
        Assert.Equal(HttpStatusCode.OK, full.StatusCode);
        Assert.Equal("application/pdf", full.Content.Headers.ContentType!.MediaType);
        Assert.Equal(MakePdf(3).Length, (await full.Content.ReadAsByteArrayAsync()).Length);
        Assert.Contains("nosniff", full.Headers.GetValues("X-Content-Type-Options"));

        var request = new HttpRequestMessage(HttpMethod.Get, url) { Headers = { Range = new RangeHeaderValue(0, 9) } };
        var part = await member.SendAsync(request);
        Assert.Equal(HttpStatusCode.PartialContent, part.StatusCode);
        Assert.Equal(10, (await part.Content.ReadAsByteArrayAsync()).Length);

        var noBook = await member.GetAsync("/api/books/999999/pdf");
        Assert.Equal(HttpStatusCode.NotFound, noBook.StatusCode);
    }

    [Fact]
    public async Task Disabling_HidesThePdfFromReaders_NotFromStaff()
    {
        var (librarian, _) = await ClientForAsync("Librarian");
        var (member, _) = await ClientForAsync("Member");
        var bookId = await BookWithPdfAsync(librarian);
        var url = $"/api/books/{bookId}/pdf";

        Assert.Equal(HttpStatusCode.Forbidden,
            (await member.PatchAsJsonAsync(url, new { isEnabled = false })).StatusCode);
        Assert.Equal(HttpStatusCode.OK,
            (await librarian.PatchAsJsonAsync(url, new { isEnabled = false })).StatusCode);

        Assert.Equal(HttpStatusCode.NotFound, (await member.GetAsync(url)).StatusCode);
        Assert.False((await JsonAsync(await member.GetAsync(url + "/info"))).GetProperty("hasPdf").GetBoolean());
        Assert.Equal(HttpStatusCode.OK, (await librarian.GetAsync(url)).StatusCode);

        await librarian.PatchAsJsonAsync(url, new { isEnabled = true });
        Assert.Equal(HttpStatusCode.OK, (await member.GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task Remove_IsAdminOnly_AndDeletesTheFile()
    {
        var (admin, _) = await ClientForAsync("Admin");
        var (librarian, _) = await ClientForAsync("Librarian");
        var bookId = await BookWithPdfAsync(librarian);
        var url = $"/api/books/{bookId}/pdf";
        var filesBefore = Directory.GetFiles(_factory.BookFilesRoot).Length;

        Assert.Equal(HttpStatusCode.Forbidden, (await librarian.DeleteAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync(url)).StatusCode);
        Assert.Equal(filesBefore - 1, Directory.GetFiles(_factory.BookFilesRoot).Length);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.DeleteAsync(url)).StatusCode);
    }

    [Fact]
    public async Task DeletingTheBook_RemovesItsPdfFile()
    {
        var (admin, _) = await ClientForAsync("Admin");
        var bookId = await BookWithPdfAsync(admin);
        var filesBefore = Directory.GetFiles(_factory.BookFilesRoot).Length;

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/books/{bookId}")).StatusCode);
        Assert.Equal(filesBefore - 1, Directory.GetFiles(_factory.BookFilesRoot).Length);
    }

    [Fact]
    public async Task RequireActiveLoan_BlocksMembersWhoHaveNotBorrowed()
    {
        using var strict = _factory.WithWebHostBuilder(b => b.UseSetting("BookFiles:RequireActiveLoan", "true"));
        var (librarian, _) = await ClientForAsync("Librarian");
        var bookId = await BookWithPdfAsync(librarian);

        var member = strict.CreateClient();
        var email = $"m-{Guid.NewGuid():N}@test.local";
        (await member.PostAsJsonAsync("/api/auth/register", new { fullName = "M", email, password = Password })).EnsureSuccessStatusCode();
        var login = await member.PostAsJsonAsync("/api/auth/login", new { email, password = Password });
        member.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", (await login.Content.ReadFromJsonAsync<LoginResult>())!.Token);

        Assert.Equal(HttpStatusCode.Forbidden, (await member.GetAsync($"/api/books/{bookId}/pdf")).StatusCode);
    }

    // ---- reading progress ----------------------------------------------------------------------

    [Fact]
    public async Task Progress_NeedsAReadingCopy()
    {
        var (member, _) = await ClientForAsync("Member");
        var bookId = await SeedBookAsync();

        Assert.Equal(HttpStatusCode.NotFound,
            (await member.PutAsJsonAsync($"/api/reading-progress/{bookId}", new { currentPage = 1 })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await member.GetAsync($"/api/reading-progress/{bookId}")).StatusCode);
    }

    [Fact]
    public async Task Progress_IsSavedPerUser_WithCorrectNumbers()
    {
        var (librarian, _) = await ClientForAsync("Librarian");
        var (alice, _) = await ClientForAsync("Member");
        var (bob, _) = await ClientForAsync("Member");
        var bookId = await BookWithPdfAsync(librarian, 4);
        var url = $"/api/reading-progress/{bookId}";

        var saved = await JsonAsync(await alice.PutAsJsonAsync(url, new { currentPage = 2, totalPages = 999 }));
        Assert.Equal(2, saved.GetProperty("currentPage").GetInt32());
        Assert.Equal(4, saved.GetProperty("totalPages").GetInt32()); // the server's page count wins
        Assert.Equal(2, saved.GetProperty("pagesRemaining").GetInt32());
        Assert.Equal(50.0, saved.GetProperty("progressPercent").GetDouble());
        Assert.False(saved.GetProperty("isCompleted").GetBoolean());

        // Saving again updates the same row; a page past the end is clamped.
        var next = await JsonAsync(await alice.PutAsJsonAsync(url, new { currentPage = 99 }));
        Assert.Equal(4, next.GetProperty("currentPage").GetInt32());
        Assert.Equal(100.0, next.GetProperty("progressPercent").GetDouble());
        Assert.Single((await JsonAsync(await alice.GetAsync("/api/reading-progress"))).EnumerateArray());

        // Another user sees nothing of it.
        Assert.Equal(HttpStatusCode.NotFound, (await bob.GetAsync(url)).StatusCode);
        Assert.Empty((await JsonAsync(await bob.GetAsync("/api/reading-progress"))).EnumerateArray());

        // And has their own position in the same book.
        var bobs = await JsonAsync(await bob.PutAsJsonAsync(url, new { currentPage = 1 }));
        Assert.Equal(25.0, bobs.GetProperty("progressPercent").GetDouble());
        Assert.Equal(4, (await JsonAsync(await alice.GetAsync(url))).GetProperty("currentPage").GetInt32());
    }

    [Fact]
    public async Task Progress_CanBeCompleted_AndReset()
    {
        var (librarian, _) = await ClientForAsync("Librarian");
        var (member, _) = await ClientForAsync("Member");
        var bookId = await BookWithPdfAsync(librarian, 10);
        var url = $"/api/reading-progress/{bookId}";

        await member.PutAsJsonAsync(url, new { currentPage = 3 });
        var done = await JsonAsync(await member.PutAsJsonAsync(url, new { currentPage = 3, isCompleted = true }));
        Assert.True(done.GetProperty("isCompleted").GetBoolean());
        Assert.Equal(100.0, done.GetProperty("progressPercent").GetDouble());
        Assert.Equal(0, done.GetProperty("pagesRemaining").GetInt32());
        Assert.NotEqual(JsonValueKind.Null, done.GetProperty("completedAt").ValueKind);

        // A later save without the flag keeps it completed; false clears it.
        Assert.True((await JsonAsync(await member.PutAsJsonAsync(url, new { currentPage = 5 }))).GetProperty("isCompleted").GetBoolean());
        var reopened = await JsonAsync(await member.PutAsJsonAsync(url, new { currentPage = 5, isCompleted = false }));
        Assert.False(reopened.GetProperty("isCompleted").GetBoolean());
        Assert.Equal(50.0, reopened.GetProperty("progressPercent").GetDouble());

        Assert.Equal(HttpStatusCode.NoContent, (await member.DeleteAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await member.GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task Progress_FollowsAReplacedPdf()
    {
        var (librarian, _) = await ClientForAsync("Librarian");
        var (member, _) = await ClientForAsync("Member");
        var bookId = await BookWithPdfAsync(librarian, 10);
        var url = $"/api/reading-progress/{bookId}";
        await member.PutAsJsonAsync(url, new { currentPage = 8 });

        await librarian.PutAsync($"/api/books/{bookId}/pdf", Form(MakePdf(4)));

        var now = await JsonAsync(await member.GetAsync(url));
        Assert.Equal(4, now.GetProperty("totalPages").GetInt32());
        Assert.Equal(4, now.GetProperty("currentPage").GetInt32());
    }

    [Fact]
    public async Task Progress_ListIsMostRecentlyReadFirst()
    {
        var (librarian, _) = await ClientForAsync("Librarian");
        var (member, _) = await ClientForAsync("Member");
        var first = await BookWithPdfAsync(librarian);
        var second = await BookWithPdfAsync(librarian);

        await member.PutAsJsonAsync($"/api/reading-progress/{first}", new { currentPage = 1 });
        await Task.Delay(20);
        await member.PutAsJsonAsync($"/api/reading-progress/{second}", new { currentPage = 1 });

        var ids = (await JsonAsync(await member.GetAsync("/api/reading-progress")))
            .EnumerateArray().Select(p => p.GetProperty("bookId").GetInt32()).ToList();
        Assert.Equal([second, first], ids);

        await Task.Delay(20);
        await member.PutAsJsonAsync($"/api/reading-progress/{first}", new { currentPage = 2 });
        ids = (await JsonAsync(await member.GetAsync("/api/reading-progress")))
            .EnumerateArray().Select(p => p.GetProperty("bookId").GetInt32()).ToList();
        Assert.Equal([first, second], ids);
    }

    [Fact]
    public async Task Progress_RequiresSignIn()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().GetAsync("/api/reading-progress")).StatusCode);
    }

    // ---- quotes --------------------------------------------------------------------------------

    [Fact]
    public async Task Quotes_CreateListEditDelete()
    {
        var (librarian, _) = await ClientForAsync("Librarian");
        var (member, _) = await ClientForAsync("Member");
        var bookId = await BookWithPdfAsync(librarian, 20);

        var created = await member.PostAsJsonAsync("/api/quotes", new
        {
            bookId,
            text = "  A short   passage\nacross lines.  ",
            pageNumber = 7,
            note = "  my note  "
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var quote = await JsonAsync(created);
        var id = quote.GetProperty("quoteId").GetInt32();
        Assert.Equal("A short passage across lines.", quote.GetProperty("text").GetString());
        Assert.Equal("my note", quote.GetProperty("note").GetString());
        Assert.Equal(7, quote.GetProperty("pageNumber").GetInt32());
        Assert.StartsWith("Reading ", quote.GetProperty("bookTitle").GetString());

        var list = await JsonAsync(await member.GetAsync($"/api/quotes?bookId={bookId}"));
        Assert.Single(list.EnumerateArray());

        var edited = await JsonAsync(await member.PutAsJsonAsync($"/api/quotes/{id}", new { note = "changed my mind" }));
        Assert.Equal("changed my mind", edited.GetProperty("note").GetString());
        Assert.Equal("A short passage across lines.", edited.GetProperty("text").GetString());

        var cleared = await JsonAsync(await member.PutAsJsonAsync($"/api/quotes/{id}", new { note = "" }));
        Assert.Equal(JsonValueKind.Null, cleared.GetProperty("note").ValueKind);

        Assert.Equal(HttpStatusCode.NoContent, (await member.DeleteAsync($"/api/quotes/{id}")).StatusCode);
        Assert.Empty((await JsonAsync(await member.GetAsync("/api/quotes"))).EnumerateArray());
    }

    [Fact]
    public async Task Quotes_ArePrivate()
    {
        var (librarian, _) = await ClientForAsync("Librarian");
        var (alice, _) = await ClientForAsync("Member");
        var (bob, _) = await ClientForAsync("Member");
        var bookId = await BookWithPdfAsync(librarian);

        var id = (await JsonAsync(await alice.PostAsJsonAsync("/api/quotes", new { bookId, text = "Alice's passage" })))
            .GetProperty("quoteId").GetInt32();

        Assert.Empty((await JsonAsync(await bob.GetAsync("/api/quotes"))).EnumerateArray());
        Assert.Equal(HttpStatusCode.NotFound, (await bob.PutAsJsonAsync($"/api/quotes/{id}", new { note = "hijack" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await bob.DeleteAsync($"/api/quotes/{id}")).StatusCode);

        // Still intact for its owner.
        Assert.Single((await JsonAsync(await alice.GetAsync("/api/quotes"))).EnumerateArray());
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().GetAsync("/api/quotes")).StatusCode);
    }

    [Fact]
    public async Task Quotes_ValidateTheirInput()
    {
        var (librarian, _) = await ClientForAsync("Librarian");
        var (member, _) = await ClientForAsync("Member");
        var bookId = await BookWithPdfAsync(librarian, 5);

        Assert.Equal(HttpStatusCode.BadRequest, (await member.PostAsJsonAsync("/api/quotes", new { bookId, text = "   " })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await member.PostAsJsonAsync("/api/quotes", new { bookId, text = new string('x', 601) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await member.PostAsJsonAsync("/api/quotes", new { bookId, text = "ok", note = new string('n', 1001) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await member.PostAsJsonAsync("/api/quotes", new { bookId, text = "ok", pageNumber = 6 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await member.PostAsJsonAsync("/api/quotes", new { bookId, text = "ok", pageNumber = 0 })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await member.PostAsJsonAsync("/api/quotes", new { bookId = 999999, text = "ok" })).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await member.PostAsJsonAsync("/api/quotes", new { bookId, text = new string('x', 600), pageNumber = 5 })).StatusCode);
    }
}
