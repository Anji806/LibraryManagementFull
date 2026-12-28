using System.Security.Claims;
using LibraryManagement.Data;
using LibraryManagement.DTOs.Users;
using LibraryManagement.Models;
using LibraryManagement.Services.ProfilePhotos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.Net.Http.Headers;

namespace LibraryManagement.Controllers;

/// <summary>
/// Signed-in user's own profile and profile picture.
/// Every action scopes strictly to the authenticated user's JWT claim; no user can view or change another user's photo here.
/// </summary>
[ApiController]
[Route("api/profile")]
[Authorize]
public class ProfileController : ControllerBase
{
    private const long MaxRequestBytes = 12L * 1024 * 1024;

    private readonly ApplicationDbContext _db;
    private readonly IProfilePhotoStorage _storage;
    private readonly ProfilePhotoOptions _options;
    private readonly ILogger<ProfileController> _logger;

    public ProfileController(
        ApplicationDbContext db,
        IProfilePhotoStorage storage,
        IOptions<ProfilePhotoOptions> options,
        ILogger<ProfileController> logger)
    {
        _db = db;
        _storage = storage;
        _options = options.Value;
        _logger = logger;
    }

    private int? CurrentUserId =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    // GET: api/profile
    [HttpGet]
    public async Task<IActionResult> GetProfile(CancellationToken cancellationToken)
    {
        if (CurrentUserId is not { } userId) return Unauthorized();

        var user = await _db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.UserId == userId, cancellationToken);

        if (user == null || !user.IsActive) return Unauthorized();

        return Ok(ToDto(user));
    }

    // GET: api/profile/photo
    [HttpGet("photo")]
    public async Task<IActionResult> GetPhoto(CancellationToken cancellationToken)
    {
        if (CurrentUserId is not { } userId) return Unauthorized();

        var user = await _db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.UserId == userId, cancellationToken);

        if (user == null || !user.IsActive) return Unauthorized();

        if (string.IsNullOrWhiteSpace(user.ProfilePhotoFileName) || !_storage.Exists(user.ProfilePhotoFileName))
        {
            return NotFound(new { message = "No profile photo is set." });
        }

        Response.Headers[HeaderNames.CacheControl] = "private, max-age=3600";
        Response.Headers[HeaderNames.XContentTypeOptions] = "nosniff";

        return File(
            _storage.OpenRead(user.ProfilePhotoFileName),
            user.ProfilePhotoContentType ?? "image/jpeg");
    }

    // PUT: api/profile/photo
    [HttpPut("photo")]
    [HttpPost("photo")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    public async Task<IActionResult> UploadPhoto(IFormFile? file, CancellationToken cancellationToken)
    {
        if (CurrentUserId is not { } userId) return Unauthorized();

        var user = await _db.Users.FirstOrDefaultAsync(u => u.UserId == userId, cancellationToken);
        if (user == null || !user.IsActive) return Unauthorized();

        if (file == null || file.Length == 0)
        {
            return BadRequest(new { message = "Choose an image file to upload (form field \"file\")." });
        }

        var maxBytes = Math.Clamp(_options.MaxSizeMegabytes, 1, 10) * 1024L * 1024L;
        if (file.Length > maxBytes)
        {
            return StatusCode(
                StatusCodes.Status413PayloadTooLarge,
                new { message = $"Profile photo is larger than the {maxBytes / 1024 / 1024} MB limit." });
        }

        var detected = await DetectImageFormatAsync(file, cancellationToken);
        if (detected is null)
        {
            return BadRequest(new { message = "Unsupported image file. Please choose a JPEG, PNG, or WebP photo." });
        }

        var (extension, contentType) = detected.Value;

        // Write under a new generated name first so a failed upload never corrupts an existing photo.
        string storedName;
        await using (var source = file.OpenReadStream())
        {
            storedName = await _storage.SaveAsync(source, extension, cancellationToken);
        }

        var replacedName = user.ProfilePhotoFileName;
        var version = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

        user.ProfilePhotoFileName = storedName;
        user.ProfilePhotoContentType = contentType;
        user.ProfilePhotoUrl = $"/api/profile/photo?v={version}";

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            TryDelete(storedName);
            throw;
        }

        if (!string.IsNullOrWhiteSpace(replacedName) && !string.Equals(replacedName, storedName, StringComparison.Ordinal))
        {
            TryDelete(replacedName);
        }

        return Ok(ToDto(user));
    }

    // DELETE: api/profile/photo
    [HttpDelete("photo")]
    public async Task<IActionResult> DeletePhoto(CancellationToken cancellationToken)
    {
        if (CurrentUserId is not { } userId) return Unauthorized();

        var user = await _db.Users.FirstOrDefaultAsync(u => u.UserId == userId, cancellationToken);
        if (user == null || !user.IsActive) return Unauthorized();

        var existingName = user.ProfilePhotoFileName;
        user.ProfilePhotoFileName = null;
        user.ProfilePhotoContentType = null;
        user.ProfilePhotoUrl = null;

        await _db.SaveChangesAsync(cancellationToken);

        if (!string.IsNullOrWhiteSpace(existingName))
        {
            TryDelete(existingName);
        }

        return Ok(ToDto(user));
    }

    private static async Task<(string Extension, string ContentType)?> DetectImageFormatAsync(
        IFormFile file,
        CancellationToken cancellationToken)
    {
        var header = new byte[12];
        await using var stream = file.OpenReadStream();
        var read = await stream.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, cancellationToken);

        // JPEG: FF D8 FF
        if (read >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF)
        {
            return (".jpg", "image/jpeg");
        }

        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if (read >= 8 &&
            header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47 &&
            header[4] == 0x0D && header[5] == 0x0A && header[6] == 0x1A && header[7] == 0x0A)
        {
            return (".png", "image/png");
        }

        // WebP: "RIFF" .... "WEBP"
        if (read >= 12 &&
            header[0] == (byte)'R' && header[1] == (byte)'I' && header[2] == (byte)'F' && header[3] == (byte)'F' &&
            header[8] == (byte)'W' && header[9] == (byte)'E' && header[10] == (byte)'B' && header[11] == (byte)'P')
        {
            return (".webp", "image/webp");
        }

        return null;
    }

    private void TryDelete(string storedName)
    {
        try
        {
            _storage.Delete(storedName);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not delete stored profile photo {File}.", storedName);
        }
    }

    private static ProfileDto ToDto(User user) => new()
    {
        UserId = user.UserId,
        FullName = user.FullName,
        Email = user.Email,
        Role = user.Role,
        Address = user.Address,
        ProfilePhotoUrl = user.ProfilePhotoUrl
    };
}
