namespace LibraryManagement.DTOs.Books;

public class PagedBooksResponseDto
{
    public List<BookResponseDto> Items { get; set; } = new();

    public int Page { get; set; }

    public int PageSize { get; set; }

    public int TotalCount { get; set; }

    public bool HasMore { get; set; }
}
