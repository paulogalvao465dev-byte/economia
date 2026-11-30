using Economia.Domain.Entities;

namespace Economia.Domain.Services;

public record LimitAlert(string Nome, decimal Percentual, LimitStatus Status);
public record UpcomingInstallment(string Descricao, DateOnly Data, int Numero, int Total, decimal Valor);

public record DigestInput(
    int Pendentes, decimal DizimoPendente,
    IReadOnlyList<LimitAlert> Limites, IReadOnlyList<UpcomingInstallment> Parcelas,
    decimal AReceber, DateOnly Hoje);

public record Digest(string Titulo, IReadOnlyList<string> Linhas, bool Vazio)
{
    public string Texto => string.Join("\n", Linhas);
}

public static class DigestService
{
    public static string Brl(decimal v)
    {
        // Formatação manual: não depende de ICU/cultura instalada no servidor.
        var s = Math.Abs(v).ToString("N2", System.Globalization.CultureInfo.InvariantCulture);
        s = s.Replace(',', '\u0001').Replace('.', ',').Replace('\u0001', '.');
        return (v < 0 ? "-R$ " : "R$ ") + s;
    }

    public static Digest Build(DigestInput i, NotificationSettings s)
    {
        var l = new List<string>();

        if (s.IncluirPendentes && i.Pendentes > 0)
            l.Add(i.Pendentes == 1 ? "📥 1 lançamento aguardando classificação" : $"📥 {i.Pendentes} lançamentos aguardando classificação");

        if (s.IncluirDizimo && i.DizimoPendente > 0)
            l.Add($"🙏 Dízimo pendente: {Brl(i.DizimoPendente)}");

        if (s.IncluirLimites)
            foreach (var a in i.Limites.Where(a => a.Status != LimitStatus.Ok).OrderByDescending(a => a.Percentual))
                l.Add(a.Status == LimitStatus.Estourado
                    ? $"🔴 {a.Nome}: limite estourado ({a.Percentual:0}%)"
                    : $"🟠 {a.Nome}: {a.Percentual:0}% do limite");

        if (s.IncluirParcelas)
            foreach (var p in i.Parcelas.OrderBy(p => p.Data))
            {
                var dias = p.Data.DayNumber - i.Hoje.DayNumber;
                var quando = dias <= 0 ? "hoje" : dias == 1 ? "amanhã" : $"em {dias} dias";
                l.Add($"💳 {p.Descricao} {p.Numero}/{p.Total}: {Brl(p.Valor)} {quando}");
            }

        if (s.IncluirAReceber && i.AReceber > 0)
            l.Add($"💸 A receber de outras pessoas: {Brl(i.AReceber)}");

        if (l.Count == 0) return new("Economia — tudo em dia", ["✅ Nada pendente hoje."], true);
        return new("Economia — resumo de hoje", l, false);
    }
}
