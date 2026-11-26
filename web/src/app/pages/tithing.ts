import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, brl, Classification, thisMonth, Tithe } from '../api.service';

interface Settings { percentual: number; base: 0 | 1; classificacoesRenda: number[]; }
interface Pay { id: number; mes: string; valor: number; data: string; tipo: 0 | 1; }

@Component({
  imports: [FormsModule],
  template: `
  <div class="row"><h2>Dízimo e ofertas</h2><span class="sp"></span><input type="month" [(ngModel)]="mes" (ngModelChange)="load()"></div>
  @if (t(); as t) { <div class="grid">
    <div class="card kpi"><small>Renda do mês ({{ s.base===0?'bruta':'líquida' }})</small><b>{{ f(t.renda) }}</b></div>
    <div class="card kpi"><small>Dízimo devido ({{ s.percentual }}%)</small><b>{{ f(t.devido) }}</b></div>
    <div class="card kpi"><small>Pago</small><b class="ok">{{ f(t.pago) }}</b></div>
    <div class="card kpi"><small>Pendente</small><b [class.bad]="t.pendente>0">{{ f(t.pendente) }}</b></div>
    <div class="card kpi"><small>Ofertas</small><b>{{ f(t.ofertas) }}</b></div></div> }
  @if (s.base===1) { <div class="card row"><label>Descontos do mês (INSS/IR) para base líquida:</label>
    <input type="number" [(ngModel)]="descontos" (ngModelChange)="load()" style="width:130px"></div> }
  <div class="card"><h3>Registrar</h3><div class="row">
    <select [(ngModel)]="p.tipo"><option [ngValue]="0">Dízimo</option><option [ngValue]="1">Oferta</option></select>
    <input type="number" placeholder="Valor" [(ngModel)]="p.valor" style="width:120px">
    <button class="link" (click)="p.valor = t()?.pendente ?? 0">usar pendente</button>
    <button class="pri" (click)="pay()">Registrar</button></div></div>
  <div class="card"><h3>Histórico</h3><table>
    @for (x of pays(); track x.id) { <tr><td>{{ x.data }}</td><td>ref. {{ x.mes.slice(0,7) }}</td><td>{{ x.tipo===0?'Dízimo':'Oferta' }}</td><td class="n">{{ f(x.valor) }}</td>
      <td><button class="link" (click)="rm(x)">excluir</button></td></tr>
    } @empty { <tr><td class="mut">Sem registros.</td></tr> }</table></div>
  <div class="card"><h3>Configuração</h3><div class="row">
    <label>Percentual <input type="number" step="0.5" [(ngModel)]="s.percentual" style="width:80px"> %</label>
    <label>Base <select [(ngModel)]="s.base"><option [ngValue]="0">Bruta</option><option [ngValue]="1">Líquida</option></select></label></div>
    <p class="mut">Renda que conta (vazio = todas as entradas):</p>
    <div class="row">@for (c of cls(); track c.id) { <label><input type="checkbox" [checked]="s.classificacoesRenda.includes(c.id!)" (change)="toggle(c.id!)"> {{ c.nome }}</label> }</div>
    <p><button class="pri" (click)="saveSettings()">Salvar configuração</button></p></div>`,
})
export class Tithing implements OnInit {
  private api = inject(Api);
  mes = thisMonth(); descontos = 0; f = brl;
  t = signal<Tithe | null>(null); pays = signal<Pay[]>([]); cls = signal<Classification[]>([]);
  s: Settings = { percentual: 10, base: 0, classificacoesRenda: [] };
  p = { tipo: 0 as 0 | 1, valor: 0 };
  async ngOnInit() { this.s = await this.api.get('/tithing/settings'); this.cls.set(await this.api.classifications()); await this.load(); }
  async load() { this.t.set(await this.api.get(`/tithing/${this.mes}`, { descontos: this.descontos })); this.pays.set(await this.api.get('/tithing/payments')); }
  toggle(id: number) { const l = this.s.classificacoesRenda; const i = l.indexOf(id); i >= 0 ? l.splice(i, 1) : l.push(id); }
  async saveSettings() { await this.api.put('/tithing/settings', this.s); await this.load(); }
  async pay() { if (this.p.valor <= 0) return; await this.api.post('/tithing/payments', { mes: this.mes + '-01', valor: this.p.valor, tipo: this.p.tipo }); this.p.valor = 0; await this.load(); }
  async rm(x: Pay) { await this.api.del(`/tithing/payments/${x.id}`); await this.load(); }
}
