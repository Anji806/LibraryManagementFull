namespace LibraryManagement.Models;

/// <summary>Where one user is in one book. There is one row per user and book.</summary>
public class ReadingProgress
{
    public int ReadingProgressId { get; set; }

    public int UserId { get; set; }

    public int BookId { get; set; }

    public int CurrentPage { get; set; }

    /// <summary>The page count of the reading copy when the position was saved.</summary>
    public int TotalPages { get; set; }

    public bool IsCompleted { get; set; }

    public DateTime? CompletedAt { get; set; }

    public DateTime StartedAt { get; set; }

    public DateTime LastReadAt { get; set; }

    public Book Book { get; set; } = null!;
}
