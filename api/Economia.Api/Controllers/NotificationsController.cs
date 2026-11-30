using Economia.Domain.Entities;
using Economia.Domain.Services;
using Economia.Infrastructure;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Text.RegularExpressions;

namespace Economia.Api.Controllers;

public record NotificationSettingsDto(
    bool Ativo, string Horario, bool NtfyAtivo, string NtfyServidor, string NtfyTopico,
    bool WhatsAppAtivo, string WhatsAppTelefone, string? WhatsAppChave,
    bool IncluirPendentes, bool IncluirDizimo, bool IncluirLimites, bool IncluirParcelas, bool IncluirAReceber,
    bool EnviarSemNovidades, bool PushAtivo, DateOnly? UltimoEnvio);

[ApiController, Route("api/notifications")]
public partial class NotificationsController(EconomiaDbContext db, IConfiguration cfg) : ControllerBase
{
    private const string Masked = "••••••";

    [GeneratedRegex(@"^([01]\d|2[0-3]):[0-5]\d$")] private static partial Regex HoraRx();
    [GeneratedRegex(@"^[A-Za-z0-9_-]{1,64}$")] private static partial Regex TopicRx();
    [GeneratedRegex(@"^\+?\d{8,15}$")] private static partial Regex PhoneRx();

    private bool Authorized(string? key) => key == cfg["Ingest:ApiKey"];

    private static NotificationSettingsDto ToDto(NotificationSettings s, bool revealKey) => new(
        s.Ativo, s.Horario, s.NtfyAtivo, s.NtfyServidor, s.NtfyTopico, s.WhatsAppAtivo, s.WhatsAppTelefone,
        revealKey ? s.WhatsAppChave : (s.WhatsAppChave.Length > 0 ? Masked : ""),
        s.IncluirPendentes, s.IncluirDizimo, s.IncluirLimites, s.IncluirParcelas, s.IncluirAReceber, s.EnviarSemNovidades, s.PushAtivo, s.UltimoEnvio);

    [HttpGet("settings")]
    public async Task<NotificationSettingsDto> Get() => ToDto(await db.NotificationSettings.AsNoTracking().FirstAsync(), revealKey: false);

    [HttpPut("settings")]
    public async Task<IActionResult> Put(NotificationSettingsDto d)
    {
        if (!HoraRx().IsMatch(d.Horario)) return BadRequest(new { error = "Horário inválido (use HH:mm)." });
        if (d.NtfyAtivo && !TopicRx().IsMatch(d.NtfyTopico)) return BadRequest(new { error = "Tópico do ntfy: use apenas letras, números, - e _ (até 64)." });
        if (!Uri.TryCreate(d.NtfyServidor, UriKind.Absolute, out var u) || (u.Scheme != "http" && u.Scheme != "https"))
            return BadRequest(new { error = "Servidor do ntfy inválido." });
        if (d.WhatsAppAtivo && !PhoneRx().IsMatch(d.WhatsAppTelefone.Replace(" ", ""))) return BadRequest(new { error = "Telefone inválido (ex.: +5511999999999)." });

        var s = await db.NotificationSettings.FirstAsync();
        s.Ativo = d.Ativo; s.Horario = d.Horario;
        s.NtfyAtivo = d.NtfyAtivo; s.NtfyServidor = d.NtfyServidor.TrimEnd('/'); s.NtfyTopico = d.NtfyTopico.Trim();
        s.WhatsAppAtivo = d.WhatsAppAtivo; s.WhatsAppTelefone = d.WhatsAppTelefone.Replace(" ", "");
        // A chave nunca volta para o navegador; mascarada/nula = manter a atual.
        if (d.WhatsAppChave is not null && d.WhatsAppChave != Masked) s.WhatsAppChave = d.WhatsAppChave.Trim();
        if (d.WhatsAppAtivo && s.WhatsAppChave.Length == 0) return BadRequest(new { error = "Informe a chave do CallMeBot." });
        s.IncluirPendentes = d.IncluirPendentes; s.IncluirDizimo = d.IncluirDizimo; s.IncluirLimites = d.IncluirLimites;
        s.IncluirParcelas = d.IncluirParcelas; s.IncluirAReceber = d.IncluirAReceber; s.EnviarSemNovidades = d.EnviarSemNovidades; s.PushAtivo = d.PushAtivo;
        await db.SaveChangesAsync();
        return NoContent();
    }

