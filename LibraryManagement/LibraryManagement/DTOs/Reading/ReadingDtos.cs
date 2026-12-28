using System.ComponentModel.DataAnnotations;

namespace LibraryManagement.DTOs.Reading;

public class BookFileInfoDto
{
    public int BookId { get; set; }

    /// <summary>True when there is a PDF this caller may open.</summary>
    public bool HasPdf { get; set; }

    public int PageCount { get; set; }

    public long SizeBytes { get; set; }

    /// <summary>Changes whenever the file is replaced; clients use it to refresh a cached copy.</summary>
    public int Version { get; set; }

    public DateTime? UpdatedAt { get; set; }

    // Staff only.
    public bool? IsEnabled { get; set; }

    public string? OriginalFileName { get; set; }
}

public class SetBookFileEnabledDto
{
    public bool IsEnabled { get; set; }
}

public class UpdateReadingProgressDto
{
    [Range(1, 1_000_000)]
    public int CurrentPage { get; set; }

    /// <summary>Optional. When the book's PDF is known the server uses its own page count.</summary>
    public int? TotalPages { get; set; }

    /// <summary>true marks the book completed, false clears it, omitted leaves it unchanged.</summary>
    public bool? IsCompleted { get; set; }
}

public class ReadingBookDto
{
    public string Title { get; set; } = string.Empty;

    public string AuthorName { get; set; } = string.Empty;

    public string? CoverUrl { get; set; }

    public string Isbn { get; set; } = string.Empty;
}

public class ReadingProgressDto
{
    public int BookId { get; set; }

    public int CurrentPage { get; set; }

    public int TotalPages { get; set; }

    public int PagesRemaining { get; set; }

    /// <summary>CurrentPage / TotalPages * 100 (100 once the book is marked completed).</summary>
    public double ProgressPercent { get; set; }

    public bool IsCompleted { get; set; }

    public DateTime StartedAt { get; set; }

    public DateTime LastReadAt { get; set; }

    public DateTime? CompletedAt { get; set; }

    /// <summary>False when the book's PDF was disabled or removed after the user started reading.</summary>
    public bool CanRead { get; set; }

    public ReadingBookDto? Book { get; set; }
}

public class CreateQuoteDto
{
    [Range(1, int.MaxValue)]
    public int BookId { get; set; }

    [Required]
    public string Text { get; set; } = string.Empty;

    [Range(1, 1_000_000)]
    public int? PageNumber { get; set; }

    public string? Note { get; set; }
}

public class UpdateQuoteDto
{
    public string? Note { get; set; }
}

public class QuoteDto
{
    public int QuoteId { get; set; }

    public int BookId { get; set; }

    public string BookTitle { get; set; } = string.Empty;

    public string AuthorName { get; set; } = string.Empty;

    public string? CoverUrl { get; set; }

    public string Isbn { get; set; } = string.Empty;

    public string Text { get; set; } = string.Empty;

    public int? PageNumber { get; set; }

    public string? Note { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }
}
