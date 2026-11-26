using Economia.Domain.Entities;

namespace Economia.Domain.Services;

public record SplitInput(int ClassificationId, decimal Valor);

public static class SplitService
{
    /// <summary>Valida que os splits somam exatamente o valor da transação.</summary>
    public static void Validate(decimal valorTransacao, IReadOnlyList<SplitInput> splits)
    {
        if (splits.Count == 0) throw new ArgumentException("Informe ao menos uma classificação.");
        if (splits.Any(s => s.Valor <= 0)) throw new ArgumentException("Valores do rateio devem ser positivos.");
        if (splits.Select(s => s.ClassificationId).Distinct().Count() != splits.Count)
            throw new ArgumentException("Classificação repetida no rateio.");
        if (splits.Sum(s => s.Valor) != valorTransacao)
            throw new ArgumentException("A soma do rateio deve ser igual ao valor da transação.");
    }

    /// <summary>Divide por percentuais (somando 100), jogando o resto de centavos na última parte.</summary>
    public static List<SplitInput> ByPercent(decimal valor, IReadOnlyList<(int ClassificationId, decimal Percent)> parts)
    {
        if (parts.Sum(p => p.Percent) != 100m) throw new ArgumentException("Percentuais devem somar 100.");
        var result = new List<SplitInput>();
        decimal acc = 0;
        for (int i = 0; i < parts.Count; i++)
        {
            var v = i == parts.Count - 1 ? valor - acc : Math.Round(valor * parts[i].Percent / 100m, 2);
            acc += v;
            result.Add(new(parts[i].ClassificationId, v));
        }
        return result;
    }
}
