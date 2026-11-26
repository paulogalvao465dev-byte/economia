using Economia.Domain.Entities;
using Economia.Domain.Services;
using Economia.Infrastructure;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Economia.Api.Controllers;

public record TithePaymentRequest(DateOnly Mes, decimal Valor, DateOnly? Data, TitheKind Tipo);
public record TithingSettingsRequest(decimal Percentual, TitheBase Base, List<int> ClassificacoesRenda);

[ApiController, Route("api")]
public class ReportsController(EconomiaDbContext db) : ControllerBase
{
    private static DateOnly ParseMonth(string? m) =>
        DateOnly.TryParse(m + "-01", out var d) ? d : new DateOnly(DateTime.Today.Year, DateTime.Today.Month, 1);

    private async Task<decimal> Income(DateOnly mes, TithingSettings s)
    {
        var q = db.Transactions.AsNoTracking()
            .Where(t => t.Tipo == TransactionKind.Entrada && t.Data.Year == mes.Year && t.Data.Month == mes.Month);
        if (s.ClassificacoesRenda.Count > 0)
            q = q.Where(t => t.Splits.Any(x => s.ClassificacoesRenda.Contains(x.ClassificationId)));
        return await q.SumAsync(t => (decimal?)t.Valor) ?? 0;
    }

    [HttpGet("tithing/settings")]
    public async Task<TithingSettings> GetSettings() => await db.TithingSettings.AsNoTracking().FirstAsync();

    [HttpPut("tithing/settings")]
    public async Task<IActionResult> PutSettings(TithingSettingsRequest r)
    {
        if (r.Percentual is < 0 or > 100) return BadRequest(new { error = "Percentual inválido." });
        var s = await db.TithingSettings.FirstAsync();
        s.Percentual = r.Percentual; s.Base = r.Base; s.ClassificacoesRenda = r.ClassificacoesRenda;
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("tithing/{month}")]
    public async Task<TitheSummary> Tithe(string month, decimal descontos = 0)
    {
        var mes = ParseMonth(month);
        var s = await db.TithingSettings.AsNoTracking().FirstAsync();
        var pays = await db.TithePayments.AsNoTracking().Where(p => p.Mes.Year == mes.Year && p.Mes.Month == mes.Month).ToListAsync();
        return TithingService.Summarize(mes, await Income(mes, s), descontos, s, pays);
    }

    [HttpGet("tithing/payments")]
    public async Task<IEnumerable<TithePayment>> Payments() =>
        await db.TithePayments.AsNoTracking().OrderByDescending(p => p.Data).ToListAsync();

    [HttpPost("tithing/payments")]
    public async Task<TithePayment> AddPayment(TithePaymentRequest r)
    {
        var p = new TithePayment { Mes = new(r.Mes.Year, r.Mes.Month, 1), Valor = r.Valor, Data = r.Data ?? DateOnly.FromDateTime(DateTime.Today), Tipo = r.Tipo };
        db.TithePayments.Add(p); await db.SaveChangesAsync();
        return p;
    }

    [HttpDelete("tithing/payments/{id:int}")]
    public async Task<IActionResult> DeletePayment(int id)
    {
        var p = await db.TithePayments.FindAsync(id);
        if (p is null) return NotFound();
        db.TithePayments.Remove(p); await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("dashboard")]
    public async Task<object> Dashboard(string? month)
    {
        var mes = ParseMonth(month);
        var settings = await db.TithingSettings.AsNoTracking().FirstAsync();
        var txs = await db.Transactions.AsNoTracking().Include(t => t.Splits)
            .Where(t => t.Data.Year == mes.Year && t.Data.Month == mes.Month).ToListAsync();
        var cls = await db.Classifications.AsNoTracking().Where(c => c.Ativa).ToListAsync();

        var entradas = txs.Where(t => t.Tipo == TransactionKind.Entrada).Sum(t => t.Valor);
        var saidas = txs.Where(t => t.Tipo == TransactionKind.Saida).Sum(t => t.Valor);
        var splits = txs.Where(t => t.Tipo == TransactionKind.Saida).SelectMany(t => t.Splits).ToList();
        var naoClassificado = txs.Where(t => t.Tipo == TransactionKind.Saida && !t.Classificada).Sum(t => t.Valor);

        var porClassificacao = cls.Select(c =>
        {
            var gasto = splits.Where(s => s.ClassificationId == c.Id).Sum(s => s.Valor);
            var u = BudgetService.Usage(c, gasto);
            return new { c.Id, c.Nome, c.Cor, c.Icone, c.PagoPorOutro, gastoBruto = gasto, u.Gasto, u.Limite, u.Percentual, status = u.Status.ToString(), c.ReservaMensal };
        }).Where(x => x.gastoBruto > 0 || x.Limite != null || x.ReservaMensal != null).ToList();

        var aReceber = splits.Where(s => !s.Recebido && cls.Any(c => c.Id == s.ClassificationId && c.PagoPorOutro)).Sum(s => s.Valor);
        var pays = await db.TithePayments.AsNoTracking().Where(p => p.Mes.Year == mes.Year && p.Mes.Month == mes.Month).ToListAsync();
        var dizimo = TithingService.Summarize(mes, await Income(mes, settings), 0, settings, pays);
        var pendentes = await db.Transactions.CountAsync(t => !t.Classificada && t.Tipo == TransactionKind.Saida);

        return new
        {
            mes = mes.ToString("yyyy-MM"), entradas, saidas, saldo = entradas - saidas,
            gastoProprio = porClassificacao.Where(x => !x.PagoPorOutro).Sum(x => x.Gasto) + naoClassificado,
            naoClassificado, aReceber, pendentesClassificacao = pendentes, porClassificacao, dizimo
        };
    }

