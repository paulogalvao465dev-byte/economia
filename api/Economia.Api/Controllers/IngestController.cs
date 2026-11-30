using Economia.Domain.Entities;
using Economia.Domain.Services;
using Economia.Infrastructure;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Economia.Api.Controllers;

public record IngestItem(string ExternalId, DateOnly Data, string Descricao, decimal Valor, TransactionKind Tipo);
public record IngestRequest(int? AccountId, string? BankAdapterKey, string? AccountExternalId, string? AccountName, AccountType? AccountType, List<IngestItem> Items);

[ApiController, Route("api/ingest"), Microsoft.AspNetCore.Authorization.AllowAnonymous] // autenticação própria: X-Api-Key
public class IngestController(EconomiaDbContext db, IConfiguration cfg) : ControllerBase
{
    [HttpPost("transactions")]
    public async Task<IActionResult> Ingest(IngestRequest req, [FromHeader(Name = "X-Api-Key")] string? key)
    {
        if (key != cfg["Ingest:ApiKey"]) return Unauthorized();

        var account = req.AccountId is { } aid ? await db.Accounts.FindAsync(aid) : null;
        if (account is null && req.BankAdapterKey is not null)
        {
            var bank = await db.Banks.FirstOrDefaultAsync(b => b.AdapterKey == req.BankAdapterKey)
                       ?? db.Banks.Add(new Bank { Nome = req.BankAdapterKey, AdapterKey = req.BankAdapterKey }).Entity;
            account = await db.Accounts.FirstOrDefaultAsync(a => a.Bank == bank && a.ExternalId == req.AccountExternalId);
            if (account is null)
            {
                account = new Account { Bank = bank, ExternalId = req.AccountExternalId, Nome = req.AccountName ?? bank.Nome, Tipo = req.AccountType ?? AccountType.Conta };
                db.Accounts.Add(account);
            }
            await db.SaveChangesAsync();
        }
        if (account is null) return BadRequest(new { error = "Conta não encontrada." });

        var existing = (await db.Transactions.Where(t => t.AccountId == account.Id).Select(t => t.ExternalId).ToListAsync()).ToHashSet();
        var rules = await db.ClassificationRules.AsNoTracking().ToListAsync();
        var plans = await db.InstallmentPlans.Where(p => p.AccountId == account.Id).ToListAsync();
        int added = 0, dup = 0;

        foreach (var i in req.Items)
        {
            if (!existing.Add(i.ExternalId)) { dup++; continue; }
            var tx = new Transaction { AccountId = account.Id, Data = i.Data, Descricao = i.Descricao, Valor = Math.Abs(i.Valor), Tipo = i.Tipo, ExternalId = i.ExternalId };

            if (i.Tipo == TransactionKind.Saida && InstallmentService.Detect(i.Descricao) is { } inst)
            {
                var plan = plans.FirstOrDefault(p => p.Descricao.Equals(inst.DescricaoBase, StringComparison.OrdinalIgnoreCase) && p.TotalParcelas == inst.Total);
                if (plan is null)
                {
                    plan = new InstallmentPlan { Descricao = inst.DescricaoBase, AccountId = account.Id, ValorParcela = tx.Valor, TotalParcelas = inst.Total };
                    db.InstallmentPlans.Add(plan); plans.Add(plan);
                }
                // Parcela atual do plano = a próxima ainda não lançada.
                if (inst.Atual + 1 > plan.ParcelaAtual)
                {
                    plan.ParcelaAtual = inst.Atual + 1;
                    plan.DataParcelaAtual = i.Data.AddMonths(1);
                    plan.ValorParcela = tx.Valor;
                }
                tx.InstallmentPlan = plan;
            }

            var rule = rules.FirstOrDefault(r => i.Descricao.Contains(r.Palavra, StringComparison.OrdinalIgnoreCase));
            if (rule is not null && i.Tipo == TransactionKind.Saida)
            {
                tx.Splits.Add(new TransactionSplit { ClassificationId = rule.ClassificationId, Valor = tx.Valor });
                tx.Classificada = true;
            }
            db.Transactions.Add(tx); added++;
        }
        await db.SaveChangesAsync();
        return Ok(new { added, duplicates = dup, accountId = account.Id });
    }
}
