using Economia.Domain.Entities;
using Economia.Domain.Services;
using Economia.Infrastructure;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Economia.Api.Controllers;

public record ClassifyRequest(List<SplitInput> Splits, bool CriarRegra = false, string? Palavra = null);

[ApiController, Route("api")]
public class TransactionsController(EconomiaDbContext db) : ControllerBase
{
    [HttpGet("transactions")]
    public async Task<IEnumerable<Transaction>> List(string? month, int? accountId, int? classificationId)
    {
        var q = db.Transactions.AsNoTracking().Include(t => t.Splits).AsQueryable();
        if (DateOnly.TryParse(month + "-01", out var m))
            q = q.Where(t => t.Data.Year == m.Year && t.Data.Month == m.Month);
        if (accountId is not null) q = q.Where(t => t.AccountId == accountId);
        if (classificationId is not null) q = q.Where(t => t.Splits.Any(s => s.ClassificationId == classificationId));
        return await q.OrderByDescending(t => t.Data).ThenByDescending(t => t.Id).ToListAsync();
    }

    [HttpPost("transactions")]
    public async Task<ActionResult<Transaction>> Create(Transaction t)
    {
        t.Splits = []; t.Classificada = false;
        db.Transactions.Add(t); await db.SaveChangesAsync();
        return Ok(t);
    }

    [HttpDelete("transactions/{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var t = await db.Transactions.FindAsync(id);
        if (t is null) return NotFound();
        db.Transactions.Remove(t); await db.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>Caixa de entrada: lançamentos de saída sem classificação, com sugestão por regra.</summary>
    [HttpGet("inbox")]
    public async Task<object> Inbox(string? day)
    {
        var q = db.Transactions.AsNoTracking().Where(t => !t.Classificada && t.Tipo == TransactionKind.Saida);
        if (DateOnly.TryParse(day, out var d)) q = q.Where(t => t.Data == d);
        var items = await q.OrderByDescending(t => t.Data).ToListAsync();
        var rules = await db.ClassificationRules.AsNoTracking().ToListAsync();
        var groups = items.GroupBy(t => t.Data).Select(g => new
        {
            data = g.Key,
            itens = g.Select(t => new
            {
                transacao = t,
                sugestaoClassificationId = rules.FirstOrDefault(r =>
                    t.Descricao.Contains(r.Palavra, StringComparison.OrdinalIgnoreCase))?.ClassificationId
            })
        });
        return new { pendentes = items.Count, dias = groups };
    }

    /// <summary>Classifica (1 ou N classificações com rateio).</summary>
    [HttpPost("transactions/{id:int}/classify")]
    public async Task<IActionResult> Classify(int id, ClassifyRequest req)
    {
        var t = await db.Transactions.Include(x => x.Splits).FirstOrDefaultAsync(x => x.Id == id);
        if (t is null) return NotFound();
        try { SplitService.Validate(t.Valor, req.Splits); }
        catch (ArgumentException ex) { return BadRequest(new { error = ex.Message }); }

        var ids = req.Splits.Select(s => s.ClassificationId).ToList();
        if (await db.Classifications.CountAsync(c => ids.Contains(c.Id)) != ids.Count)
            return BadRequest(new { error = "Classificação inexistente." });

        db.TransactionSplits.RemoveRange(t.Splits);
        t.Splits = req.Splits.Select(s => new TransactionSplit { ClassificationId = s.ClassificationId, Valor = s.Valor }).ToList();
        t.Classificada = true;
        if (req.CriarRegra && !string.IsNullOrWhiteSpace(req.Palavra) && req.Splits.Count == 1)
            db.ClassificationRules.Add(new ClassificationRule { Palavra = req.Palavra.Trim(), ClassificationId = req.Splits[0].ClassificationId });
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("transactions/split-percent")]
    public ActionResult<List<SplitInput>> ByPercent(decimal valor, List<PercentPart> partes)
    {
        try { return SplitService.ByPercent(valor, partes.Select(p => (p.ClassificationId, p.Percent)).ToList()); }
        catch (ArgumentException ex) { return BadRequest(new { error = ex.Message }); }
    }

    public record PercentPart(int ClassificationId, decimal Percent);
}
