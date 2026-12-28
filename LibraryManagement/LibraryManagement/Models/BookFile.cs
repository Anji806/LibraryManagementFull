namespace LibraryManagement.Models;

/// <summary>
/// The complete reading copy (a PDF) of one book. The file itself lives in file storage, never in the
/// database: this row only holds its reference (<see cref="StoredFileName"/>) and descriptive details.
/// A book has at most one.
/// </summary>
public class BookFile
{
    public int BookFileId { get; set; }

    public int BookId { get; set; }

    /// <summary>Generated name inside the storage folder (never the uploader's file name).</summary>
    public string StoredFileName { get; set; } = string.Empty;

    public string OriginalFileName { get; set; } = string.Empty;

    public long SizeBytes { get; set; }

    public int PageCount { get; set; }

    public string Sha256 { get; set; } = string.Empty;

    /// <summary>Starts at 1 and goes up every time the file is replaced (clients use it to refresh their cached copy).</summary>
    public int Version { get; set; } = 1;

    /// <summary>A disabled file stays stored but cannot be read.</summary>
    public bool IsEnabled { get; set; } = true;

    public int? UploadedByUserId { get; set; }

    public DateTime UploadedAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    public Book Book { get; set; } = null!;
}
