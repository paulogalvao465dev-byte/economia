using Economia.Domain.Entities;
using Economia.Domain.Services;

namespace Economia.Tests;

public class InstallmentTests
{
    [Theory]
    [InlineData("MAGAZINE LUIZA PARC 03/10", "MAGAZINE LUIZA", 3, 10)]
    [InlineData("Amazon - Parcela 2 de 6", "Amazon", 2, 6)]
    [InlineData("LOJA X 1/12", "LOJA X", 1, 12)]
    public void Detects_installments(string d, string b, int a, int t)
    {
        var i = InstallmentService.Detect(d)!;
        Assert.Equal(b, i.DescricaoBase); Assert.Equal(a, i.Atual); Assert.Equal(t, i.Total);
    }

    [Theory]
    [InlineData("UBER TRIP")]
    [InlineData("PIX 15/03")]       // data, não parcela (atual 15 > total 3)
    [InlineData("ITEM 1/1")]
    public void Ignores_non_installments(string d) => Assert.Null(InstallmentService.Detect(d));

    [Fact]
    public void Schedule_projects_remaining_parcels_across_year_end()
    {
        var p = new InstallmentPlan { Id = 1, Descricao = "TV", ValorParcela = 100, TotalParcelas = 5, ParcelaAtual = 3, DataParcelaAtual = new(2026, 11, 28) };
        var s = InstallmentService.Schedule(p).ToList();
        Assert.Equal(3, s.Count);
        Assert.Equal(new DateOnly(2027, 1, 28), s[2].Data);
        Assert.Equal(5, s[2].Numero);
    }

    [Fact]
    public void Schedule_clamps_end_of_month()
    {
        var p = new InstallmentPlan { TotalParcelas = 2, ParcelaAtual = 1, DataParcelaAtual = new(2026, 1, 31), ValorParcela = 1 };
        Assert.Equal(new DateOnly(2026, 2, 28), InstallmentService.Schedule(p).Last().Data);
    }
}

public class TithingTests
{
    [Fact]
    public void Gross_ten_percent()
    {
        var s = new TithingSettings { Percentual = 10, Base = TitheBase.Bruta };
        var r = TithingService.Summarize(new(2026, 11, 1), 5000m, 800m, s,
            [new TithePayment { Mes = new(2026, 11, 1), Valor = 200, Tipo = TitheKind.Dizimo },
             new TithePayment { Mes = new(2026, 11, 1), Valor = 50, Tipo = TitheKind.Oferta }]);
        Assert.Equal(500m, r.Devido); Assert.Equal(300m, r.Pendente); Assert.Equal(50m, r.Ofertas);
    }

    [Fact]
    public void Net_base_subtracts_discounts_and_percent_is_configurable()
    {
        var s = new TithingSettings { Percentual = 12.5m, Base = TitheBase.Liquida };
        var r = TithingService.Summarize(new(2026, 11, 1), 5000m, 1000m, s, []);
        Assert.Equal(500m, r.Devido);
    }

    [Fact]
    public void Overpayment_leaves_zero_pending()
    {
        var s = new TithingSettings();
        var r = TithingService.Summarize(new(2026, 11, 1), 1000m, 0, s,
            [new TithePayment { Mes = new(2026, 11, 1), Valor = 150, Tipo = TitheKind.Dizimo }]);
        Assert.Equal(0m, r.Pendente);
    }
}

public class SplitTests
{
    [Fact] public void Valid_split_passes() => SplitService.Validate(100m, [new(1, 60m), new(2, 40m)]);

    [Fact] public void Wrong_sum_fails() =>
        Assert.Throws<ArgumentException>(() => SplitService.Validate(100m, [new(1, 60m), new(2, 30m)]));

    [Fact] public void Duplicate_classification_fails() =>
        Assert.Throws<ArgumentException>(() => SplitService.Validate(100m, [new(1, 50m), new(1, 50m)]));