    [HttpGet("installments/schedule")]
    public async Task<object> Schedule(int months = 12)
    {
        var plans = await db.InstallmentPlans.AsNoTracking().ToListAsync();
        var start = new DateOnly(DateTime.Today.Year, DateTime.Today.Month, 1);
        return Enumerable.Range(0, months).Select(i => start.AddMonths(i)).Select(m =>
        {
            var items = InstallmentService.ForMonth(plans, m).ToList();
            return new { mes = m.ToString("yyyy-MM"), total = items.Sum(x => x.Valor), itens = items };
        });
    }

    [HttpGet("recurring/suggestions")]
    public async Task<IEnumerable<RecurringSuggestion>> Suggestions()
    {
        var txs = await db.Transactions.AsNoTracking().ToListAsync();
        var existing = await db.RecurringExpenses.AsNoTracking().Select(r => r.Descricao.ToUpper()).ToListAsync();
        return RecurringService.Detect(txs).Where(s => !existing.Contains(s.Descricao));
    }

    /// <summary>Comprometido por mês: recorrentes + parcelas; livre = renda média - comprometido.</summary>
    [HttpGet("projection")]
    public async Task<object> Projection(int months = 12)
    {
        var plans = await db.InstallmentPlans.AsNoTracking().ToListAsync();
        var rec = await db.RecurringExpenses.AsNoTracking().ToListAsync();
        var since = new DateOnly(DateTime.Today.Year, DateTime.Today.Month, 1).AddMonths(-3);
        var recent = await db.Transactions.AsNoTracking().Where(t => t.Data >= since && t.Tipo == TransactionKind.Entrada).ToListAsync();
        var rendaMedia = recent.Count == 0 ? 0 : recent.Sum(t => t.Valor) / 3m;
        var start = new DateOnly(DateTime.Today.Year, DateTime.Today.Month, 1);

        return Enumerable.Range(0, months).Select(i => start.AddMonths(i)).Select(m =>
        {
            var parcelas = InstallmentService.ForMonth(plans, m).Sum(x => x.Valor);
            var recorrentes = RecurringService.ForMonth(rec.Where(r => r.Tipo == TransactionKind.Saida), m).Sum(x => x.Valor);
            var comprometido = parcelas + recorrentes;
            return new { mes = m.ToString("yyyy-MM"), parcelas, recorrentes, comprometido, rendaMedia, livre = rendaMedia - comprometido };
        });
    }

    [HttpGet("reimbursements")]
    public async Task<object> Reimbursements()
    {
        var rows = await db.TransactionSplits.AsNoTracking()
            .Where(s => s.Classification!.PagoPorOutro)
            .Select(s => new { s.Id, s.Valor, s.Recebido, s.Classification!.PayerId, Pessoa = s.Classification.Payer!.Nome })
            .ToListAsync();
        return rows.GroupBy(r => r.Pessoa ?? "—").Select(g => new
        {
            pessoa = g.Key, pendente = g.Where(x => !x.Recebido).Sum(x => x.Valor), recebido = g.Where(x => x.Recebido).Sum(x => x.Valor),
            itens = g.Select(x => new { x.Id, x.Valor, x.Recebido })
        });
    }

    [HttpPost("reimbursements/{splitId:int}/received")]
    public async Task<IActionResult> MarkReceived(int splitId, bool recebido = true)
    {
        var s = await db.TransactionSplits.FindAsync(splitId);
        if (s is null) return NotFound();
        s.Recebido = recebido; await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("reserves/summary")]
    public async Task<object> ReserveSummary()
    {
        var entries = await db.ReserveEntries.AsNoTracking().ToListAsync();
        var cls = await db.Classifications.AsNoTracking().Where(c => c.ReservaMensal != null).ToListAsync();
        return cls.Select(c => new { c.Id, c.Nome, c.Cor, c.Icone, metaMensal = c.ReservaMensal, saldo = entries.Where(e => e.ClassificationId == c.Id).Sum(e => e.Valor) });
    }
}
