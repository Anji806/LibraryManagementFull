using LibraryManagement.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LibraryManagement.Data.Configurations;

public class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> builder)
    {
        builder.ToTable("Users");
        builder.HasKey(x => x.UserId);

        builder.Property(x => x.FullName).IsRequired();
        builder.Property(x => x.Email).IsRequired();
        builder.Property(x => x.PasswordHash).IsRequired();
        builder.Property(x => x.Role).IsRequired();
        builder.Property(x => x.Address).IsRequired().HasDefaultValue("");
        builder.Property(x => x.ProfilePhotoFileName).HasMaxLength(64);
        builder.Property(x => x.ProfilePhotoContentType).HasMaxLength(64);
        builder.Property(x => x.ProfilePhotoUrl).HasMaxLength(256);

        builder.HasIndex(x => x.Email).IsUnique();
    }
}
