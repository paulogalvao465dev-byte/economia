using Economia.Domain.Entities;
using Economia.Infrastructure;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Economia.Api.Controllers;

public abstract class CrudController<T>(EconomiaDbContext db) : ControllerBase where T : class
{
    protected DbSet<T> Set => db.Set<T>();
    protected EconomiaDbContext Db => db;

    [HttpGet] public virtual async Task<IEnumerable<T>> List() => await Set.AsNoTracking().ToListAsync();

    [HttpPost]
    public virtual async Task<ActionResult<T>> Create(T e)
    {
        Set.Add(e); await db.SaveChangesAsync();
        return Ok(e);
    }

    [HttpPut("{id:int}")]
    public virtual async Task<IActionResult> Update(int id, T e)
    {
        var existing = await Set.FindAsync(id);
        if (existing is null) return NotFound();
        db.Entry(existing).CurrentValues.SetValues(e);
        db.Entry(existing).Property("Id").CurrentValue = id;
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:int}")]
    public virtual async Task<IActionResult> Delete(int id)
    {
        var e = await Set.FindAsync(id);
        if (e is null) return NotFound();
        Set.Remove(e); await db.SaveChangesAsync();
        return NoContent();
    }
}

[ApiController, Route("api/banks")] public class BanksController(EconomiaDbContext db) : CrudController<Bank>(db);
[ApiController, Route("api/accounts")] public class AccountsController(EconomiaDbContext db) : CrudController<Account>(db);
[ApiController, Route("api/payers")] public class PayersController(EconomiaDbContext db) : CrudController<Payer>(db);
[ApiController, Route("api/classifications")] public class ClassificationsController(EconomiaDbContext db) : CrudController<Classification>(db);
[ApiController, Route("api/rules")] public class RulesController(EconomiaDbContext db) : CrudController<ClassificationRule>(db);
[ApiController, Route("api/recurring")] public class RecurringController(EconomiaDbContext db) : CrudController<RecurringExpense>(db);
[ApiController, Route("api/installments")] public class InstallmentsController(EconomiaDbContext db) : CrudController<InstallmentPlan>(db);
[ApiController, Route("api/reserves")] public class ReservesController(EconomiaDbContext db) : CrudController<ReserveEntry>(db);
