using Economia.Domain.Entities;

namespace Economia.Domain.Services;

public enum LimitStatus { Ok, Atencao, Estourado }

public record ClassificationUsage(int ClassificationId, decimal Gasto, decimal? Limite, decimal? Percentual, LimitStatus Status);

public static class BudgetService
{
    public static ClassificationUsage Usage(Classification c, decimal gasto)
    {
        // Classificação paga por outro não consome o limite próprio.
        if (c.PagoPorOutro) gasto = 0;
        if (c.LimiteMensal is not > 0) return new(c.Id, gasto, null, null, LimitStatus.Ok);
        var pct = Math.Round(gasto / c.LimiteMensal.Value * 100m, 1);
        var status = pct >= 100 ? LimitStatus.Estourado : pct >= 80 ? LimitStatus.Atencao : LimitStatus.Ok;
        return new(c.Id, gasto, c.LimiteMensal, pct, status);
    }
}
