using Economia.Domain.Entities;

namespace Economia.Domain.Services;

public record TitheSummary(DateOnly Mes, decimal Renda, decimal Devido, decimal Pago, decimal Pendente, decimal Ofertas);

public static class TithingService
{
    public static decimal Due(decimal renda, decimal percentual) =>
        Math.Round(Math.Max(renda, 0) * percentual / 100m, 2, MidpointRounding.AwayFromZero);

    /// <param name="rendaBruta">Soma das entradas elegíveis do mês.</param>
    /// <param name="descontos">Descontos (INSS/IR) usados só quando a base é Líquida.</param>
    public static TitheSummary Summarize(DateOnly mes, decimal rendaBruta, decimal descontos,
        TithingSettings s, IEnumerable<TithePayment> pagamentos)
    {
        var renda = s.Base == TitheBase.Liquida ? rendaBruta - descontos : rendaBruta;
        var devido = Due(renda, s.Percentual);
        var doMes = pagamentos.Where(p => p.Mes.Year == mes.Year && p.Mes.Month == mes.Month).ToList();
        var pago = doMes.Where(p => p.Tipo == TitheKind.Dizimo).Sum(p => p.Valor);
        var ofertas = doMes.Where(p => p.Tipo == TitheKind.Oferta).Sum(p => p.Valor);
        return new(mes, renda, devido, pago, Math.Max(devido - pago, 0), ofertas);
    }
}
