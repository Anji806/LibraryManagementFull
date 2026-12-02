using LibraryManagement.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LibraryManagement.Data.Configurations;

public class BorrowTransactionConfiguration
    : IEntityTypeConfiguration<BorrowTransaction>
{
    public void Configure(EntityTypeBuilder<BorrowTransaction> builder)
    {
        builder.ToTable("BorrowTransactions");
        builder.HasKey(x => x.TransactionId);

        builder.Property(x => x.Status).IsRequired();

        // Rupees with paise; decimal avoids floating-point rounding errors.
        builder.Property(x => x.FineAmount)
            .HasPrecision(10, 2)
            .HasDefaultValue(0m);

        builder.Property(x => x.FinePaid)
            .HasPrecision(10, 2)
            .HasDefaultValue(0m);

        builder.Property(x => x.RenewalCount)
            .HasDefaultValue(0);

        builder.Property(x => x.CarriedFine)
            .HasPrecision(10, 2)
            .HasDefaultValue(0m);

        // Two requests that change the same loan at once (renew + renew, renew + return, return + return) cannot
        // both succeed: the second one's UPDATE matches no row and EF reports a concurrency conflict.
        builder.Property(x => x.RenewalCount).IsConcurrencyToken();
        builder.Property(x => x.Status).IsConcurrencyToken();

        builder.HasOne(x => x.Book)
            .WithMany(x => x.BorrowTransactions)
            .HasForeignKey(x => x.BookId)
            .OnDelete(DeleteBehavior.Restrict);

        // The history row survives when the member's account is removed.
        builder.HasOne(x => x.Member)
            .WithMany(x => x.BorrowTransactions)
            .HasForeignKey(x => x.MemberId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