    [Fact]
    public void Percent_split_puts_cent_remainder_on_last()
    {
        var r = SplitService.ByPercent(100m, [(1, 33.33m), (2, 33.33m), (3, 33.34m)]);
        Assert.Equal(100m, r.Sum(x => x.Valor));
        SplitService.Validate(100m, r);
    }
}

public class BudgetTests
{
    [Theory]
    [InlineData(79, LimitStatus.Ok)]
    [InlineData(80, LimitStatus.Atencao)]
    [InlineData(100, LimitStatus.Estourado)]
    public void Limit_thresholds(decimal gasto, LimitStatus st) =>
        Assert.Equal(st, BudgetService.Usage(new Classification { LimiteMensal = 100 }, gasto).Status);

    [Fact]
    public void Paid_by_other_does_not_consume_limit() =>
        Assert.Equal(0m, BudgetService.Usage(new Classification { LimiteMensal = 100, PagoPorOutro = true }, 500).Gasto);
}

public class RecurringTests
{
    [Fact]
    public void Clamps_day_and_respects_end_date()
    {
        var r = new RecurringExpense { Descricao = "Aluguel", Valor = 1000, Dia = 31, Inicio = new(2026, 1, 1), Fim = new(2026, 6, 30) };
        Assert.Equal(new DateOnly(2026, 2, 28), RecurringService.ForMonth([r], new(2026, 2, 1)).Single().Data);
        Assert.Empty(RecurringService.ForMonth([r], new(2026, 7, 1)));
    }

    [Fact]
    public void Detects_same_desc_and_value_over_three_months()
    {
        var txs = new[] { 1, 2, 3 }.Select(m => new Transaction { Descricao = "Netflix", Valor = 55.9m, Tipo = TransactionKind.Saida, Data = new(2026, m, 5) });
        Assert.Single(RecurringService.Detect(txs));
    }
}

public class ReserveTests
{
    private static ReserveEntry E(int cid, decimal v, int mes, int dia = 5) => new() { ClassificationId = cid, Valor = v, Data = new(2026, mes, dia) };

    [Fact]
    public void Summarizes_month_progress_and_total_balance()
    {
        var c = new Classification { Id = 1, ReservaMensal = 500 };
        var s = ReserveService.Summarize(c, [E(1, 500, 10), E(1, 300, 11), E(1, -50, 11), E(2, 999, 11)], new(2026, 11, 1));
        Assert.Equal(750m, s.Saldo);        // 500 + 300 - 50 (ignora outra classificação)
        Assert.Equal(300m, s.AportadoMes);
        Assert.Equal(50m, s.RetiradoMes);
        Assert.Equal(200m, s.FaltaNoMes);
        Assert.Equal(60m, s.PercentualMes);
    }

    [Fact]
    public void No_goal_means_no_percent()
    {
        var s = ReserveService.Summarize(new Classification { Id = 1 }, [E(1, 100, 11)], new(2026, 11, 1));
        Assert.Null(s.PercentualMes); Assert.Equal(0m, s.FaltaNoMes);
    }

    [Fact]
    public void Withdrawal_cannot_exceed_balance()
    {
        ReserveService.ValidateWithdrawal(100, -100);
        Assert.Throws<ArgumentException>(() => ReserveService.ValidateWithdrawal(100, -100.01m));
        Assert.Throws<ArgumentException>(() => ReserveService.ValidateWithdrawal(100, 0));
    }
}

public class DigestTests
{
    private static readonly DateOnly Hoje = new(2026, 11, 30);
    private static DigestInput Empty() => new(0, 0, [], [], 0, Hoje);

    [Theory]
    [InlineData(1234.5, "R$ 1.234,50")]
    [InlineData(0.9, "R$ 0,90")]
    [InlineData(1000000, "R$ 1.000.000,00")]
    [InlineData(-5, "-R$ 5,00")]
    public void Formats_brl_without_depending_on_culture(double v, string esperado) =>
        Assert.Equal(esperado, DigestService.Brl((decimal)v));

    [Fact]
    public void Empty_digest_is_flagged_so_it_can_be_skipped()
    {
        var d = DigestService.Build(Empty(), new NotificationSettings());
        Assert.True(d.Vazio);
    }

