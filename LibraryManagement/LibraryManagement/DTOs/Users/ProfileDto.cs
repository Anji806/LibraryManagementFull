namespace LibraryManagement.DTOs.Users;

public class ProfileDto
{
    public int UserId { get; set; }

    public string FullName { get; set; } = string.Empty;

    public string Email { get; set; } = string.Empty;

    public string Role { get; set; } = string.Empty;

    public string Address { get; set; } = string.Empty;

    public string? ProfilePhotoUrl { get; set; }
}
