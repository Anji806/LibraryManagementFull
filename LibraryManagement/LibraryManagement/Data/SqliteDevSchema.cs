using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Data;

/// <summary>
/// Local-development (SQLite) only. EnsureCreated builds the whole schema for
/// an empty file but does nothing when the file already has tables, so tables
/// added to the model later would be missing. This adds them with
/// CREATE ... IF NOT EXISTS: additive, idempotent, never touches existing data.
/// (PostgreSQL uses EF Core migrations instead.)
/// </summary>
public static class SqliteDevSchema
{
    public static async Task EnsureLatestAsync(ApplicationDbContext db)
    {
        await db.Database.EnsureCreatedAsync();

        foreach (var statement in SessionTables)
        {
            await db.Database.ExecuteSqlRawAsync(statement);
        }

        foreach (var statement in PasswordResetTables)
        {
            await db.Database.ExecuteSqlRawAsync(statement);
        }

        foreach (var statement in NotificationTables)
        {
            await db.Database.ExecuteSqlRawAsync(statement);
        }

        foreach (var statement in ReadingTables)
        {
            await db.Database.ExecuteSqlRawAsync(statement);
        }

        await AddMissingColumnsAsync(db, "BorrowTransactions", BorrowColumns);
        await AddMissingColumnsAsync(db, "Users", UserProfileColumns);
    }

    // PDF reading copies, reading progress and saved quotations.
    private static readonly string[] ReadingTables =
    [
        """
        CREATE TABLE IF NOT EXISTS "BookFiles" (
            "BookFileId" INTEGER NOT NULL CONSTRAINT "PK_BookFiles" PRIMARY KEY AUTOINCREMENT,
            "BookId" INTEGER NOT NULL,
            "StoredFileName" TEXT NOT NULL,
            "OriginalFileName" TEXT NOT NULL,
            "SizeBytes" INTEGER NOT NULL,
            "PageCount" INTEGER NOT NULL,
            "Sha256" TEXT NOT NULL,
            "Version" INTEGER NOT NULL,
            "IsEnabled" INTEGER NOT NULL,
            "UploadedByUserId" INTEGER NULL,
            "UploadedAt" TEXT NOT NULL,
            "UpdatedAt" TEXT NOT NULL,
            CONSTRAINT "FK_BookFiles_Books_BookId" FOREIGN KEY ("BookId") REFERENCES "Books" ("BookId") ON DELETE CASCADE
        )
        """,
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_BookFiles_BookId" ON "BookFiles" ("BookId")""",
        """
        CREATE TABLE IF NOT EXISTS "ReadingProgress" (
            "ReadingProgressId" INTEGER NOT NULL CONSTRAINT "PK_ReadingProgress" PRIMARY KEY AUTOINCREMENT,
            "UserId" INTEGER NOT NULL,
            "BookId" INTEGER NOT NULL,
            "CurrentPage" INTEGER NOT NULL,
            "TotalPages" INTEGER NOT NULL,
            "IsCompleted" INTEGER NOT NULL,
            "CompletedAt" TEXT NULL,
            "StartedAt" TEXT NOT NULL,
            "LastReadAt" TEXT NOT NULL,
            CONSTRAINT "FK_ReadingProgress_Users_UserId" FOREIGN KEY ("UserId") REFERENCES "Users" ("UserId") ON DELETE CASCADE,
            CONSTRAINT "FK_ReadingProgress_Books_BookId" FOREIGN KEY ("BookId") REFERENCES "Books" ("BookId") ON DELETE CASCADE
        )
        """,
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_ReadingProgress_UserId_BookId" ON "ReadingProgress" ("UserId", "BookId")""",
        """CREATE INDEX IF NOT EXISTS "IX_ReadingProgress_UserId_LastReadAt" ON "ReadingProgress" ("UserId", "LastReadAt")""",
        """
        CREATE TABLE IF NOT EXISTS "Quotes" (
            "QuoteId" INTEGER NOT NULL CONSTRAINT "PK_Quotes" PRIMARY KEY AUTOINCREMENT,
            "UserId" INTEGER NOT NULL,
            "BookId" INTEGER NOT NULL,
            "Text" TEXT NOT NULL,
            "PageNumber" INTEGER NULL,
            "Note" TEXT NULL,
            "CreatedAt" TEXT NOT NULL,
            "UpdatedAt" TEXT NOT NULL,
            CONSTRAINT "FK_Quotes_Users_UserId" FOREIGN KEY ("UserId") REFERENCES "Users" ("UserId") ON DELETE CASCADE,
            CONSTRAINT "FK_Quotes_Books_BookId" FOREIGN KEY ("BookId") REFERENCES "Books" ("BookId") ON DELETE CASCADE
        )
        """,
        """CREATE INDEX IF NOT EXISTS "IX_Quotes_UserId_BookId" ON "Quotes" ("UserId", "BookId")"""
    ];

