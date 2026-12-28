
using LibraryManagement.Data;
using LibraryManagement.Exceptions;
using LibraryManagement.Helpers;
using LibraryManagement.Repositories.Implementations;
using LibraryManagement.Repositories.Interfaces;
using LibraryManagement.Services;
using LibraryManagement.Services.BookFiles;
using LibraryManagement.Services.ProfilePhotos;
using LibraryManagement.Services.Implementations;
using LibraryManagement.Services.Interfaces;
using LibraryManagement.Realtime;
using Microsoft.EntityFrameworkCore;

using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;

using System.Text;
using System.Text.Json.Serialization;

var builder = WebApplication.CreateBuilder(args);

// Write application logs to stdout.
builder.Logging.ClearProviders();
builder.Logging.AddConsole();

// ==================================================
// CONTROLLERS
// ==================================================
//controllers
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.ReferenceHandler =
            ReferenceHandler.IgnoreCycles;
    });

// ==================================================
// CORS
// ==================================================


var allowedOrigins = new List<string>
{
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "https://astounding-quokka-a67be2.netlify.app",
    "https://librarymangementborrows.netlify.app"
};

if (builder.Environment.IsDevelopment())
{
    // The mobile app (LibraryManagement.Mobile) opened in a browser through Expo's web preview.
    // Native Android/iOS apps are not subject to CORS, so production needs none of these.
    allowedOrigins.AddRange(
        "http://localhost:8081",
        "http://127.0.0.1:8081",
        "http://localhost:19006");
}

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        policy.WithOrigins(allowedOrigins.ToArray())
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

// ==================================================
// DATABASE
// ==================================================

if (builder.Environment.IsProduction())
{
    // Production: Neon PostgreSQL on Render
    var connectionString =
        DatabaseConnection.Resolve(builder.Configuration);

    builder.Services.AddDbContext<ApplicationDbContext>(options =>
        options.UseNpgsql(
            connectionString,
            npgsql => npgsql.EnableRetryOnFailure(
                maxRetryCount: 3,
                maxRetryDelay: TimeSpan.FromSeconds(5),
                errorCodesToAdd: null)));
}
else
{
    // Local development: SQLite
    var connectionString =
        builder.Configuration.GetConnectionString("DefaultConnection");

    if (string.IsNullOrWhiteSpace(connectionString))
    {
        throw new InvalidOperationException(
            "SQLite connection string is missing.");
    }

    builder.Services.AddDbContext<ApplicationDbContext>(options =>
        options.UseSqlite(connectionString));
}

// ==================================================
// REPOSITORIES
// ==================================================

builder.Services.AddScoped<IAuthRepository, AuthRepository>();
builder.Services.AddScoped<ILoginHistoryRepository, LoginHistoryRepository>();
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<IBookRepository, BookRepository>();
builder.Services.AddScoped<IAuthorRepository, AuthorRepository>();
builder.Services.AddScoped<ICategoryRepository, CategoryRepository>();

builder.Services.AddScoped<
    IBorrowTransactionRepository,
    BorrowTransactionRepository>();

// ==================================================
// SERVICES
// ==================================================

builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<ISessionService, SessionService>();
builder.Services.AddSingleton<ILoginActivityEventBus, LoginActivityEventBus>();
builder.Services.AddScoped<ILoginHistoryService, LoginHistoryService>();
builder.Services.AddScoped<IBorrowService, BorrowService>();

// Borrowing period, fine rate and time zone (section "Borrowing" in configuration).
builder.Services.Configure<BorrowingOptions>(
    builder.Configuration.GetSection(BorrowingOptions.SectionName));
builder.Services.AddSingleton<BorrowingPolicy>();

// Email notifications: due reminders, overdue notices, book availability
// (section "Notifications"). The scheduler runs in the background.
builder.Services.Configure<NotificationOptions>(
    builder.Configuration.GetSection(NotificationOptions.SectionName));
builder.Services.AddScoped<INotificationDispatcher, NotificationDispatcher>();
builder.Services.AddScoped<ILoanNotificationService, LoanNotificationService>();
builder.Services.AddScoped<IAvailabilityService, AvailabilityService>();
builder.Services.AddHostedService<NotificationBackgroundService>();

// Complete PDF reading copies of books (section "BookFiles"). The bytes go to file storage,
// the database only keeps a reference.
builder.Services.Configure<BookFileOptions>(
    builder.Configuration.GetSection(BookFileOptions.SectionName));
builder.Services.AddSingleton<IBookFileStorage, LocalBookFileStorage>();

// User profile photos (section "ProfilePhotos"). Stored securely outside static web roots.
builder.Services.Configure<ProfilePhotoOptions>(
    builder.Configuration.GetSection(ProfilePhotoOptions.SectionName));
builder.Services.AddSingleton<IProfilePhotoStorage, LocalProfilePhotoStorage>();

// Google sign-in (section "GoogleAuth").
builder.Services.Configure<GoogleAuthOptions>(
    builder.Configuration.GetSection(GoogleAuthOptions.SectionName));

