using Economia.Domain.Entities;
using Economia.Domain.Services;
using Economia.Infrastructure;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Economia.Api.Controllers;

public record PushKeys(string P256dh, string Auth);
public record PushSubscribeRequest(string Endpoint, PushKeys Keys, string? Dispositivo);
public record PushUnsubscribeRequest(string Endpoint);

[ApiController, Route("api/push")]
public class PushController(EconomiaDbContext db, IConfiguration cfg) : ControllerBase
{
    /// <summary>Gera o par VAPID na primeira vez (não exige configuração manual).</summary>
    internal static async Task<NotificationSettings> EnsureVapid(EconomiaDbContext db)
    {
        var s = await db.NotificationSettings.FirstAsync();
        if (s.VapidPublica.Length == 0)
        {
            (s.VapidPublica, s.VapidPrivada) = VapidService.Generate();
            await db.SaveChangesAsync();
        }
        return s;
    }

    [HttpGet("status")]
    public async Task<object> Status() => new { publicKey = (await EnsureVapid(db)).VapidPublica, dispositivos = await db.PushSubscriptions.CountAsync() };

    [HttpPost("subscribe")]
    public async Task<IActionResult> Subscribe(PushSubscribeRequest r)
    {
        if (!Uri.TryCreate(r.Endpoint, UriKind.Absolute, out var u) || u.Scheme != "https") return BadRequest(new { error = "Endpoint inválido." });
        if (string.IsNullOrWhiteSpace(r.Keys?.P256dh) || string.IsNullOrWhiteSpace(r.Keys.Auth)) return BadRequest(new { error = "Chaves ausentes." });
        var sub = await db.PushSubscriptions.FirstOrDefaultAsync(p => p.Endpoint == r.Endpoint);
        if (sub is null) db.PushSubscriptions.Add(sub = new PushSubscriptionEntity { Endpoint = r.Endpoint });
        sub.P256dh = r.Keys.P256dh; sub.Auth = r.Keys.Auth; sub.Dispositivo = (r.Dispositivo ?? "Celular")[..Math.Min((r.Dispositivo ?? "Celular").Length, 80)];
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("unsubscribe")]
    public async Task<IActionResult> Unsubscribe(PushUnsubscribeRequest r)
    {
        var sub = await db.PushSubscriptions.FirstOrDefaultAsync(p => p.Endpoint == r.Endpoint);
        if (sub is not null) { db.PushSubscriptions.Remove(sub); await db.SaveChangesAsync(); }
        return NoContent();
    }

    /// <summary>Serviço de sync remove inscrições que o serviço de push informou como expiradas (404/410).</summary>
    [HttpDelete("subscriptions/{id:int}"), AllowAnonymous]
    public async Task<IActionResult> DeleteSubscription(int id, [FromHeader(Name = "X-Api-Key")] string? key)
    {
        if (key != cfg["Ingest:ApiKey"]) return Unauthorized();
        var sub = await db.PushSubscriptions.FindAsync(id);
        if (sub is not null) { db.PushSubscriptions.Remove(sub); await db.SaveChangesAsync(); }
        return NoContent();
    }
}