    // Columns added to existing tables after the file was first created.
    // Existing rows keep their data: DueDate stays NULL, fines default to 0.
    private static readonly (string Name, string Definition)[] BorrowColumns =
    [
        ("DueDate", "TEXT NULL"),
        ("FineAmount", "TEXT NOT NULL DEFAULT '0.0'"),
        ("FinePaid", "TEXT NOT NULL DEFAULT '0.0'"),
        ("RenewalCount", "INTEGER NOT NULL DEFAULT 0"),
        ("CarriedFine", "TEXT NOT NULL DEFAULT '0.0'"),
        ("LastRenewedAt", "TEXT NULL")
    ];

    private static readonly (string Name, string Definition)[] UserProfileColumns =
    [
        ("ProfilePhotoFileName", "TEXT NULL"),
        ("ProfilePhotoContentType", "TEXT NULL"),
        ("ProfilePhotoUrl", "TEXT NULL")
    ];

    private static async Task AddMissingColumnsAsync(
        ApplicationDbContext db,
        string table,
        (string Name, string Definition)[] columns)
    {
        var existing = (await db.Database
                .SqlQueryRaw<string>($"SELECT name AS Value FROM pragma_table_info('{table}')")
                .ToListAsync())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        foreach (var (name, definition) in columns.Where(c => !existing.Contains(c.Name)))
        {
            await db.Database.ExecuteSqlRawAsync(
                $"ALTER TABLE \"{table}\" ADD COLUMN \"{name}\" {definition}");
        }
    }

    private static readonly string[] NotificationTables =
    [
        """
        CREATE TABLE IF NOT EXISTS "Notifications" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_Notifications" PRIMARY KEY AUTOINCREMENT,
            "UserId" INTEGER NOT NULL,
            "BookId" INTEGER NOT NULL,
            "TransactionId" INTEGER NULL,
            "NotificationType" TEXT NOT NULL,
            "DedupeKey" TEXT NOT NULL,
            "NotificationDate" TEXT NOT NULL,
            "Status" TEXT NOT NULL,
            "Attempts" INTEGER NOT NULL,
            "CreatedAt" TEXT NOT NULL,
            "LastAttemptAt" TEXT NULL,
            "SentAt" TEXT NULL,
            "ErrorMessage" TEXT NULL,
            CONSTRAINT "FK_Notifications_Users_UserId" FOREIGN KEY ("UserId") REFERENCES "Users" ("UserId") ON DELETE CASCADE,
            CONSTRAINT "FK_Notifications_Books_BookId" FOREIGN KEY ("BookId") REFERENCES "Books" ("BookId") ON DELETE CASCADE,
            CONSTRAINT "FK_Notifications_BorrowTransactions_TransactionId" FOREIGN KEY ("TransactionId") REFERENCES "BorrowTransactions" ("TransactionId") ON DELETE CASCADE
        )
        """,
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_Notifications_DedupeKey" ON "Notifications" ("DedupeKey")""",
        """CREATE INDEX IF NOT EXISTS "IX_Notifications_Status_LastAttemptAt" ON "Notifications" ("Status", "LastAttemptAt")""",
        """CREATE INDEX IF NOT EXISTS "IX_Notifications_UserId" ON "Notifications" ("UserId")""",
        """
        CREATE TABLE IF NOT EXISTS "BookAvailabilityRequests" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_BookAvailabilityRequests" PRIMARY KEY AUTOINCREMENT,
            "UserId" INTEGER NOT NULL,
            "BookId" INTEGER NOT NULL,
            "Status" TEXT NOT NULL,
            "CreatedAt" TEXT NOT NULL,
            "NotifiedAt" TEXT NULL,
            CONSTRAINT "FK_BookAvailabilityRequests_Users_UserId" FOREIGN KEY ("UserId") REFERENCES "Users" ("UserId") ON DELETE CASCADE,
            CONSTRAINT "FK_BookAvailabilityRequests_Books_BookId" FOREIGN KEY ("BookId") REFERENCES "Books" ("BookId") ON DELETE CASCADE
        )
        """,
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_BookAvailabilityRequests_UserId_BookId_Waiting" ON "BookAvailabilityRequests" ("UserId", "BookId") WHERE "Status" = 'Waiting'""",
        """CREATE INDEX IF NOT EXISTS "IX_BookAvailabilityRequests_BookId_Status_CreatedAt" ON "BookAvailabilityRequests" ("BookId", "Status", "CreatedAt")"""
    ];