// Forgot / reset password (section "PasswordReset").
builder.Services.Configure<PasswordResetOptions>(
    builder.Configuration.GetSection(PasswordResetOptions.SectionName));
builder.Services.AddScoped<IPasswordResetService, PasswordResetService>();

// Per-IP limit for the forgot/reset endpoints. Read from configuration when the
// limiter is first built, so tests and deployments can change it.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsync(
            "{\"statusCode\":429,\"message\":\"Too many requests. Please wait a while and try again.\"}",
            token);
    };
});
builder.Services.AddOptions<Microsoft.AspNetCore.RateLimiting.RateLimiterOptions>()
    .Configure<IOptions<PasswordResetOptions>>((options, reset) =>
    {
        var limits = reset.Value;

        options.AddPolicy("password-reset", httpContext =>
            System.Threading.RateLimiting.RateLimitPartition.GetFixedWindowLimiter(
                httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new System.Threading.RateLimiting.FixedWindowRateLimiterOptions
                {
                    PermitLimit = Math.Max(1, limits.RequestsPerWindow),
                    Window = TimeSpan.FromMinutes(Math.Max(1, limits.RateLimitWindowMinutes)),
                    QueueLimit = 0
                }));
    });

// Gmail SMTP email (section "Email"; credentials only from user secrets / environment).
builder.Services.Configure<EmailSettings>(
    builder.Configuration.GetSection(EmailSettings.SectionName));
builder.Services.AddScoped<IEmailService, EmailService>();

// Dictionary lookups for the book preview (external API, cached in memory).
builder.Services.AddMemoryCache();
builder.Services.AddHttpClient<IDictionaryService, DictionaryService>(client =>
{
    client.BaseAddress = new Uri(
        builder.Configuration["Dictionary:BaseUrl"]
        ?? "https://api.dictionaryapi.dev/api/v2/entries/en/");
    client.Timeout = TimeSpan.FromSeconds(5);
    client.DefaultRequestHeaders.UserAgent.ParseAdd("LibraryManagement/1.0");
});

// ==================================================
// JWT TOKEN GENERATOR
// ==================================================

builder.Services.AddScoped<JwtTokenGenerator>();
builder.Services.AddHttpContextAccessor();

// ==================================================
// JWT AUTHENTICATION
// ==================================================

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        var key = builder.Configuration["Jwt:Key"];

        if (string.IsNullOrWhiteSpace(key))
        {
            throw new InvalidOperationException(
                "JWT Key is missing from appsettings.json.");
        }

        // A valid signature is not enough: the session named by the jti claim
        // must still be active (not revoked, not expired). This is what makes
        // a revoked device lose access on its very next request.
        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async context =>
            {
                var principal = context.Principal;
                var sessionId = principal?.FindFirst(
                    System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Jti)?.Value;

                if (!int.TryParse(
                        principal?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value,
                        out var userId) ||
                    string.IsNullOrWhiteSpace(sessionId) ||
                    !await context.HttpContext.RequestServices
                        .GetRequiredService<ISessionService>()
                        .ValidateAsync(userId, sessionId))
                {
                    context.Fail("The session is no longer active.");
                }
            }
        };

        options.TokenValidationParameters =
            new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidateAudience = true,
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,

                ValidIssuer = builder.Configuration["Jwt:Issuer"],
                ValidAudience = builder.Configuration["Jwt:Audience"],

                IssuerSigningKey = new SymmetricSecurityKey(
                    Encoding.UTF8.GetBytes(key))
            };
    });

// ==================================================
// AUTHORIZATION
// ==================================================

builder.Services.AddAuthorization();

// ==================================================
// SWAGGER
// ==================================================

builder.Services.AddEndpointsApiExplorer();

builder.Services.AddSwaggerGen(options =>
{
    options.AddSecurityDefinition(
        "Bearer",
        new OpenApiSecurityScheme
        {
            Name = "Authorization",
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            In = ParameterLocation.Header,
            Description = "Enter your JWT token. Example: Bearer {your-token}"
        });

    // Updated OpenAPI security reference syntax
    options.AddSecurityRequirement(document =>
        new OpenApiSecurityRequirement
        {
            [new OpenApiSecuritySchemeReference("Bearer", document)] = []
        });
});

// ==================================================
// BUILD APPLICATION
// ==================================================

var app = builder.Build();
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider
        .GetRequiredService<ApplicationDbContext>();

    try
    {
        //Console.WriteLine("===== DATABASE DIAGNOSTICS =====");

        //Console.WriteLine(
          //  $"Environment: {app.Environment.EnvironmentName}");

        //Console.WriteLine(
           // $"Provider: {db.Database.ProviderName}");

        var connection = db.Database.GetDbConnection();

       // Console.WriteLine(
         //   $"Database: {connection.Database}");

       // Console.WriteLine(
         //   $"Host: {connection.DataSource}");

        var connected = await db.Database.CanConnectAsync();

       // Console.WriteLine(
         //   $"Database Connected: {connected}");

       // Console.WriteLine("===== END DIAGNOSTICS =====");
    }
    catch (Exception ex)
    {
        Console.WriteLine("DATABASE ERROR:");
        Console.WriteLine(ex.ToString());
    }
}

