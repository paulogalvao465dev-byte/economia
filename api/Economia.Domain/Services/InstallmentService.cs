using System.Text.RegularExpressions;
using Economia.Domain.Entities;

namespace Economia.Domain.Services;

public record InstallmentInfo(string DescricaoBase, int Atual, int Total);
public record ScheduledInstallment(int PlanId, string Descricao, DateOnly Data, int Numero, int Total, decimal Valor);

public static class InstallmentService
{
    // "PARC 03/10", "COMPRA X 3/10", "Parcela 3 de 10"
    private static readonly Regex Pattern = new(
        @"(?:parc(?:ela)?\.?\s*)?\b(\d{1,2})\s*(?:/|de)\s*(\d{1,2})\b",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    public static InstallmentInfo? Detect(string descricao)
    {
        var m = Pattern.Match(descricao);
        if (!m.Success) return null;
        int atual = int.Parse(m.Groups[1].Value), total = int.Parse(m.Groups[2].Value);
        if (total < 2 || atual < 1 || atual > total) return null;
        var @base = Regex.Replace(descricao.Remove(m.Index, m.Length), @"\s+", " ").Trim(' ', '-', '*');
        return new InstallmentInfo(@base, atual, total);
    }

    /// <summary>Parcelas ainda não lançadas (da atual em diante, inclusive).</summary>
    public static IEnumerable<ScheduledInstallment> Schedule(InstallmentPlan p)
    {
        for (int n = p.ParcelaAtual; n <= p.TotalParcelas; n++)
            yield return new(p.Id, p.Descricao, p.DataParcelaAtual.AddMonths(n - p.ParcelaAtual), n, p.TotalParcelas, p.ValorParcela);
    }

    public static IEnumerable<ScheduledInstallment> ForMonth(IEnumerable<InstallmentPlan> plans, DateOnly mes) =>
        plans.SelectMany(Schedule).Where(s => s.Data.Year == mes.Year && s.Data.Month == mes.Month);
}
