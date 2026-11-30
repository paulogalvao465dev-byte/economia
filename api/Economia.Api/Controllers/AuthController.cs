using System.Security.Claims;
using Economia.Domain.Entities;
using Economia.Domain.Services;
using Economia.Infrastructure;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;

namespace Economia.Api.Controllers;

public record SetupRequest(string Codigo, string Usuario, string Senha);
public record LoginRequest(string Usuario, string Senha);
public record ChangePasswordRequest(string Atual, string Nova);

[ApiController, Route("api/auth")]
public class AuthController(EconomiaDbContext db, IConfiguration cfg) : ControllerBase
{
    private static string? _generated;

    /// <summary>Código para criar a primeira conta. Vem de Auth__SetupCode ou é gerado e escrito no log ao iniciar.</summary>
    public static string SetupCode(IConfiguration cfg) =>
        cfg["Auth:SetupCode"] is { Length: > 0 } c ? c : _generated ??= Convert.ToHexString(RandomNumberGenerator.GetBytes(6));

    internal static async Task SignIn(HttpContext http, AppUser u) =>
        await http.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme,
            new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, u.Id.ToString()), new Claim(ClaimTypes.Name, u.Usuario)],
                CookieAuthenticationDefaults.AuthenticationScheme)),
            new AuthenticationProperties { IsPersistent = true });

    [HttpGet("status"), AllowAnonymous]
    public async Task<object> Status() => new
    {
        configurado = await db.Users.AnyAsync(),
        autenticado = User.Identity?.IsAuthenticated == true,
        usuario = User.Identity?.Name,
    };

    /// <summary>Cria a única conta. Só funciona enquanto não existe usuário e exige o código de instalação.</summary>
    [HttpPost("setup"), AllowAnonymous, EnableRateLimiting("login")]
    public async Task<IActionResult> Setup(SetupRequest r)
    {
        if (await db.Users.AnyAsync()) return Conflict(new { error = "O app já foi configurado." });
        if (!PasswordService.SecureEquals(r.Codigo?.Trim(), SetupCode(cfg))) return Unauthorized(new { error = "Código de instalação incorreto." });
        if (string.IsNullOrWhiteSpace(r.Usuario) || r.Usuario.Trim().Length < 3) return BadRequest(new { error = "Usuário muito curto." });
        if (PasswordService.Validate(r.Senha ?? "") is { } erro) return BadRequest(new { error = erro });

        var u = new AppUser { Usuario = r.Usuario.Trim().ToLowerInvariant(), SenhaHash = PasswordService.Hash(r.Senha!), WebAuthnId = RandomNumberGenerator.GetBytes(32) };
        db.Users.Add(u); await db.SaveChangesAsync();
        await SignIn(HttpContext, u);
        return Ok(new { usuario = u.Usuario });
    }

    [HttpPost("login"), AllowAnonymous, EnableRateLimiting("login")]
    public async Task<IActionResult> Login(LoginRequest r)
    {
        var u = await db.Users.FirstOrDefaultAsync();
        // Sempre calcula o hash (mesmo sem usuário/nome errado) para não vazar informação pelo tempo de resposta.
        var ok = PasswordService.Verify(r.Senha ?? "", u?.SenhaHash ?? FakeHash.Value);
        if (u is null || !ok || !string.Equals(u.Usuario, r.Usuario?.Trim(), StringComparison.OrdinalIgnoreCase))
            return Unauthorized(new { error = "Usuário ou senha incorretos." });
        await SignIn(HttpContext, u);
        return Ok(new { usuario = u.Usuario });
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout() { await HttpContext.SignOutAsync(); return NoContent(); }

    /// <summary>Usado pelo serviço de sync para validar a sessão do navegador (repassa o cookie).</summary>
    [HttpGet("me")]
    public object Me() => new { usuario = User.Identity?.Name };

    [HttpPost("change-password"), EnableRateLimiting("login")]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest r)
    {
        var u = await db.Users.FirstAsync();
        if (!PasswordService.Verify(r.Atual ?? "", u.SenhaHash)) return BadRequest(new { error = "Senha atual incorreta." });
        if (PasswordService.Validate(r.Nova ?? "") is { } erro) return BadRequest(new { error = erro });
        u.SenhaHash = PasswordService.Hash(r.Nova!); await db.SaveChangesAsync();
        return NoContent();
    }

    private static class FakeHash { public static readonly string Value = PasswordService.Hash("nao-existe-usuario"); }
}
