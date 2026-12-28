using LibraryManagement.Data;
using LibraryManagement.Models;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Tests;

public class SqliteDevSchemaTests
{
    [Fact]
    public async Task ExistingDatabaseWithoutSessionTables_GetsThemWithoutLosingData()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lm-dev-{Guid.NewGuid():N}.db");
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlite($"Data Source={path};Foreign Keys=True;Pooling=False")
            .Options;

        try
        {
            // An "old" database: created before the session feature existed.
            await using (var old = new ApplicationDbContext(options))
            {
                await old.Database.EnsureCreatedAsync();
                old.Users.Add(new User { FullName = "Keep", Email = "keep@test.local", PasswordHash = "x" });
                await old.SaveChangesAsync();
                await old.Database.ExecuteSqlRawAsync("DROP TABLE \"UserSessions\"");
                await old.Database.ExecuteSqlRawAsync("DROP TABLE \"PendingLogins\"");
            }

            await using var db = new ApplicationDbContext(options);

            await SqliteDevSchema.EnsureLatestAsync(db);
            await SqliteDevSchema.EnsureLatestAsync(db); // idempotent

            var user = await db.Users.SingleAsync(u => u.Email == "keep@test.local");

            db.UserSessions.Add(new UserSession
            {
                UserId = user.UserId,
                SessionId = "s1",
                DeviceName = "Test",
                CreatedAt = DateTime.UtcNow,
                LastActivityAt = DateTime.UtcNow,
                ExpiresAt = DateTime.UtcNow.AddHours(1)
            });
            await db.SaveChangesAsync();

            Assert.Equal(1, await db.UserSessions.CountAsync());
            Assert.Equal(0, await db.PendingLogins.CountAsync());
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            File.Delete(path);
        }
    }

    [Fact]
    public async Task OldBorrowTransactionsTable_GetsDueDateAndFineColumns_KeepingItsRows()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lm-dev-{Guid.NewGuid():N}.db");
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlite($"Data Source={path};Foreign Keys=True;Pooling=False")
            .Options;

        try
        {
            await using (var old = new ApplicationDbContext(options))
            {
                await old.Database.EnsureCreatedAsync();
                old.BorrowTransactions.Add(new BorrowTransaction
                {
                    BorrowDate = DateTime.UtcNow.AddDays(-30),
                    Status = "Borrowed",
                    Book = new Book
                    {
                        Title = "Old", ISBN = "old-1", TotalCopies = 1, AvailableCopies = 0, PublishedYear = 2000,
                        Author = new Author { AuthorName = "A" }, Category = new Category { CategoryName = "C" }
                    }
                });
                await old.SaveChangesAsync();

                foreach (var column in new[] { "DueDate", "FineAmount", "FinePaid" })
                    await old.Database.ExecuteSqlRawAsync($"ALTER TABLE \"BorrowTransactions\" DROP COLUMN \"{column}\"");
            }

            await using var db = new ApplicationDbContext(options);
            await SqliteDevSchema.EnsureLatestAsync(db);
            await SqliteDevSchema.EnsureLatestAsync(db); // idempotent

            var row = await db.BorrowTransactions.SingleAsync();
            Assert.Equal("Borrowed", row.Status);
            Assert.Null(row.DueDate);
            Assert.Equal(0m, row.FineAmount);
            Assert.Equal(0m, row.FinePaid);
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            File.Delete(path);
        }
    }

    [Fact]
    public async Task ExistingDatabaseWithoutPasswordResetTable_GetsItWithTheOneActiveTokenRule()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lm-dev-{Guid.NewGuid():N}.db");
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlite($"Data Source={path};Foreign Keys=True;Pooling=False")
            .Options;

        try
        {
            await using (var old = new ApplicationDbContext(options))
            {
                await old.Database.EnsureCreatedAsync();
                old.Users.Add(new User { FullName = "Keep", Email = "keep@test.local", PasswordHash = "x" });
                await old.SaveChangesAsync();
                await old.Database.ExecuteSqlRawAsync("DROP TABLE \"PasswordResetTokens\"");
            }

            await using var db = new ApplicationDbContext(options);
            await SqliteDevSchema.EnsureLatestAsync(db);
            await SqliteDevSchema.EnsureLatestAsync(db); // idempotent

            var userId = (await db.Users.SingleAsync()).UserId;
            PasswordResetToken Token(string hash, bool used) => new()
            {
                UserId = userId, TokenHash = hash, IsUsed = used,
                CreatedAt = DateTime.UtcNow, ExpiryDate = DateTime.UtcNow.AddMinutes(15)
            };

            db.PasswordResetTokens.AddRange(Token("a", used: true), Token("b", used: true), Token("c", used: false));
            await db.SaveChangesAsync(); // many used tokens, one active: fine

            db.PasswordResetTokens.Add(Token("d", used: false));
            await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync()); // second active: refused
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            File.Delete(path);
        }
    }

    [Fact]
    public async Task ExistingDatabaseWithoutNotificationTables_GetsThemWithTheDuplicateGuards()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lm-dev-{Guid.NewGuid():N}.db");
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlite($"Data Source={path};Foreign Keys=True;Pooling=False")
            .Options;

        try
        {
            await using (var old = new ApplicationDbContext(options))
            {
                await old.Database.EnsureCreatedAsync();
                old.Users.Add(new User { FullName = "U", Email = "u@test.local", PasswordHash = "x" });
                old.Books.Add(new Book
                {
                    Title = "B", ISBN = "i-1", TotalCopies = 1, AvailableCopies = 0, PublishedYear = 2000,
                    Author = new Author { AuthorName = "A" }, Category = new Category { CategoryName = "C" }
                });
                await old.SaveChangesAsync();
                await old.Database.ExecuteSqlRawAsync("DROP TABLE \"Notifications\"");
                await old.Database.ExecuteSqlRawAsync("DROP TABLE \"BookAvailabilityRequests\"");
            }

            await using var db = new ApplicationDbContext(options);
            await SqliteDevSchema.EnsureLatestAsync(db);
            await SqliteDevSchema.EnsureLatestAsync(db); // idempotent

            var userId = (await db.Users.SingleAsync()).UserId;
            var bookId = (await db.Books.SingleAsync()).BookId;

            Notification Note(string key) => new()
            {
                UserId = userId, BookId = bookId, NotificationType = NotificationTypes.DueReminder,
                DedupeKey = key, NotificationDate = new DateOnly(2026, 11, 20),
                Status = NotificationStatuses.Pending, Attempts = 1, CreatedAt = DateTime.UtcNow
            };

            db.Notifications.Add(Note("due:1:2"));
            await db.SaveChangesAsync();

            db.Notifications.Add(Note("due:1:2")); // the same notification again
            await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
            db.ChangeTracker.Clear();

            BookAvailabilityRequest Request(string status) => new()
            {
                UserId = userId, BookId = bookId, Status = status, CreatedAt = DateTime.UtcNow
            };

            db.BookAvailabilityRequests.AddRange(
                Request(AvailabilityStatuses.Cancelled), Request(AvailabilityStatuses.Cancelled), Request(AvailabilityStatuses.Waiting));
            await db.SaveChangesAsync(); // history is unlimited, one waiting place only

            db.BookAvailabilityRequests.Add(Request(AvailabilityStatuses.Waiting));
            await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            File.Delete(path);
        }
    }

    [Fact]
    public async Task OldUsersTable_GetsProfilePhotoColumns_KeepingItsRows()
    {
        var path = Path.Combine(Path.GetTempPath(), $"lm-dev-{Guid.NewGuid():N}.db");
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlite($"Data Source={path};Foreign Keys=True;Pooling=False")
            .Options;

        try
        {
            await using (var old = new ApplicationDbContext(options))
            {
                await old.Database.EnsureCreatedAsync();
                old.Users.Add(new User { FullName = "Keep", Email = "photo@test.local", PasswordHash = "x" });
                await old.SaveChangesAsync();

                foreach (var column in new[] { "ProfilePhotoFileName", "ProfilePhotoContentType", "ProfilePhotoUrl" })
                    await old.Database.ExecuteSqlRawAsync($"ALTER TABLE \"Users\" DROP COLUMN \"{column}\"");
            }

            await using var db = new ApplicationDbContext(options);
            await SqliteDevSchema.EnsureLatestAsync(db);
            await SqliteDevSchema.EnsureLatestAsync(db); // idempotent

            var user = await db.Users.SingleAsync(u => u.Email == "photo@test.local");
            Assert.Equal("Keep", user.FullName);
            Assert.Null(user.ProfilePhotoFileName);
            Assert.Null(user.ProfilePhotoContentType);
            Assert.Null(user.ProfilePhotoUrl);
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            File.Delete(path);
        }
    }
}
