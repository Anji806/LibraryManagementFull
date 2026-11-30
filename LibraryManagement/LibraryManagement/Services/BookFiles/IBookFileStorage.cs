namespace LibraryManagement.Services.BookFiles;

/// <summary>
/// Where PDF bytes are kept. The database only stores the returned name. Swap the implementation to move the
/// files to object storage (S3, Azure Blob...) without touching the rest of the code.
/// </summary>
public interface IBookFileStorage
{
    /// <summary>Writes the stream as a new file and returns its generated name.</summary>
    Task<string> SaveAsync(Stream content, CancellationToken cancellationToken);

    /// <summary>Opens a stored file for reading (the caller disposes it).</summary>
    Stream OpenRead(string storedFileName);

    bool Exists(string storedFileName);

    void Delete(string storedFileName);
}