    private static readonly string[] PasswordResetTables =
    [
        """
        CREATE TABLE IF NOT EXISTS "PasswordResetTokens" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_PasswordResetTokens" PRIMARY KEY AUTOINCREMENT,
            "UserId" INTEGER NOT NULL,
            "TokenHash" TEXT NOT NULL,
            "ExpiryDate" TEXT NOT NULL,
            "IsUsed" INTEGER NOT NULL,
            "CreatedAt" TEXT NOT NULL,
            "UsedAt" TEXT NULL,
            CONSTRAINT "FK_PasswordResetTokens_Users_UserId" FOREIGN KEY ("UserId") REFERENCES "Users" ("UserId") ON DELETE CASCADE
        )
        """,
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_PasswordResetTokens_TokenHash" ON "PasswordResetTokens" ("TokenHash")""",
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_PasswordResetTokens_UserId_Active" ON "PasswordResetTokens" ("UserId") WHERE "IsUsed" = false"""
    ];

    private static readonly string[] SessionTables =
    [
        """
        CREATE TABLE IF NOT EXISTS "UserSessions" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_UserSessions" PRIMARY KEY AUTOINCREMENT,
            "UserId" INTEGER NOT NULL,
            "SessionId" TEXT NOT NULL,
            "DeviceId" TEXT NULL,
            "DeviceName" TEXT NOT NULL,
            "Browser" TEXT NULL,
            "OperatingSystem" TEXT NULL,
            "IpAddress" TEXT NULL,
            "CreatedAt" TEXT NOT NULL,
            "LastActivityAt" TEXT NOT NULL,
            "ExpiresAt" TEXT NOT NULL,
            "IsRevoked" INTEGER NOT NULL,
            "RevokedAt" TEXT NULL,
            CONSTRAINT "FK_UserSessions_Users_UserId" FOREIGN KEY ("UserId") REFERENCES "Users" ("UserId") ON DELETE CASCADE
        )
        """,
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_UserSessions_SessionId" ON "UserSessions" ("SessionId")""",
        """CREATE INDEX IF NOT EXISTS "IX_UserSessions_UserId_IsRevoked_ExpiresAt" ON "UserSessions" ("UserId", "IsRevoked", "ExpiresAt")""",
        """
        CREATE TABLE IF NOT EXISTS "PendingLogins" (
            "Id" INTEGER NOT NULL CONSTRAINT "PK_PendingLogins" PRIMARY KEY AUTOINCREMENT,
            "UserId" INTEGER NOT NULL,
            "TokenHash" TEXT NOT NULL,
            "DeviceId" TEXT NULL,
            "DeviceName" TEXT NOT NULL,
            "Browser" TEXT NULL,
            "OperatingSystem" TEXT NULL,
            "IpAddress" TEXT NULL,
            "CreatedAt" TEXT NOT NULL,
            "ExpiresAt" TEXT NOT NULL,
            "ConsumedAt" TEXT NULL,
            CONSTRAINT "FK_PendingLogins_Users_UserId" FOREIGN KEY ("UserId") REFERENCES "Users" ("UserId") ON DELETE CASCADE
        )
        """,
        """CREATE UNIQUE INDEX IF NOT EXISTS "IX_PendingLogins_TokenHash" ON "PendingLogins" ("TokenHash")""",
        """CREATE INDEX IF NOT EXISTS "IX_PendingLogins_ExpiresAt" ON "PendingLogins" ("ExpiresAt")"""
    ];
}
