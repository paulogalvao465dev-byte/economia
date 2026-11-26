import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, brl, Classification, thisMonth, Tx } from '../api.service';
import { Chip } from './chip';

@Component({
  imports: [FormsModule, Chip],
  template: `
  <div class="row"><h2>Transações</h2><span class="sp"></span>
    <select [(ngModel)]="cid" (ngModelChange)="load()"><option [ngValue]="null">Todas as classificações</option>
      @for (c of cls(); track c.id) { <option [ngValue]="c.id">{{ c.nome }}</option> }</select>
    <input type="month" [(ngModel)]="mes" (ngModelChange)="load()"></div>
  <div class="card"><table>
    <tr><th>Data</th><th>Descrição</th><th>Classificação</th><th class="n">Valor</th><th></th></tr>
    @for (t of txs(); track t.id) {
      <tr><td>{{ t.data }}</td><td>{{ t.descricao }}@if (t.installmentPlanId) { <small class="mut"> · parcelado</small> }</td>
        <td>@for (s of t.splits; track s.id) { <app-chip [c]="byId(s.classificationId)" /> @if (t.splits.length > 1) { <small class="mut">{{ f(s.valor) }}</small> } }
          @if (!t.classificada && t.tipo === 1) { <small class="warn">pendente</small> }</td>
        <td class="n" [class.ok]="t.tipo===0">{{ t.tipo===0 ? '+' : '−' }}{{ f(t.valor) }}</td>
        <td><button class="link" (click)="del(t)">excluir</button></td></tr>
    } @empty { <tr><td colspan="5" class="mut">Sem lançamentos. Importe um extrato em “Importar”.</td></tr> }
  </table></div>`,
})
export class Transactions implements OnInit {
  private api = inject(Api);
  txs = signal<Tx[]>([]); cls = signal<Classification[]>([]);
  mes = thisMonth(); cid: number | null = null; f = brl;
  byId = (id: number) => this.cls().find(c => c.id === id);
  async ngOnInit() { this.cls.set(await this.api.classifications()); await this.load(); }
  async load() { this.txs.set(await this.api.get<Tx[]>('/transactions', { month: this.mes, ...(this.cid ? { classificationId: this.cid } : {}) })); }
  async del(t: Tx) { if (confirm('Excluir este lançamento?')) { await this.api.del(`/transactions/${t.id}`); await this.load(); await this.api.refreshPendentes(); } }
}
