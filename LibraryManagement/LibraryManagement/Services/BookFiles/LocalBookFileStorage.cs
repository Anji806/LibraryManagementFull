using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;

namespace LibraryManagement.Services.BookFiles;

/// <summary>Keeps PDFs in a folder on disk, under generated names so no client-chosen path is ever used.</summary>
public sealed partial class LocalBookFileStorage : IBookFileStorage
{
    // Only names this class generated are accepted, which rules out path tricks such as "..\..\x".
    [GeneratedRegex("^[0-9a-f]{32}\\.pdf$")]
    private static partial Regex ValidName();

    private readonly string _root;

    public LocalBookFileStorage(IOptions<BookFileOptions> options, IHostEnvironment environment)
    {
        var configured = options.Value.RootPath;
        _root = Path.GetFullPath(string.IsNullOrWhiteSpace(configured)
            ? Path.Combine(environment.ContentRootPath, "App_Data", "book-files")
            : configured);
        Directory.CreateDirectory(_root);
    }

    public async Task<string> SaveAsync(Stream content, CancellationToken cancellationToken)
    {
        var name = Guid.NewGuid().ToString("N") + ".pdf";
        await using var target = new FileStream(PathFor(name), FileMode.CreateNew, FileAccess.Write, FileShare.None);
        await content.CopyToAsync(target, cancellationToken);
        return name;
    }

    public Stream OpenRead(string storedFileName)
        => new FileStream(PathFor(storedFileName), FileMode.Open, FileAccess.Read, FileShare.Read, 81920, useAsync: true);

    public bool Exists(string storedFileName) => File.Exists(PathFor(storedFileName));

    public void Delete(string storedFileName)
    {
        var path = PathFor(storedFileName);
        if (File.Exists(path)) File.Delete(path);
    }

    private string PathFor(string storedFileName)
    {
        if (!ValidName().IsMatch(storedFileName))
        {
            throw new ArgumentException("Invalid stored file name.", nameof(storedFileName));
        }

        return Path.Combine(_root, storedFileName);
    }
}
