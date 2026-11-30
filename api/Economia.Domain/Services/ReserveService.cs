using Economia.Domain.Entities;

namespace Economia.Domain.Services;

public record ReserveSummary(int ClassificationId, decimal? MetaMensal, decimal Saldo, decimal AportadoMes, decimal RetiradoMes, decimal FaltaNoMes, decimal? PercentualMes);

public static class ReserveService
{
    public static ReserveSummary Summarize(Classification c, IEnumerable<ReserveEntry> entries, DateOnly mes)
    {
        var mine = entries.Where(e => e.ClassificationId == c.Id).ToList();
        var doMes = mine.Where(e => e.Data.Year == mes.Year && e.Data.Month == mes.Month).ToList();
        var aportado = doMes.Where(e => e.Valor > 0).Sum(e => e.Valor);
        var retirado = -doMes.Where(e => e.Valor < 0).Sum(e => e.Valor);
        var meta = c.ReservaMensal is > 0 ? c.ReservaMensal : null;
        var falta = meta is null ? 0 : Math.Max(meta.Value - aportado, 0);
        var pct = meta is null ? (decimal?)null : Math.Round(aportado / meta.Value * 100m, 1);
        return new(c.Id, meta, mine.Sum(e => e.Valor), aportado, retirado, falta, pct);
    }

    /// <summary>Retirada não pode deixar o saldo da reserva negativo.</summary>
    public static void ValidateWithdrawal(decimal saldoAtual, decimal valor)
    {
        if (valor == 0) throw new ArgumentException("Informe um valor diferente de zero.");
        if (saldoAtual + valor < 0) throw new ArgumentException("Saldo da reserva insuficiente para essa retirada.");
    }
}
