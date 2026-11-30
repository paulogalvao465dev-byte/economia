namespace Economia.Domain.Entities;

public enum AccountType { Conta, Cartao }
public enum TransactionKind { Entrada, Saida }
public enum TitheBase { Bruta, Liquida }
public enum TitheKind { Dizimo, Oferta }
public enum Periodicity { Mensal, Anual }

public class Bank
{
    public int Id { get; set; }
    public string Nome { get; set; } = "";
    public string AdapterKey { get; set; } = "generic";
}

public class Account
{
    public int Id { get; set; }
    public int BankId { get; set; }
    public Bank? Bank { get; set; }
    public AccountType Tipo { get; set; }
    public string Nome { get; set; } = "";
    public string? ExternalId { get; set; }
}

public class Payer
{
    public int Id { get; set; }
    public string Nome { get; set; } = "";
}

public class Classification
{
    public int Id { get; set; }
    public string Nome { get; set; } = "";
    public string Cor { get; set; } = "#6b7280";
    public string Icone { get; set; } = "label";
    public decimal? LimiteMensal { get; set; }
    public decimal? ReservaMensal { get; set; }
    public bool PagoPorOutro { get; set; }
    public int? PayerId { get; set; }
    public Payer? Payer { get; set; }
    public bool Ativa { get; set; } = true;
}

public class ClassificationRule
{
    public int Id { get; set; }
    public string Palavra { get; set; } = "";
    public int ClassificationId { get; set; }
}

public class Transaction
{
    public int Id { get; set; }
    public int AccountId { get; set; }
    public Account? Account { get; set; }
    public DateOnly Data { get; set; }
    public string Descricao { get; set; } = "";
    /// <summary>Valor sempre positivo; o sentido vem de <see cref="Tipo"/>.</summary>
    public decimal Valor { get; set; }
    public TransactionKind Tipo { get; set; }
    public string ExternalId { get; set; } = "";
    public int? InstallmentPlanId { get; set; }
    public InstallmentPlan? InstallmentPlan { get; set; }
    public int? RecurringExpenseId { get; set; }
    public bool Classificada { get; set; }
    public List<TransactionSplit> Splits { get; set; } = new();
}

public class TransactionSplit
{
    public int Id { get; set; }
    public int TransactionId { get; set; }
    public int ClassificationId { get; set; }
    public Classification? Classification { get; set; }
    public decimal Valor { get; set; }
    public bool Recebido { get; set; }
}

public class RecurringExpense
{
    public int Id { get; set; }
    public string Descricao { get; set; } = "";
    public decimal Valor { get; set; }
    public int Dia { get; set; } = 1;
    public Periodicity Periodicidade { get; set; }
    public DateOnly Inicio { get; set; }
    public DateOnly? Fim { get; set; }
    public TransactionKind Tipo { get; set; } = TransactionKind.Saida;
    public int? ClassificationId { get; set; }
    public bool Ativo { get; set; } = true;
}

public class InstallmentPlan
{
    public int Id { get; set; }
    public string Descricao { get; set; } = "";
    public int AccountId { get; set; }
    public decimal ValorParcela { get; set; }
    public int TotalParcelas { get; set; }
    public int ParcelaAtual { get; set; } = 1;
    /// <summary>Data da parcela <see cref="ParcelaAtual"/>.</summary>
    public DateOnly DataParcelaAtual { get; set; }
    public int? ClassificationId { get; set; }
}

public class ReserveEntry
{
    public int Id { get; set; }
    public int ClassificationId { get; set; }
    public DateOnly Data { get; set; }
    /// <summary>Positivo = aporte, negativo = retirada.</summary>
    public decimal Valor { get; set; }
    public string? Nota { get; set; }
}

public class TithingSettings
{
    public int Id { get; set; } = 1;
    public decimal Percentual { get; set; } = 10m;
    public TitheBase Base { get; set; } = TitheBase.Bruta;
    /// <summary>Entradas cujas classificações contam como renda. Vazio = todas as entradas.</summary>
    public List<int> ClassificacoesRenda { get; set; } = new();
}

public class TithePayment
{
    public int Id { get; set; }
    /// <summary>Primeiro dia do mês de referência.</summary>
    public DateOnly Mes { get; set; }
    public decimal Valor { get; set; }
    public DateOnly Data { get; set; }
    public TitheKind Tipo { get; set; }
}

public class NotificationSettings
{
    public int Id { get; set; } = 1;
    public bool Ativo { get; set; }
    /// <summary>HH:mm no fuso do serviço de sync. Se o serviço estava desligado, envia assim que voltar (uma vez por dia).</summary>
    public string Horario { get; set; } = "20:00";

    public bool NtfyAtivo { get; set; }
    public string NtfyServidor { get; set; } = "https://ntfy.sh";
    /// <summary>O tópico funciona como senha: quem souber pode ler as mensagens. Use um nome longo e aleatório.</summary>
    public string NtfyTopico { get; set; } = "";

    public bool WhatsAppAtivo { get; set; }
    public string WhatsAppTelefone { get; set; } = "";
    public string WhatsAppChave { get; set; } = "";

    public bool IncluirPendentes { get; set; } = true;
    public bool IncluirDizimo { get; set; } = true;
    public bool IncluirLimites { get; set; } = true;
    public bool IncluirParcelas { get; set; } = true;
    public bool IncluirAReceber { get; set; } = true;
    public bool EnviarSemNovidades { get; set; }

    /// <summary>Push dentro do app (PWA/Web Push). As chaves VAPID são geradas na primeira leitura.</summary>
    public bool PushAtivo { get; set; }
    public string VapidPublica { get; set; } = "";
    public string VapidPrivada { get; set; } = "";

    public DateOnly? UltimoEnvio { get; set; }
}

public class AppUser
{
    public int Id { get; set; }
    public string Usuario { get; set; } = "";
    public string SenhaHash { get; set; } = "";
    /// <summary>Identificador opaco do usuário nas passkeys (WebAuthn user handle). Nunca o nome.</summary>
    public byte[] WebAuthnId { get; set; } = [];
    public DateTime CriadoEm { get; set; } = DateTime.UtcNow;
}

public class Passkey
{
    public int Id { get; set; }
    public byte[] CredentialId { get; set; } = [];
    public byte[] PublicKey { get; set; } = [];
    public uint SignCount { get; set; }
    public Guid AaGuid { get; set; }
    public string Nome { get; set; } = "Celular";
    public DateTime CriadoEm { get; set; } = DateTime.UtcNow;
    public DateTime? UltimoUso { get; set; }
}

public class PushSubscriptionEntity
{
    public int Id { get; set; }
    public string Endpoint { get; set; } = "";
    public string P256dh { get; set; } = "";
    public string Auth { get; set; } = "";
    public string Dispositivo { get; set; } = "";
    public DateTime CriadoEm { get; set; } = DateTime.UtcNow;
}
