using Economia.Domain.Entities;

namespace Economia.Domain.Services;

public record RecurringSuggestion(string Descricao, decimal Valor, int Dia, int Meses);

public static class RecurringService
{
    public static IEnumerable<(DateOnly Data, decimal Valor, string Descricao)> ForMonth(
        IEnumerable<RecurringExpense> items, DateOnly mes)
    {
        foreach (var r in items.Where(r => r.Ativo))
        {
            if (r.Periodicidade == Periodicity.Anual && r.Inicio.Month != mes.Month) continue;
            var dia = Math.Min(r.Dia, DateTime.DaysInMonth(mes.Year, mes.Month));
            var data = new DateOnly(mes.Year, mes.Month, dia);
            if (data < r.Inicio || (r.Fim is { } fim && data > fim)) continue;
            yield return (data, r.Valor, r.Descricao);
        }
    }

    /// <summary>Sugere recorrentes: mesma descrição e valor em ≥ minMeses meses distintos.</summary>
    public static IEnumerable<RecurringSuggestion> Detect(IEnumerable<Transaction> txs, int minMeses = 3) =>
        txs.Where(t => t.Tipo == TransactionKind.Saida && t.InstallmentPlanId is null)
           .GroupBy(t => (Desc: t.Descricao.Trim().ToUpperInvariant(), t.Valor))
           .Select(g => (g.Key, Meses: g.Select(t => (t.Data.Year, t.Data.Month)).Distinct().Count(), Dia: (int)g.Average(t => t.Data.Day)))
           .Where(x => x.Meses >= minMeses)
           .Select(x => new RecurringSuggestion(x.Key.Desc, x.Key.Valor, x.Dia, x.Meses));
}
