using Economia.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Economia.Infrastructure;

public class EconomiaDbContext(DbContextOptions<EconomiaDbContext> options) : DbContext(options)
{
    public DbSet<Bank> Banks => Set<Bank>();
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<Payer> Payers => Set<Payer>();
    public DbSet<Classification> Classifications => Set<Classification>();
    public DbSet<ClassificationRule> ClassificationRules => Set<ClassificationRule>();
    public DbSet<Transaction> Transactions => Set<Transaction>();
    public DbSet<TransactionSplit> TransactionSplits => Set<TransactionSplit>();
    public DbSet<RecurringExpense> RecurringExpenses => Set<RecurringExpense>();
    public DbSet<InstallmentPlan> InstallmentPlans => Set<InstallmentPlan>();
    public DbSet<ReserveEntry> ReserveEntries => Set<ReserveEntry>();
    public DbSet<TithingSettings> TithingSettings => Set<TithingSettings>();
    public DbSet<TithePayment> TithePayments => Set<TithePayment>();
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<Passkey> Passkeys => Set<Passkey>();
    public DbSet<PushSubscriptionEntity> PushSubscriptions => Set<PushSubscriptionEntity>();
    public DbSet<NotificationSettings> NotificationSettings => Set<NotificationSettings>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Transaction>().HasIndex(t => new { t.AccountId, t.ExternalId }).IsUnique();
        b.Entity<Transaction>().HasMany(t => t.Splits).WithOne().HasForeignKey(s => s.TransactionId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<Transaction>().Property(t => t.Valor).HasPrecision(14, 2);
        b.Entity<TransactionSplit>().Property(s => s.Valor).HasPrecision(14, 2);
        b.Entity<Classification>().Property(c => c.LimiteMensal).HasPrecision(14, 2);
        b.Entity<Classification>().Property(c => c.ReservaMensal).HasPrecision(14, 2);
        b.Entity<RecurringExpense>().Property(r => r.Valor).HasPrecision(14, 2);
        b.Entity<InstallmentPlan>().Property(p => p.ValorParcela).HasPrecision(14, 2);
        b.Entity<ReserveEntry>().Property(r => r.Valor).HasPrecision(14, 2);
        b.Entity<TithePayment>().Property(p => p.Valor).HasPrecision(14, 2);
        b.Entity<TithingSettings>().Property(s => s.Percentual).HasPrecision(5, 2);
        b.Entity<TithingSettings>().HasData(new TithingSettings { Id = 1, Percentual = 10m });
        b.Entity<AppUser>().HasIndex(u => u.Usuario).IsUnique();
        b.Entity<Passkey>().HasIndex(p => p.CredentialId).IsUnique();
        b.Entity<PushSubscriptionEntity>().HasIndex(p => p.Endpoint).IsUnique();
        b.Entity<NotificationSettings>().HasData(new NotificationSettings { Id = 1 });
        b.Entity<Bank>().HasData(
            new Bank { Id = 1, Nome = "Nubank", AdapterKey = "nubank" },
            new Bank { Id = 2, Nome = "Itaú", AdapterKey = "itau" });
    }
}
