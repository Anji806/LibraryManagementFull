using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using LibraryManagement.Data;
using LibraryManagement.Models;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace LibraryManagement.Tests;

/// <summary>GET /api/books/paged: the batches the catalog's infinite scroll loads.</summary>
public class BookPagingTests : IClassFixture<LibraryApiFactory>
{
    private const string Password = "Test@12345";

    private readonly LibraryApiFactory _factory;

    public BookPagingTests(LibraryApiFactory factory)
    {
        _factory = factory;
    }

    private async Task<HttpClient> MemberClientAsync()
    {
        var email = $"member-{Guid.NewGuid():N}@test.local";
        var client = _factory.CreateClient();

        (await client.PostAsJsonAsync("/api/auth/register",
            new { fullName = "Member", email, password = Password })).EnsureSuccessStatusCode();

        var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password = Password });
        login.EnsureSuccessStatusCode();

        var token = (await login.Content.ReadFromJsonAsync<LoginResult>())!.Token;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    // Seeds `count` books that all carry the returned token in title, author and category.
    private async Task<string> SeedBooksAsync(int count, int unavailableEvery = 0)
    {
        var token = "zq" + Guid.NewGuid().ToString("N")[..10];

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var author = new Author { AuthorName = "Author " + token };
        var category = new Category { CategoryName = "Category " + token };

        for (var i = 0; i < count; i++)
        {
            var unavailable = unavailableEvery > 0 && i % unavailableEvery == 0;
            db.Books.Add(new Book
            {
                Title = $"Title {i:D2} {token}",
                ISBN = $"{token}-{i}",
                TotalCopies = 2,
                AvailableCopies = unavailable ? 0 : 2,
                PublishedYear = 1990 + i,
                Author = author,
                Category = category
            });
        }

        await db.SaveChangesAsync();
        return token;
    }

    private static async Task<JsonElement> GetPageAsync(HttpClient client, string query)
    {
        var response = await client.GetAsync("/api/books/paged?" + query);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<JsonElement>());
    }

    private static List<int> Ids(JsonElement page)
        => page.GetProperty("items").EnumerateArray()
            .Select(item => item.GetProperty("bookId").GetInt32()).ToList();

    [Fact]
    public async Task Pages_CoverEveryBookExactlyOnce()
    {
        var client = await MemberClientAsync();
        var token = await SeedBooksAsync(25);

        var seen = new List<int>();
        for (var page = 1; page <= 3; page++)
        {
            var result = await GetPageAsync(client, $"page={page}&pageSize=10&search={token}");

            Assert.Equal(25, result.GetProperty("totalCount").GetInt32());
            Assert.Equal(page < 3, result.GetProperty("hasMore").GetBoolean());
            Assert.Equal(page < 3 ? 10 : 5, Ids(result).Count);
            seen.AddRange(Ids(result));
        }

        Assert.Equal(25, seen.Distinct().Count());
        Assert.Equal(seen.OrderBy(id => id), seen);
    }

    [Fact]
    public async Task PageBeyondTheEnd_IsEmpty()
    {
        var client = await MemberClientAsync();
        var token = await SeedBooksAsync(3);

        var result = await GetPageAsync(client, $"page=5&pageSize=10&search={token}");

        Assert.Empty(Ids(result));
        Assert.False(result.GetProperty("hasMore").GetBoolean());
    }

    [Theory]
    [InlineData("author")]
    [InlineData("category")]
    [InlineData("title")]
    [InlineData("isbn")]
    public async Task Search_MatchesTitleAuthorCategoryAndIsbn(string field)
    {
        var client = await MemberClientAsync();
        var token = await SeedBooksAsync(4);
        await SeedBooksAsync(4); // another group that must not match

        var term = field switch
        {
            "author" => "author " + token.ToUpper(),
            "category" => "category " + token,
            "title" => "title " + token,
            _ => token + "-"
        };

        var result = await GetPageAsync(client, "page=1&pageSize=50&search=" + Uri.EscapeDataString(term));

        Assert.Equal(4, result.GetProperty("totalCount").GetInt32());
    }

    [Fact]
    public async Task Search_AllTermsMustMatch_AndYearIsSearchable()
    {
        var client = await MemberClientAsync();
        var token = await SeedBooksAsync(5);

        var both = await GetPageAsync(client, $"page=1&pageSize=50&search={token}%201992");
        var none = await GetPageAsync(client, $"page=1&pageSize=50&search={token}%20nomatch");

        Assert.Equal(1, both.GetProperty("totalCount").GetInt32());
        Assert.Equal(0, none.GetProperty("totalCount").GetInt32());
    }

    [Fact]
    public async Task AvailableOnly_SkipsBooksWithNoCopiesLeft()
    {
        var client = await MemberClientAsync();
        var token = await SeedBooksAsync(6, unavailableEvery: 2); // 3 of 6 unavailable

        var result = await GetPageAsync(client, $"page=1&pageSize=50&search={token}&availableOnly=true");

        Assert.Equal(3, result.GetProperty("totalCount").GetInt32());
    }

    [Fact]
    public async Task SeveralAuthorsAndCategories_KeepBooksMatchingAnyOfEach_AndBothFiltersTogether()
    {
        var client = await MemberClientAsync();
        var a = await SeedBooksAsync(3);
        var b = await SeedBooksAsync(2);
        var c = await SeedBooksAsync(4); // never selected

        (int author, int category) Ids(string token)
        {
            using var scope = _factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var book = db.Books.First(x => x.Title.EndsWith(token));
            return (book.AuthorId, book.CategoryId);
        }

        var (authorA, categoryA) = Ids(a);
        var (authorB, categoryB) = Ids(b);
        Ids(c);

        var anyAuthor = await GetPageAsync(client, $"page=1&pageSize=50&authorIds={authorA}&authorIds={authorB}");
        var anyCategory = await GetPageAsync(client, $"page=1&pageSize=50&categoryIds={categoryA}&categoryIds={categoryB}");
        var bothMatch = await GetPageAsync(client, $"page=1&pageSize=50&authorIds={authorA}&authorIds={authorB}&categoryIds={categoryB}");
        var bothClash = await GetPageAsync(client, $"page=1&pageSize=50&authorIds={authorA}&categoryIds={categoryB}");
        var legacySingle = await GetPageAsync(client, $"page=1&pageSize=50&authorId={authorA}");

        Assert.Equal(5, anyAuthor.GetProperty("totalCount").GetInt32());
        Assert.Equal(5, anyCategory.GetProperty("totalCount").GetInt32());
        Assert.Equal(2, bothMatch.GetProperty("totalCount").GetInt32());
        Assert.Equal(0, bothClash.GetProperty("totalCount").GetInt32());
        Assert.Equal(3, legacySingle.GetProperty("totalCount").GetInt32());
    }

    [Fact]
    public async Task AuthorId_AndCategoryId_NarrowTheResult()
    {
        var client = await MemberClientAsync();
        var token = await SeedBooksAsync(3);
        await SeedBooksAsync(2);

        int authorId, categoryId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var book = db.Books.First(b => b.Title.EndsWith(token));
            authorId = book.AuthorId;
            categoryId = book.CategoryId;
        }

        var byAuthor = await GetPageAsync(client, $"pageSize=50&authorId={authorId}");
        var byCategory = await GetPageAsync(client, $"pageSize=50&categoryId={categoryId}");
        var both = await GetPageAsync(client, $"pageSize=50&authorId={authorId}&categoryId={categoryId}&search=title");

        Assert.Equal(3, byAuthor.GetProperty("totalCount").GetInt32());
        Assert.Equal(3, byCategory.GetProperty("totalCount").GetInt32());
        Assert.Equal(3, both.GetProperty("totalCount").GetInt32());
    }

    [Fact]
    public async Task Sort_NewestAndTitle_OrderThePages()
    {
        var client = await MemberClientAsync();
        var token = await SeedBooksAsync(4);

        var newest = Ids(await GetPageAsync(client, $"pageSize=50&search={token}&sort=newest"));
        var oldest = Ids(await GetPageAsync(client, $"pageSize=50&search={token}"));
        var byTitle = (await GetPageAsync(client, $"pageSize=50&search={token}&sort=title"))
            .GetProperty("items").EnumerateArray()
            .Select(item => item.GetProperty("title").GetString()!).ToList();

        Assert.Equal(oldest.AsEnumerable().Reverse(), newest);
        Assert.Equal(byTitle.OrderBy(t => t, StringComparer.Ordinal), byTitle);
    }

    [Fact]
    public async Task Stats_CountTitlesAndCopies_ForAnySignedInUser()
    {
        var client = await MemberClientAsync();
        var before = await JsonAsync(await client.GetAsync("/api/books/stats"));

        await SeedBooksAsync(4, unavailableEvery: 2); // 4 titles x 2 copies; 2 of them have no copy left (0 available)
        var after = await JsonAsync(await client.GetAsync("/api/books/stats"));

        Assert.Equal(4, after.GetProperty("totalTitles").GetInt32() - before.GetProperty("totalTitles").GetInt32());
        Assert.Equal(8, after.GetProperty("totalCopies").GetInt32() - before.GetProperty("totalCopies").GetInt32());
        Assert.Equal(4, after.GetProperty("availableCopies").GetInt32() - before.GetProperty("availableCopies").GetInt32());
        Assert.Equal(
            after.GetProperty("totalCopies").GetInt32() - after.GetProperty("availableCopies").GetInt32(),
            after.GetProperty("borrowedCopies").GetInt32());

        Assert.Equal(System.Net.HttpStatusCode.Unauthorized, (await _factory.CreateClient().GetAsync("/api/books/stats")).StatusCode);
    }

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response)
    {
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    [Fact]
    public async Task PageSize_IsCapped_AndBadPageIsTreatedAsFirst()
    {
        var client = await MemberClientAsync();

        var result = await GetPageAsync(client, "page=0&pageSize=100000");

        Assert.Equal(1, result.GetProperty("page").GetInt32());
        Assert.Equal(100, result.GetProperty("pageSize").GetInt32());
    }

    [Fact]
    public async Task Unauthenticated_IsRejected()
    {
        var response = await _factory.CreateClient().GetAsync("/api/books/paged");

        Assert.Equal(System.Net.HttpStatusCode.Unauthorized, response.StatusCode);
    }

    private sealed record LoginResult(string Token);
}
