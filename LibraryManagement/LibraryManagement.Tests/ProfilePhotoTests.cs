using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using LibraryManagement.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace LibraryManagement.Tests;

public class ProfilePhotoTests : IClassFixture<LibraryApiFactory>
{
    private const string Password = "Test@12345";

    private readonly LibraryApiFactory _factory;

    public ProfilePhotoTests(LibraryApiFactory factory)
    {
        _factory = factory;
    }

    private async Task<(HttpClient Client, string Email, int UserId)> ClientForMemberAsync()
    {
        var email = $"member-{Guid.NewGuid():N}@test.local";
        var client = _factory.CreateClient();

        var register = await client.PostAsJsonAsync("/api/auth/register",
            new { fullName = "Photo Tester", email, password = Password });
        register.EnsureSuccessStatusCode();

        var auth = await register.Content.ReadFromJsonAsync<JsonElement>();
        var token = auth.GetProperty("token").GetString()!;
        var userId = auth.GetProperty("userId").GetInt32();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return (client, email, userId);
    }

    private static byte[] MakeJpegBytes() => [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01];

    private static byte[] MakePngBytes() => [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D];

    private static MultipartFormDataContent ImageForm(byte[] bytes, string fileName = "avatar.jpg", string contentType = "image/jpeg")
    {
        var content = new ByteArrayContent(bytes);
        content.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        return new MultipartFormDataContent { { content, "file", fileName } };
    }

    [Fact]
    public async Task UnauthenticatedRequests_AreRejected()
    {
        var anon = _factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/api/profile")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/api/profile/photo")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.PutAsync("/api/profile/photo", ImageForm(MakeJpegBytes()))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.DeleteAsync("/api/profile/photo")).StatusCode);
    }

    [Fact]
    public async Task UploadFetchReplaceAndDelete_WorksEndToEnd_AndPersistsAcrossLogin()
    {
        var (client, email, userId) = await ClientForMemberAsync();

        // Initially no photo.
        var initialProfile = await (await client.GetAsync("/api/profile")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(initialProfile.GetProperty("profilePhotoUrl").ValueKind == JsonValueKind.Null);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/profile/photo")).StatusCode);

        // Upload JPEG.
        var jpeg = MakeJpegBytes();
        var upload = await client.PutAsync("/api/profile/photo", ImageForm(jpeg, "me.jpg", "image/jpeg"));
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);

        var uploadedProfile = await upload.Content.ReadFromJsonAsync<JsonElement>();
        var url1 = uploadedProfile.GetProperty("profilePhotoUrl").GetString();
        Assert.StartsWith("/api/profile/photo?v=", url1);

        // Stored securely on disk under generated name; DB holds reference.
        string? file1;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.UserId == userId);
            file1 = user.ProfilePhotoFileName;
            Assert.NotNull(file1);
            Assert.EndsWith(".jpg", file1);
            Assert.Equal(url1, user.ProfilePhotoUrl);
            Assert.True(File.Exists(Path.Combine(_factory.ProfilePhotosRoot, file1!)));
        }

        // Fetch photo bytes with auth.
        var fetched = await client.GetAsync(url1);
        Assert.Equal(HttpStatusCode.OK, fetched.StatusCode);
        Assert.Equal("image/jpeg", fetched.Content.Headers.ContentType?.MediaType);
        Assert.Equal(jpeg, await fetched.Content.ReadAsByteArrayAsync());

        // Persists on fresh login.
        var freshClient = _factory.CreateClient();
        var relogin = await freshClient.PostAsJsonAsync("/api/auth/login", new { email, password = Password });
        relogin.EnsureSuccessStatusCode();
        var reloginJson = await relogin.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(url1, reloginJson.GetProperty("profilePhotoUrl").GetString());

        // Replace with PNG deletes old file cleanly.
        var png = MakePngBytes();
        var replace = await client.PutAsync("/api/profile/photo", ImageForm(png, "me.png", "image/png"));
        Assert.Equal(HttpStatusCode.OK, replace.StatusCode);
        var url2 = (await replace.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("profilePhotoUrl").GetString();

        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.UserId == userId);
            Assert.EndsWith(".png", user.ProfilePhotoFileName);
            Assert.NotEqual(file1, user.ProfilePhotoFileName);
            Assert.False(File.Exists(Path.Combine(_factory.ProfilePhotosRoot, file1!)));
            Assert.True(File.Exists(Path.Combine(_factory.ProfilePhotosRoot, user.ProfilePhotoFileName!)));

            file1 = user.ProfilePhotoFileName;
        }

        var fetched2 = await client.GetAsync(url2);
        Assert.Equal(HttpStatusCode.OK, fetched2.StatusCode);
        Assert.Equal("image/png", fetched2.Content.Headers.ContentType?.MediaType);
        Assert.Equal(png, await fetched2.Content.ReadAsByteArrayAsync());

        // Delete photo clears DB and deletes disk file.
        var del = await client.DeleteAsync("/api/profile/photo");
        Assert.Equal(HttpStatusCode.OK, del.StatusCode);
        var deletedJson = await del.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Null, deletedJson.GetProperty("profilePhotoUrl").ValueKind);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/profile/photo")).StatusCode);
        Assert.False(File.Exists(Path.Combine(_factory.ProfilePhotosRoot, file1!)));
    }

    [Fact]
    public async Task InvalidOrOversizedFiles_AreRejected()
    {
        var (client, _, _) = await ClientForMemberAsync();

        // Empty body / missing file.
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsync("/api/profile/photo", new MultipartFormDataContent())).StatusCode);

        // Text disguised as jpg.
        var fake = Encoding.UTF8.GetBytes("not actually an image");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsync("/api/profile/photo", ImageForm(fake, "fake.jpg", "image/jpeg"))).StatusCode);

        // Oversized (> 1 MB configured in test factory).
        var huge = new byte[1024 * 1024 + 10];
        huge[0] = 0xFF;
        huge[1] = 0xD8;
        huge[2] = 0xFF;
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, (await client.PutAsync("/api/profile/photo", ImageForm(huge))).StatusCode);
    }

    [Fact]
    public async Task UsersCannotSeeEachOthersPhotos_OnProfileEndpoint()
    {
        var (clientA, _, _) = await ClientForMemberAsync();
        var (clientB, _, _) = await ClientForMemberAsync();

        var jpeg = MakeJpegBytes();
        Assert.Equal(HttpStatusCode.OK, (await clientA.PutAsync("/api/profile/photo", ImageForm(jpeg))).StatusCode);

        // User B has no photo of their own and cannot see User A's.
        Assert.Equal(HttpStatusCode.NotFound, (await clientB.GetAsync("/api/profile/photo")).StatusCode);

        // Deleting User B's photo does not affect User A.
        Assert.Equal(HttpStatusCode.OK, (await clientB.DeleteAsync("/api/profile/photo")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await clientA.GetAsync("/api/profile/photo")).StatusCode);
    }
}
