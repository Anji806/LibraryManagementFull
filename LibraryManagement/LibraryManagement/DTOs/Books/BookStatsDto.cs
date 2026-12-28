namespace LibraryManagement.DTOs.Books;

/// <summary>Library-wide totals shown on the Overview screens.</summary>
public class BookStatsDto
{
    public int TotalTitles { get; set; }

    public int TotalCopies { get; set; }

    public int AvailableCopies { get; set; }

    /// <summary>Copies currently out on loan (total minus available).</summary>
    public int BorrowedCopies { get; set; }
}
