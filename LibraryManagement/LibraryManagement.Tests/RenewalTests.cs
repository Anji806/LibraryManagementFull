using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using LibraryManagement.Data;
using LibraryManagement.Models;
using LibraryManagement.Services;
using LibraryManagement.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace LibraryManagement.Tests;

/// <summary>The renewal date rule itself (no web host, no database).</summary>
public class RenewalPolicyTests
{
    private static BorrowingPolicy Policy(int loanDays = 14)
        => new(Options.Create(new BorrowingOptions { LoanPeriodDays = loanDays, MaxRenewals = 2 }));

    private static DateTime Utc(int month, int day, int hour = 0)
        => new(2026, month, day, hour, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void RenewingBeforeTheDueDate_AddsOneLoanPeriodToTheCurrentDueDate()
    {
        var policy = Policy();
        var due = policy.ComputeDueDate(Utc(11, 1, 10));          // 15 Nov

        var renewed = policy.ComputeRenewedDueDate(due, Utc(11, 10, 10));

        Assert.Equal(policy.ComputeDueDate(Utc(11, 15, 10)), renewed); // 29 Nov
    }

    [Fact]
    public void RenewingAnOverdueLoan_CountsTheNewPeriodFromToday()
    {
        var policy = Policy();
        var due = policy.ComputeDueDate(Utc(11, 1, 10));          // 15 Nov
        var today = Utc(11, 20, 10);                               // 5 days late

        var renewed = policy.ComputeRenewedDueDate(due, today);

        Assert.Equal(policy.ComputeDueDate(today), renewed);       // 20 Nov + 14 = 4 Dec
        Assert.True(renewed > today);
    }

    [Fact]
    public void ACarriedFine_IsKeptWhenTheDueDateMovesForward()
    {
        var policy = Policy();
        var due = policy.ComputeDueDate(Utc(11, 1, 10));          // 15 Nov
        var now = Utc(11, 20, 10);
        var loan = new BorrowTransaction { DueDate = due, BorrowDate = Utc(11, 1, 10) };

        var before = policy.Evaluate(loan, now).Fine;               // 5 days x 5
        loan.CarriedFine += policy.CalculateFine(due, now);
        loan.DueDate = policy.ComputeRenewedDueDate(due, now);
        var after = policy.Evaluate(loan, now);

        Assert.Equal(25m, before);
        Assert.Equal(before, after.Fine);        // not waived
        Assert.False(after.IsOverdue);           // but it is no longer overdue
    }
}

/// <summary>POST /api/borrowtransactions/{id}/renew and the rules behind it.</summary>
public class RenewalTests : IClassFixture<LibraryApiFactory>
{
    private const string Password = "Test@12345";

    private readonly LibraryApiFactory _factory;

    public RenewalTests(LibraryApiFactory factory)
    {
        _factory = factory;
    }

    private BorrowingPolicy Policy => _factory.Services.GetRequiredService<BorrowingPolicy>();

    private sealed record Auth(string Token, int UserId);

    private async Task<(HttpClient Client, int UserId)> SignInAsync(string role)
    {
        var email = $"{role.ToLower()}-{Guid.NewGuid():N}@test.local";
        var client = _factory.CreateClient();

        (await client.PostAsJsonAsync("/api/auth/register",
            new { fullName = role, email, password = Password, deviceId = "renew" })).EnsureSuccessStatusCode();

        if (role != "Member")
        {
            using var scope = _factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var user = await db.Users.SingleAsync(u => u.Email == email);
            user.Role = role;
            await db.SaveChangesAsync();
        }

        var login = await client.PostAsJsonAsync("/api/auth/login",
            new { email, password = Password, deviceId = "renew" });
        login.EnsureSuccessStatusCode();

        var auth = (await login.Content.ReadFromJsonAsync<Auth>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        return (client, auth.UserId);
    }

    private async Task<int> SeedBookAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var suffix = Guid.NewGuid().ToString("N");

        var book = new Book
        {
            Title = "Book " + suffix,
            ISBN = suffix[..13],
            TotalCopies = 3,
            AvailableCopies = 3,
            PublishedYear = 2024,
            Author = new Author { AuthorName = "Author " + suffix },
            Category = new Category { CategoryName = "Category " + suffix }
        };

        db.Books.Add(book);
        await db.SaveChangesAsync();
        return book.BookId;
    }

