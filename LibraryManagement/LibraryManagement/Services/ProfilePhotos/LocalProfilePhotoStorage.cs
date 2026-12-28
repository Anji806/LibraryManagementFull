using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;

namespace LibraryManagement.Services.ProfilePhotos;

/// <summary>
/// Keeps profile photos in a private folder on disk under generated names so no client-chosen path is ever used.
/// </summary>
public sealed partial class LocalProfilePhotoStorage : IProfilePhotoStorage
{
    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg",
        ".png",
        ".webp"
    };

    // Only generated 32-hex-character names with supported image extensions are accepted.
    [GeneratedRegex("^[0-9a-f]{32}\\.(jpg|png|webp)$")]
    private static partial Regex ValidName();

    private readonly string _root;

    public LocalProfilePhotoStorage(IOptions<ProfilePhotoOptions> options, IHostEnvironment environment)
    {
        var configured = options.Value.RootPath;
        _root = Path.GetFullPath(string.IsNullOrWhiteSpace(configured)
            ? Path.Combine(environment.ContentRootPath, "App_Data", "profile-photos")
            : configured);
        Directory.CreateDirectory(_root);
    }

    public async Task<string> SaveAsync(Stream content, string extension, CancellationToken cancellationToken)
    {
        if (!AllowedExtensions.Contains(extension))
        {
            throw new ArgumentException("Unsupported image extension.", nameof(extension));
        }

        var name = Guid.NewGuid().ToString("N") + extension.ToLowerInvariant();
        await using var target = new FileStream(PathFor(name), FileMode.CreateNew, FileAccess.Write, FileShare.None);
        await content.CopyToAsync(target, cancellationToken);
        return name;
    }

    public Stream OpenRead(string storedFileName)
        => new FileStream(PathFor(storedFileName), FileMode.Open, FileAccess.Read, FileShare.Read, 65536, useAsync: true);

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