    private async Task<Digest> BuildDigest(NotificationSettings s, DateOnly hoje)
    {
        var mes = new DateOnly(hoje.Year, hoje.Month, 1);
        var pendentes = s.IncluirPendentes ? await db.Transactions.CountAsync(t => !t.Classificada && t.Tipo == TransactionKind.Saida) : 0;

        decimal dizimo = 0;
        if (s.IncluirDizimo)
        {
            var ts = await db.TithingSettings.AsNoTracking().FirstAsync();
            var pays = await db.TithePayments.AsNoTracking().Where(p => p.Mes.Year == mes.Year && p.Mes.Month == mes.Month).ToListAsync();
            dizimo = TithingService.Summarize(mes, await db.IncomeAsync(mes, ts), 0, ts, pays).Pendente;
        }

        var limites = new List<LimitAlert>();
        if (s.IncluirLimites)
        {
            var cls = await db.Classifications.AsNoTracking().Where(c => c.Ativa && c.LimiteMensal != null && !c.PagoPorOutro).ToListAsync();
            var splits = await db.Transactions.AsNoTracking()
                .Where(t => t.Tipo == TransactionKind.Saida && t.Data.Year == mes.Year && t.Data.Month == mes.Month)
                .SelectMany(t => t.Splits).Select(x => new { x.ClassificationId, x.Valor }).ToListAsync();
            foreach (var c in cls)
            {
                var u = BudgetService.Usage(c, splits.Where(x => x.ClassificationId == c.Id).Sum(x => x.Valor));
                if (u.Percentual is { } p) limites.Add(new(c.Nome, p, u.Status));
            }
        }

        var parcelas = new List<UpcomingInstallment>();
        if (s.IncluirParcelas)
        {
            var plans = await db.InstallmentPlans.AsNoTracking().ToListAsync();
            parcelas = plans.SelectMany(InstallmentService.Schedule)
                .Where(x => x.Data >= hoje && x.Data <= hoje.AddDays(7))
                .Select(x => new UpcomingInstallment(x.Descricao, x.Data, x.Numero, x.Total, x.Valor)).ToList();
        }

        var aReceber = s.IncluirAReceber
            ? await db.TransactionSplits.AsNoTracking().Where(x => x.Classification!.PagoPorOutro && !x.Recebido).SumAsync(x => (decimal?)x.Valor) ?? 0 : 0;

        return DigestService.Build(new DigestInput(pendentes, dizimo, limites, parcelas, aReceber, hoje), s);
    }

    private static DateOnly Today(string? today) => DateOnly.TryParse(today, out var d) ? d : DateOnly.FromDateTime(DateTime.Today);

    /// <summary>Prévia para a tela (sem segredos).</summary>
    [HttpGet("preview")]
    public async Task<Digest> Preview(string? today) => await BuildDigest(await db.NotificationSettings.AsNoTracking().FirstAsync(), Today(today));

    /// <summary>Usado pelo serviço de sync: configurações completas (com a chave) + resumo pronto.</summary>
    [HttpGet("dispatch"), Microsoft.AspNetCore.Authorization.AllowAnonymous]
    public async Task<IActionResult> Dispatch([FromHeader(Name = "X-Api-Key")] string? key, string? today)
    {
        if (!Authorized(key)) return Unauthorized();
        var s = await PushController.EnsureVapid(db);
        var subs = await db.PushSubscriptions.AsNoTracking().Select(p => new { p.Id, p.Endpoint, p.P256dh, p.Auth }).ToListAsync();
        return Ok(new
        {
            settings = ToDto(s, revealKey: true),
            digest = await BuildDigest(s, Today(today)),
            push = new { publica = s.VapidPublica, privada = s.VapidPrivada, assinaturas = subs },
        });
    }

    [HttpPost("sent"), Microsoft.AspNetCore.Authorization.AllowAnonymous]
    public async Task<IActionResult> MarkSent([FromHeader(Name = "X-Api-Key")] string? key, string today)
    {
        if (!Authorized(key)) return Unauthorized();
        if (!DateOnly.TryParse(today, out var d)) return BadRequest(new { error = "today inválido." });
        var s = await db.NotificationSettings.FirstAsync();
        s.UltimoEnvio = d; await db.SaveChangesAsync();
        return NoContent();
    }
}