    private async Task<(int TransactionId, int BookId)> BorrowAsync(HttpClient client, int memberId)
    {
        var bookId = await SeedBookAsync();
        var response = await client.PostAsync(
            $"/api/borrowtransactions/borrow?bookId={bookId}&memberId={memberId}", null);
        var body = await ReadAsync(response);
        return (body.GetProperty("transaction").GetProperty("transactionId").GetInt32(), bookId);
    }

    private async Task BackdateAsync(int transactionId, int daysAgo)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var borrowed = DateTime.UtcNow.AddDays(-daysAgo);

        await db.BorrowTransactions.Where(t => t.TransactionId == transactionId)
            .ExecuteUpdateAsync(set => set
                .SetProperty(t => t.BorrowDate, borrowed)
                .SetProperty(t => t.DueDate, Policy.ComputeDueDate(borrowed)));
    }

    private async Task AddWaitingRequestAsync(int bookId, int userId, string status = "Waiting")
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        db.BookAvailabilityRequests.Add(new BookAvailabilityRequest
        {
            BookId = bookId,
            UserId = userId,
            Status = status,
            CreatedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync();
    }

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response)
    {
        var text = await response.Content.ReadAsStringAsync();
        Assert.True(response.IsSuccessStatusCode, $"{(int)response.StatusCode}: {text}");
        using var document = JsonDocument.Parse(text);
        return document.RootElement.Clone();
    }

    private static async Task<string> ErrorAsync(HttpResponseMessage response, HttpStatusCode expected)
    {
        Assert.Equal(expected, response.StatusCode);
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return document.RootElement.GetProperty("message").GetString() ?? "";
    }

    private static DateTime Date(JsonElement element, string name) => element.GetProperty(name).GetDateTime();

    // 1 ─────────────────────────────────────────────────────────────────────

    [Fact]
    public async Task RenewBeforeTheDueDate_ExtendsByOneLoanPeriod_OnTheSameRecord()
    {
        var (member, memberId) = await SignInAsync("Member");
        var (transactionId, _) = await BorrowAsync(member, memberId);
        var before = await ReadAsync(await member.GetAsync($"/api/borrowtransactions/{transactionId}/renewal"));
        var oldDue = Date(before, "currentDueDate");

        var result = await ReadAsync(await member.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null));

        var newDue = Date(result, "newDueDate");
        Assert.Equal(oldDue, Date(result, "previousDueDate"));
        Assert.Equal(Policy.ComputeRenewedDueDate(oldDue, DateTime.UtcNow), newDue);
        Assert.Equal(Policy.LoanPeriodDays, (Policy.ToLocalDate(newDue).DayNumber - Policy.ToLocalDate(oldDue).DayNumber));
        Assert.Equal(1, result.GetProperty("transaction").GetProperty("renewalCount").GetInt32());
        Assert.Equal(transactionId, result.GetProperty("transaction").GetProperty("transactionId").GetInt32());

