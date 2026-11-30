using System.Text.Json;
using Economia.Domain.Entities;
using Economia.Infrastructure;
using Fido2NetLib;
using Fido2NetLib.Objects;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Economia.Api.Controllers;

public record PasskeyLoginFinish(string Id, AuthenticatorAssertionRawResponse Resposta);

/// <summary>Login por biometria (WebAuthn/passkey). O desafio fica só em memória por 5 minutos e é de uso único.</summary>
[ApiController, Route("api/auth/passkeys")]
public class PasskeysController(EconomiaDbContext db, IFido2 fido2, IMemoryCache cache) : ControllerBase
{
    private static readonly TimeSpan Ttl = TimeSpan.FromMinutes(5);
    private ContentResult Json(string json) => Content(json, "application/json");

    [HttpGet]
    public async Task<object> List() => await db.Passkeys.AsNoTracking().OrderBy(p => p.CriadoEm)
        .Select(p => new { p.Id, p.Nome, p.CriadoEm, p.UltimoUso }).ToListAsync();

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var p = await db.Passkeys.FindAsync(id);
        if (p is null) return NotFound();
        db.Passkeys.Remove(p); await db.SaveChangesAsync();
        return NoContent();
    }

    // ---- cadastrar uma passkey neste aparelho (precisa estar logado) ----
    [HttpPost("register/options")]
    public async Task<IActionResult> RegisterOptions()
    {
        var u = await db.Users.FirstAsync();
        var existentes = (await db.Passkeys.AsNoTracking().Select(p => p.CredentialId).ToListAsync())
            .Select(id => new PublicKeyCredentialDescriptor(id)).ToList();
        var options = fido2.RequestNewCredential(new RequestNewCredentialParams
        {
            User = new Fido2User { Id = u.WebAuthnId, Name = u.Usuario, DisplayName = u.Usuario },
            ExcludeCredentials = existentes,
            AuthenticatorSelection = new AuthenticatorSelection
            {
                ResidentKey = ResidentKeyRequirement.Required,         // permite entrar só com a biometria, sem digitar usuário
                UserVerification = UserVerificationRequirement.Required, // exige digital/rosto/PIN
            },
            AttestationPreference = AttestationConveyancePreference.None,
        });
        cache.Set($"pk-reg:{u.Id}", options.ToJson(), Ttl);
        return Json(options.ToJson());
    }

    [HttpPost("register")]
    public async Task<IActionResult> Register([FromBody] AuthenticatorAttestationRawResponse resposta, [FromQuery] string? nome, CancellationToken ct)
    {
        var u = await db.Users.FirstAsync();
        if (!cache.TryGetValue($"pk-reg:{u.Id}", out string? json) || json is null) return BadRequest(new { error = "Desafio expirado. Tente de novo." });
        cache.Remove($"pk-reg:{u.Id}");
        var options = CredentialCreateOptions.FromJson(json);
        try
        {
            var cred = await fido2.MakeNewCredentialAsync(new MakeNewCredentialParams
            {
                AttestationResponse = resposta,
                OriginalOptions = options,
                IsCredentialIdUniqueToUserCallback = async (p, c) => !await db.Passkeys.AnyAsync(x => x.CredentialId == p.CredentialId, c),
            }, ct);
            db.Passkeys.Add(new Passkey
            {
                CredentialId = cred.Id, PublicKey = cred.PublicKey, SignCount = cred.SignCount, AaGuid = cred.AaGuid,
                Nome = string.IsNullOrWhiteSpace(nome) ? "Celular" : nome.Trim()[..Math.Min(nome.Trim().Length, 40)],
            });
            await db.SaveChangesAsync(ct);
            return NoContent();
        }
        catch (Fido2VerificationException e) { return BadRequest(new { error = $"Não foi possível verificar a passkey: {e.Message}" }); }
    }

    // ---- entrar com a biometria (sem estar logado) ----
    [HttpPost("login/options"), AllowAnonymous, EnableRateLimiting("login")]
    public IActionResult LoginOptions()
    {
        var options = fido2.GetAssertionOptions(new GetAssertionOptionsParams
        {
            AllowedCredentials = [], // credencial "descobrível": o próprio aparelho escolhe
            UserVerification = UserVerificationRequirement.Required,
        });
        var id = Guid.NewGuid().ToString("N");
        cache.Set($"pk-login:{id}", options.ToJson(), Ttl);
        return Json($"{{\"id\":\"{id}\",\"options\":{options.ToJson()}}}");
    }

    [HttpPost("login"), AllowAnonymous, EnableRateLimiting("login")]
    public async Task<IActionResult> Login(PasskeyLoginFinish req, CancellationToken ct)
    {
        const string generico = "Não foi possível entrar com a biometria.";
        if (!cache.TryGetValue($"pk-login:{req.Id}", out string? json) || json is null) return Unauthorized(new { error = "Desafio expirado. Tente de novo." });
        cache.Remove($"pk-login:{req.Id}"); // uso único
        var options = AssertionOptions.FromJson(json);

        var passkey = await db.Passkeys.FirstOrDefaultAsync(p => p.CredentialId == req.Resposta.RawId, ct);
        var u = await db.Users.FirstOrDefaultAsync(ct);
        if (passkey is null || u is null) return Unauthorized(new { error = generico });
        try
        {
            var r = await fido2.MakeAssertionAsync(new MakeAssertionParams
            {
                AssertionResponse = req.Resposta,
                OriginalOptions = options,
                StoredPublicKey = passkey.PublicKey,
                StoredSignatureCounter = passkey.SignCount,
                IsUserHandleOwnerOfCredentialIdCallback = (p, c) =>
                    Task.FromResult(p.UserHandle.AsSpan().SequenceEqual(u.WebAuthnId)),
            }, ct);
            passkey.SignCount = r.SignCount; passkey.UltimoUso = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
        }
        catch (Fido2VerificationException) { return Unauthorized(new { error = generico }); }

        await AuthController.SignIn(HttpContext, u);
        return Ok(new { usuario = u.Usuario });
    }
}
