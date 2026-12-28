namespace LibraryManagement.Services.ProfilePhotos;

/// <summary>
/// Where user profile photo bytes are stored. The database only stores the generated file name and URL reference.
/// </summary>
public interface IProfilePhotoStorage
{
    /// <summary>Writes the image stream as a new file with the given extension and returns its generated name.</summary>
    Task<string> SaveAsync(Stream content, string extension, CancellationToken cancellationToken);

    /// <summary>Opens a stored profile photo for reading (the caller disposes it).</summary>
    Stream OpenRead(string storedFileName);

    bool Exists(string storedFileName);

    void Delete(string storedFileName);
}
