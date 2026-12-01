namespace LibraryManagement.Services.ProfilePhotos;

/// <summary>Settings (section "ProfilePhotos") for stored user profile pictures.</summary>
public class ProfilePhotoOptions
{
    public const string SectionName = "ProfilePhotos";

    /// <summary>
    /// Folder profile photos are written to. Defaults to App_Data/profile-photos under the application folder,
    /// which is not served as static content. Point this at a persistent disk in container/ephemeral hosting.
    /// </summary>
    public string? RootPath { get; set; }

    /// <summary>Largest profile image accepted, in megabytes.</summary>
    public int MaxSizeMegabytes { get; set; } = 5;
}
