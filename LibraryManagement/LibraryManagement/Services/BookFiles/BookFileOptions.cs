namespace LibraryManagement.Services.BookFiles;

/// <summary>Settings (section "BookFiles") for the stored PDF reading copies.</summary>
public class BookFileOptions
{
    public const string SectionName = "BookFiles";

    /// <summary>
    /// Folder the PDFs are written to. Defaults to App_Data/book-files under the application folder, which is
    /// not served as static content. On a host with a temporary disk (such as Render) point this at a persistent disk.
    /// </summary>
    public string? RootPath { get; set; }

    /// <summary>Largest PDF accepted, in megabytes.</summary>
    public int MaxSizeMegabytes { get; set; } = 100;

    /// <summary>When true, members can only open a book's PDF while they have it borrowed.</summary>
    public bool RequireActiveLoan { get; set; }
}