        // the preview offered exactly this date, and no extra borrowing record was created
        Assert.Equal(newDue, Date(before, "newDueDate"));
        var history = await ReadAsync(await member.GetAsync($"/api/members/{memberId}/borrow-history"));
        Assert.Equal(1, history.GetArrayLength());
    }

    // 7 ─────────────────────────────────────────────────────────────────────

    [Fact]
    public async Task TheNewDueDate_IsWhatTheBorrowedBooksListShows_ForWebAndMobileAlike()
    {
        var (member, memberId) = await SignInAsync("Member");
        var (transactionId, _) = await BorrowAsync(member, memberId);

        var renewed = await ReadAsync(await member.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null));

        var list = await ReadAsync(await member.GetAsync($"/api/members/{memberId}/borrowed-books"));
        var loan = list.EnumerateArray().Single(t => t.GetProperty("transactionId").GetInt32() == transactionId);
        Assert.Equal(Date(renewed, "newDueDate"), Date(loan, "dueDate"));
        Assert.Equal(1, loan.GetProperty("renewalCount").GetInt32());
        Assert.Equal(Policy.MaxRenewals, loan.GetProperty("maxRenewals").GetInt32());
        Assert.True(loan.GetProperty("canRenew").GetBoolean());
    }

    // 2 ─────────────────────────────────────────────────────────────────────

    [Fact]
    public async Task RenewAnOverdueBook_MovesTheDueDateIntoTheFuture_AndKeepsTheFine()
    {
        var (member, memberId) = await SignInAsync("Member");
        var (transactionId, _) = await BorrowAsync(member, memberId);
        await BackdateAsync(transactionId, daysAgo: Policy.LoanPeriodDays + 6); // six days late

        var preview = await ReadAsync(await member.GetAsync($"/api/borrowtransactions/{transactionId}/renewal"));
        var fineBefore = preview.GetProperty("outstandingFine").GetDecimal();
        Assert.True(preview.GetProperty("isOverdue").GetBoolean());
        Assert.True(preview.GetProperty("canRenew").GetBoolean());
        Assert.True(fineBefore > 0);

        var result = await ReadAsync(await member.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null));

        var transaction = result.GetProperty("transaction");
        Assert.True(Date(result, "newDueDate") > DateTime.UtcNow);
        Assert.False(transaction.GetProperty("isOverdue").GetBoolean());
        Assert.Equal(fineBefore, transaction.GetProperty("currentFine").GetDecimal());       // not waived
        Assert.Equal(fineBefore, transaction.GetProperty("outstandingFine").GetDecimal());   // not reset

        // and it is still owed when the book is returned
        var returned = await ReadAsync(await member.PutAsync($"/api/borrowtransactions/return/{transactionId}", null));
        Assert.Equal(fineBefore, returned.GetProperty("transaction").GetProperty("fineAmount").GetDecimal());
    }

    // 3 ─────────────────────────────────────────────────────────────────────

    [Fact]
    public async Task ABookThatWasReturned_CannotBeRenewed()
    {
        var (member, memberId) = await SignInAsync("Member");
        var (transactionId, _) = await BorrowAsync(member, memberId);
        (await member.PutAsync($"/api/borrowtransactions/return/{transactionId}", null)).EnsureSuccessStatusCode();

        var message = await ErrorAsync(
            await member.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null), HttpStatusCode.Conflict);

        Assert.Contains("already been returned", message);
    }

    // 4 ─────────────────────────────────────────────────────────────────────

    [Fact]
    public async Task ABookAnotherMemberIsWaitingFor_CannotBeRenewed_UntilTheyStopWaiting()
    {
        var (member, memberId) = await SignInAsync("Member");
        var (other, otherId) = await SignInAsync("Member");
        var (transactionId, bookId) = await BorrowAsync(member, memberId);
        await AddWaitingRequestAsync(bookId, otherId);

        var list = await ReadAsync(await member.GetAsync($"/api/members/{memberId}/borrowed-books"));
        var loan = list.EnumerateArray().Single(t => t.GetProperty("transactionId").GetInt32() == transactionId);
        Assert.False(loan.GetProperty("canRenew").GetBoolean());
        Assert.Contains("waiting", loan.GetProperty("renewalBlockedReason").GetString());

        var message = await ErrorAsync(
            await member.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null), HttpStatusCode.Conflict);
        Assert.Contains("waiting", message);

        // the waiting member cancels: renewal works again
        (await other.DeleteAsync($"/api/availability-requests/{bookId}")).EnsureSuccessStatusCode();
        (await member.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null)).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task YourOwnWaitingRequest_DoesNotBlockYourOwnRenewal()
    {
        var (member, memberId) = await SignInAsync("Member");
        var (transactionId, bookId) = await BorrowAsync(member, memberId);
        await AddWaitingRequestAsync(bookId, memberId);

        (await member.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null)).EnsureSuccessStatusCode();
    }

    // 5 ─────────────────────────────────────────────────────────────────────

    [Fact]
    public async Task TheRenewalLimit_IsEnforced()
    {
        var (member, memberId) = await SignInAsync("Member");
        var (transactionId, _) = await BorrowAsync(member, memberId);
        var max = Policy.MaxRenewals;

        for (var i = 1; i <= max; i++)
        {
            var result = await ReadAsync(await member.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null));
            Assert.Equal(i, result.GetProperty("transaction").GetProperty("renewalCount").GetInt32());
        }

        var message = await ErrorAsync(
            await member.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null), HttpStatusCode.Conflict);
        Assert.Contains($"All {max} renewal", message);

        var list = await ReadAsync(await member.GetAsync($"/api/members/{memberId}/borrowed-books"));
        var loan = list.EnumerateArray().Single();
        Assert.Equal(max, loan.GetProperty("renewalCount").GetInt32());
        Assert.False(loan.GetProperty("canRenew").GetBoolean());
    }

    // 6 ─────────────────────────────────────────────────────────────────────

    [Fact]
    public async Task TwoRequestsThatChangeTheSameLoanAtOnce_CannotBothSucceed()
    {
        var (member, memberId) = await SignInAsync("Member");
        var (transactionId, _) = await BorrowAsync(member, memberId);

        // Both read the loan before either saves: the same moment as two taps at once.
        using var scopeA = _factory.Services.CreateScope();
        using var scopeB = _factory.Services.CreateScope();
        var dbA = scopeA.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var dbB = scopeB.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var a = await dbA.BorrowTransactions.SingleAsync(t => t.TransactionId == transactionId);
        var b = await dbB.BorrowTransactions.SingleAsync(t => t.TransactionId == transactionId);

        a.RenewalCount++;
        b.RenewalCount++;

        await dbA.SaveChangesAsync();
        await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => dbB.SaveChangesAsync());
    }

    [Fact]
    public async Task ARenewalAndAReturnAtOnce_CannotBothSucceed()
    {
        var (member, memberId) = await SignInAsync("Member");
        var (transactionId, _) = await BorrowAsync(member, memberId);

        using var scopeA = _factory.Services.CreateScope();
        using var scopeB = _factory.Services.CreateScope();
        var dbA = scopeA.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var dbB = scopeB.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var renewing = await dbA.BorrowTransactions.SingleAsync(t => t.TransactionId == transactionId);
        var returning = await dbB.BorrowTransactions.SingleAsync(t => t.TransactionId == transactionId);

        returning.Status = "Returned";
        returning.ReturnDate = DateTime.UtcNow;
        await dbB.SaveChangesAsync();

        renewing.RenewalCount++;
        renewing.DueDate = renewing.DueDate!.Value.AddDays(2);
        await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => dbA.SaveChangesAsync());
    }

    [Fact]
    public async Task SimultaneousRenewRequests_NeverRenewMoreOftenThanTheyReport()
    {
        var (member, memberId) = await SignInAsync("Member");
        var (transactionId, _) = await BorrowAsync(member, memberId);

        var responses = await Task.WhenAll(Enumerable.Range(0, 5)
            .Select(_ => member.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null)));

        var succeeded = responses.Count(r => r.IsSuccessStatusCode);
        Assert.All(responses.Where(r => !r.IsSuccessStatusCode), r => Assert.Equal(HttpStatusCode.Conflict, r.StatusCode));
        Assert.InRange(succeeded, 1, Policy.MaxRenewals);

        var list = await ReadAsync(await member.GetAsync($"/api/members/{memberId}/borrowed-books"));
        Assert.Equal(succeeded, list.EnumerateArray().Single().GetProperty("renewalCount").GetInt32());
    }

    // access ────────────────────────────────────────────────────────────────

    [Fact]
    public async Task AMember_CannotRenewOrPreviewAnotherMembersLoan_ButStaffCan()
    {
        var (owner, ownerId) = await SignInAsync("Member");
        var (stranger, _) = await SignInAsync("Member");
        var (librarian, _) = await SignInAsync("Librarian");
        var (transactionId, _) = await BorrowAsync(owner, ownerId);

        Assert.Equal(HttpStatusCode.Forbidden, (await stranger.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await stranger.GetAsync($"/api/borrowtransactions/{transactionId}/renewal")).StatusCode);
        (await librarian.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null)).EnsureSuccessStatusCode();

        using var anonymous = _factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.PostAsync($"/api/borrowtransactions/{transactionId}/renew", null)).StatusCode);
    }

    [Fact]
    public async Task RenewingAnUnknownLoan_Is404()
    {
        var (member, _) = await SignInAsync("Member");

        Assert.Equal(HttpStatusCode.NotFound, (await member.PostAsync("/api/borrowtransactions/99999999/renew", null)).StatusCode);
    }
}