var trustedProxyAddresses = builder.Configuration
    .GetSection("ForwardedHeaders:KnownProxies")
    .Get<string[]>() ?? [];

var trustedProxyIps = new HashSet<System.Net.IPAddress>
{
    System.Net.IPAddress.Loopback,
    System.Net.IPAddress.IPv6Loopback
};

foreach (var address in trustedProxyAddresses)
{
    if (System.Net.IPAddress.TryParse(address, out var proxyAddress))
    {
        trustedProxyIps.Add(proxyAddress);
    }
}

static System.Net.IPAddress NormalizeIp(
    System.Net.IPAddress address)
    => address.IsIPv4MappedToIPv6
        ? address.MapToIPv4()
        : address;

var forwardedHeaders = new ForwardedHeadersOptions
{
    ForwardedHeaders = 
        ForwardedHeaders.XForwardedFor |
        ForwardedHeaders.XForwardedProto,
    ForwardLimit = 1
};

foreach (var proxyAddress in trustedProxyIps)
{
    forwardedHeaders.KnownProxies.Add(proxyAddress);

    if (proxyAddress.AddressFamily ==
        System.Net.Sockets.AddressFamily.InterNetwork)
    {
        forwardedHeaders.KnownProxies.Add(
            proxyAddress.MapToIPv6());
    }
}

// X-Forwarded-For takes precedence. Accept X-Real-IP only from
// the directly connected, explicitly trusted proxy.
app.Use(async (context, next) =>
{
    var peer = context.Connection.RemoteIpAddress;

    var realIp =
        context.Request.Headers["X-Real-IP"].FirstOrDefault();

    var hasForwardedFor =
        !string.IsNullOrWhiteSpace(
            context.Request.Headers["X-Forwarded-For"].ToString());

    if (peer is not null &&
        trustedProxyIps.Contains(NormalizeIp(peer)) &&
        !hasForwardedFor &&
        System.Net.IPAddress.TryParse(realIp, out var clientIp))
    {
        context.Request.Headers["X-Forwarded-For"] =
            clientIp.ToString();
    }

    await next();
});

app.UseForwardedHeaders(forwardedHeaders);

// Fail fast with a clear message when no database is configured.
if (app.Environment.IsProduction())
{
    DatabaseConnection.Resolve(app.Configuration);
}

// PostgreSQL: applies pending EF Core migrations (additive; never drops or
// recreates tables). SQLite (local development) has no migrations: its schema
// is only created when the file is empty. Set Database:MigrateOnStartup=false
// to disable.
if (app.Configuration.GetValue("Database:MigrateOnStartup", true))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

    if (db.Database.IsNpgsql())
    {
        await db.Database.MigrateAsync();
    }
    else
    {
        await SqliteDevSchema.EnsureLatestAsync(db);
    }
}

// Adds books from Data/library-books.json that the database does not have yet.
// A problem with the file must not stop the API from starting.
if (app.Configuration.GetValue("Database:ImportBooksOnStartup", false))
{
    using var scope = app.Services.CreateScope();

    try
    {
        var added = await LibraryBooksImport.RunAsync(
            scope.ServiceProvider.GetRequiredService<ApplicationDbContext>(),
            Path.Combine(AppContext.BaseDirectory, LibraryBooksImport.RelativePath));

        app.Logger.LogInformation("Book import: {Count} book(s) added.", added);
    }
    catch (Exception ex)
    {
        app.Logger.LogError(ex, "Book import failed; no books were added.");
    }
}

// Loans made before due dates existed get one (fills empty due dates only).
{
    var borrowing = app.Configuration
        .GetSection(BorrowingOptions.SectionName).Get<BorrowingOptions>() ?? new BorrowingOptions();

    if (borrowing.BackfillDueDates)
    {
        using var scope = app.Services.CreateScope();
        var filled = await BorrowDueDateBackfill.RunAsync(
            scope.ServiceProvider.GetRequiredService<ApplicationDbContext>(),
            scope.ServiceProvider.GetRequiredService<BorrowingPolicy>());

        if (filled > 0)
        {
            app.Logger.LogInformation("Backfilled due dates for {Count} existing loan(s).", filled);
        }
    }
}

// ==================================================
// SWAGGER
// ==================================================

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// ==================================================
// HTTPS
// ==================================================

app.UseHttpsRedirection();

// ==================================================
// CORS
// ==================================================

app.UseRouting();
app.UseCors("AllowFrontend");
app.UseRateLimiter();

// ==================================================
// GLOBAL EXCEPTION HANDLER
// ==================================================

app.UseMiddleware<GlobalExceptionHandler>();

// ==================================================
// AUTHENTICATION
// ==================================================

app.UseAuthentication();

// ==================================================
// AUTHORIZATION
// ==================================================

app.UseAuthorization();

// ==================================================
// MAP CONTROLLERS
// ==================================================

app.MapControllers();

// ==================================================
// RUN APPLICATION
// ==================================================

app.Run();

// Exposed for WebApplicationFactory in integration tests
public partial class Program { }
