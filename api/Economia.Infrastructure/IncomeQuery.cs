using Economia.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Economia.Infrastructure;

public static class IncomeQuery
{
    /// <summary>Soma das entradas do mês que contam como renda para o dízimo (respeita as classificações configuradas).</summary>
    public static async Task<decimal> IncomeAsync(this EconomiaDbContext db, DateOnly mes, TithingSettings s)
    {
        var q = db.Transactions.AsNoTracking()
            .Where(t => t.Tipo == TransactionKind.Entrada && t.Data.Year == mes.Year && t.Data.Month == mes.Month);
        if (s.ClassificacoesRenda.Count > 0)
            q = q.Where(t => t.Splits.Any(x => s.ClassificacoesRenda.Contains(x.ClassificationId)));
        return await q.SumAsync(t => (decimal?)t.Valor) ?? 0;
    }
}