    [Fact]
    public void Includes_all_sections_in_order()
    {
        var i = new DigestInput(12, 803.5m,
            [new("Mercado", 180, LimitStatus.Estourado), new("Lazer", 85, LimitStatus.Atencao), new("Casa", 20, LimitStatus.Ok)],
            [new("NETFLIX", Hoje.AddDays(1), 3, 6, 55.9m)], 50, Hoje);
        var d = DigestService.Build(i, new NotificationSettings());
        Assert.False(d.Vazio);
        Assert.Equal(6, d.Linhas.Count); // pendentes, dízimo, 2 limites (Casa ok fica de fora), parcela, a receber
        Assert.Contains("12 lançamentos", d.Linhas[0]);
        Assert.Contains("R$ 803,50", d.Linhas[1]);
        Assert.Contains("Mercado: limite estourado (180%)", d.Linhas[2]); // pior primeiro
        Assert.Contains("NETFLIX 3/6: R$ 55,90 amanhã", d.Linhas[4]);
        Assert.Contains("R$ 50,00", d.Linhas[5]);
    }

    [Fact]
    public void Respects_section_toggles()
    {
        var i = new DigestInput(5, 100, [new("Mercado", 120, LimitStatus.Estourado)], [], 30, Hoje);
        var s = new NotificationSettings { IncluirPendentes = false, IncluirDizimo = false, IncluirLimites = false, IncluirAReceber = true };
        var d = DigestService.Build(i, s);
        Assert.Single(d.Linhas);
        Assert.Contains("A receber", d.Linhas[0]);
    }

    [Fact]
    public void Singular_and_installment_due_today()
    {
        var i = new DigestInput(1, 0, [], [new("TV", Hoje, 2, 10, 100)], 0, Hoje);
        var d = DigestService.Build(i, new NotificationSettings());
        Assert.Contains("1 lançamento aguardando", d.Linhas[0]);
        Assert.EndsWith("hoje", d.Linhas[1]);
    }
}

public class PasswordTests
{
    [Fact]
    public void Hash_verifies_and_salts_differ()
    {
        var a = PasswordService.Hash("uma-senha-forte-123", 1000);
        var b = PasswordService.Hash("uma-senha-forte-123", 1000);
        Assert.NotEqual(a, b);
        Assert.True(PasswordService.Verify("uma-senha-forte-123", a));
        Assert.False(PasswordService.Verify("outra-senha-aqui", a));
    }

    [Theory]
    [InlineData("")] [InlineData("v1.x.y.z")] [InlineData("lixo")] [InlineData("v1.1000.@@@.@@@")]
    public void Malformed_hash_never_verifies_nor_throws(string armazenado) =>
        Assert.False(PasswordService.Verify("qualquer", armazenado));

    [Fact]
    public void Enforces_minimum_length()
    {
        Assert.NotNull(PasswordService.Validate("curta"));
        Assert.Null(PasswordService.Validate("dez-letras!"));
    }

    [Fact]
    public void SecureEquals_handles_null() { Assert.False(PasswordService.SecureEquals(null, "x")); Assert.True(PasswordService.SecureEquals("ab", "ab")); }
}

public class VapidTests
{
    private static byte[] Dec(string s) => Convert.FromBase64String(s.Replace('-', '+').Replace('_', '/').PadRight((s.Length + 3) / 4 * 4, '='));

    [Fact]
    public void Generates_web_push_compatible_keys()
    {
        var (pub, priv) = VapidService.Generate();
        Assert.Equal(65, Dec(pub).Length); Assert.Equal(0x04, Dec(pub)[0]);
        Assert.Equal(32, Dec(priv).Length);
        Assert.DoesNotContain('=', pub + priv); Assert.DoesNotContain('+', pub + priv);
    }

    [Fact] public void Keys_are_unique() => Assert.NotEqual(VapidService.Generate().Publica, VapidService.Generate().Publica);
}
