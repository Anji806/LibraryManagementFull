namespace LibraryManagement.Models;

/// <summary>A short passage a user saved from a book, with an optional personal note.</summary>
public class Quote
{
    public int QuoteId { get; set; }

    public int UserId { get; set; }

    public int BookId { get; set; }

    public string Text { get; set; } = string.Empty;

    public int? PageNumber { get; set; }

    public string? Note { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    public Book Book { get; set; } = null!;
}
