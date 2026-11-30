using System.Threading.RateLimiting;
using Economia.Infrastructure;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// Chave interna entre a API e o serviço de sync: nunca aceitar o valor de exemplo fora de desenvolvimento.
if (!builder.Environment.IsDevelopment() && builder.Configuration["Ingest:ApiKey"] is null or "" or "troque-esta-chave")
    throw new InvalidOperationException("Defina Ingest__ApiKey (INGEST_API_KEY) com um valor secreto longo e aleatório.");

builder.Services.AddControllers().AddJsonOptions(o =>
    o.JsonSerializerOptions.ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles);
builder.Services.AddDbContext<EconomiaDbContext>(o => o.UseNpgsql(builder.Configuration.GetConnectionString("Default")));
builder.Services.AddMemoryCache();
// Passkeys: o RP ID precisa ser o domínio (sem porta) pelo qual o app é aberto; as origens são as URLs completas permitidas.
builder.Services.AddFido2(o =>
{
    o.ServerDomain = builder.Configuration["Auth:RpId"] ?? "localhost";
    o.ServerName = "Economia";
    o.Origins = (builder.Configuration.GetSection("Auth:Origins").Get<string[]>() is { Length: > 0 } og ? og : ["http://localhost:4200"]).ToHashSet();
});
builder.Services.AddOpenApi();

// Sessão por cookie httpOnly: o token nunca fica acessível ao JavaScript. A API é servida na MESMA origem do app (proxy).
builder.Services.AddDataProtection().SetApplicationName("economia")
    .PersistKeysToFileSystem(new DirectoryInfo(builder.Configuration["DataProtection:KeysPath"] ?? "keys"));
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(o =>
{
    o.Cookie.Name = "economia.auth";
    o.Cookie.HttpOnly = true;
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest; // HTTPS atrás do proxy via X-Forwarded-Proto
    o.ExpireTimeSpan = TimeSpan.FromDays(90);
    o.SlidingExpiration = true;
    o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; };
    o.Events.OnRedirectToAccessDenied = c => { c.Response.StatusCode = 403; return Task.CompletedTask; };
});
// Por padrão TUDO exige login; exceções são marcadas com [AllowAnonymous].
builder.Services.AddAuthorizationBuilder().SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = 429;
    o.AddPolicy("login", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "?", _ => new FixedWindowRateLimiterOptions { PermitLimit = 8, Window = TimeSpan.FromMinutes(1) }));
});
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownIPNetworks.Clear(); o.KnownProxies.Clear(); // a API só é alcançável pelo proxy (porta não publicada)
});

var app = builder.Build();
app.UseForwardedHeaders();
if (app.Environment.IsDevelopment()) app.MapOpenApi().AllowAnonymous();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

if (app.Configuration.GetValue("Db:MigrateOnStart", true))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<EconomiaDbContext>();
    db.Database.Migrate();
    if (!db.Users.Any())
        app.Logger.LogWarning("Nenhum usuário cadastrado. Abra o app e crie a conta com o código de instalação: {Codigo}",
            Economia.Api.Controllers.AuthController.SetupCode(app.Configuration));
}
app.Run();

public partial class Program;
