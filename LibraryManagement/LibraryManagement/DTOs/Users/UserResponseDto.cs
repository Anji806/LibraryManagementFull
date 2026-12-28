namespace LibraryManagement.DTOs.Users;

public class UserResponseDto
{
    public int UserId { get; set; }

    public string FullName { get; set; } = string.Empty;

    public string Email { get; set; } = string.Empty;

    public string Role { get; set; } = string.Empty;

    public bool IsActive { get; set; }

    public string Address { get; set; } = string.Empty;

    public string? ProfilePhotoUrl { get; set; }
}
