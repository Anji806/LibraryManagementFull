using LibraryManagement.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LibraryManagement.Data.Configurations;

public class BookFileConfiguration : IEntityTypeConfiguration<BookFile>
{
    public void Configure(EntityTypeBuilder<BookFile> builder)
    {
        builder.ToTable("BookFiles");
        builder.HasKey(x => x.BookFileId);

        builder.Property(x => x.StoredFileName).IsRequired().HasMaxLength(64);
        builder.Property(x => x.OriginalFileName).IsRequired().HasMaxLength(260);
        builder.Property(x => x.Sha256).IsRequired().HasMaxLength(64);

        // One reading copy per book; it goes with the book.
        builder.HasIndex(x => x.BookId).IsUnique();
        builder.HasOne(x => x.Book)
            .WithMany()
            .HasForeignKey(x => x.BookId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class ReadingProgressConfiguration : IEntityTypeConfiguration<ReadingProgress>
{
    public void Configure(EntityTypeBuilder<ReadingProgress> builder)
    {
        builder.ToTable("ReadingProgress");
        builder.HasKey(x => x.ReadingProgressId);

        // One row per user and book.
        builder.HasIndex(x => new { x.UserId, x.BookId }).IsUnique();
        builder.HasIndex(x => new { x.UserId, x.LastReadAt });

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.Book)
            .WithMany()
            .HasForeignKey(x => x.BookId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class QuoteConfiguration : IEntityTypeConfiguration<Quote>
{
    public void Configure(EntityTypeBuilder<Quote> builder)
    {
        builder.ToTable("Quotes");
        builder.HasKey(x => x.QuoteId);

        builder.Property(x => x.Text).IsRequired().HasMaxLength(QuoteLimits.TextLength);
        builder.Property(x => x.Note).HasMaxLength(QuoteLimits.NoteLength);

        builder.HasIndex(x => new { x.UserId, x.BookId });

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.Book)
            .WithMany()
            .HasForeignKey(x => x.BookId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public static class QuoteLimits
{
    /// <summary>A quote is a short passage, not a way to copy a book out.</summary>
    public const int TextLength = 600;

    public const int NoteLength = 1000;

    public const int PerUser = 1000;
}
