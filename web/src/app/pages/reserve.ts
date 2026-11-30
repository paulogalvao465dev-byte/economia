import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChartConfiguration } from 'chart.js';
import { Api, brl, Classification, ReserveEntry, ReserveSummary, thisMonth } from '../api.service';
import { brlShort, ChartView } from './chart';
import { Chip } from './chip';

@Component({
  imports: [FormsModule, ChartView, Chip],
  template: `
  <div class="row"><h2>Reservas</h2><span class="sp"></span><input type="month" [(ngModel)]="mes" (ngModelChange)="load()"></div>
  <p class="mut">Defina a meta mensal de cada reserva em Configurações → Classificações. Aqui você registra os aportes e retiradas.</p>

  <div class="grid">
    <div class="card kpi"><small>Total reservado</small><b>{{ f(total()) }}</b></div>
    <div class="card kpi"><small>Aportado no mês</small><b class="ok">{{ f(aportado()) }}</b></div>
    <div class="card kpi"><small>Meta do mês (soma)</small><b>{{ f(meta()) }}</b></div>
    <div class="card kpi"><small>Falta aportar</small><b [class.warn]="falta() > 0">{{ f(falta()) }}</b></div>
  </div>

  @if (rows().length) {
    <div class="card"><h3>Saldo por reserva</h3><app-chart [config]="chart()" [height]="220" /></div>
  }

  @for (r of rows(); track r.id) {
    <div class="card">
      <div class="row"><app-chip [c]="r" /><span class="sp"></span>
        <span>Saldo <b>{{ f(r.resumo.saldo) }}</b></span></div>
      @if (r.resumo.metaMensal) {
        <div style="margin:10px 0 4px" class="row mut"><small>{{ f(r.resumo.aportadoMes) }} de {{ f(r.resumo.metaMensal) }} neste mês</small><span class="sp"></span>
          <small>{{ r.resumo.percentualMes }}%</small></div>
        <div class="bar"><i [style.width.%]="min(r.resumo.percentualMes)" [style.background]="r.cor"></i></div>
        @if (r.resumo.faltaNoMes > 0) {
          <p style="margin:8px 0 0"><button class="link" (click)="quick(r)">Aportar o que falta ({{ f(r.resumo.faltaNoMes) }})</button></p>
        }
      } @else { <p class="mut" style="margin:8px 0 0">Sem meta mensal definida.</p> }
    </div>
  } @empty { <div class="card mut">Nenhuma reserva ainda. Em Configurações, crie uma classificação com “Reserva mensal”.</div> }

  <div class="card"><h3>Novo lançamento</h3>
    <div class="row">
      <select [(ngModel)]="n.classificationId"><option [ngValue]="0">— reserva —</option>
        @for (c of cls(); track c.id) { <option [ngValue]="c.id">{{ c.nome }}</option> }</select>
      <select [(ngModel)]="n.tipo"><option value="aporte">Aporte (+)</option><option value="retirada">Retirada (−)</option></select>
      <input type="number" step="0.01" min="0" placeholder="Valor" [(ngModel)]="n.valor" style="width:120px">
      <input type="date" [(ngModel)]="n.data">
      <input placeholder="Nota (opcional)" [(ngModel)]="n.nota">
      <button class="pri" (click)="add()">Registrar</button></div>
    @if (err()) { <p class="err">{{ err() }}</p> }</div>

  <div class="card"><h3>Histórico</h3><table>
    @for (e of entries(); track e.id) {
      <tr><td>{{ e.data }}</td><td><app-chip [c]="byId(e.classificationId)" /></td><td class="mut">{{ e.nota }}</td>
        <td class="n" [class.ok]="e.valor > 0" [class.bad]="e.valor < 0">{{ e.valor > 0 ? '+' : '−' }}{{ f(abs(e.valor)) }}</td>
        <td><button class="link" (click)="del(e)">excluir</button></td></tr>
    } @empty { <tr><td class="mut">Sem lançamentos.</td></tr> }</table></div>`,
})
export class Reserve implements OnInit {
  private api = inject(Api);
  mes = thisMonth(); f = brl;
  rows = signal<ReserveSummary[]>([]); entries = signal<ReserveEntry[]>([]); cls = signal<Classification[]>([]); err = signal('');
  n = { classificationId: 0, tipo: 'aporte', valor: 0, data: new Date().toISOString().slice(0, 10), nota: '' };

  total = computed(() => this.rows().reduce((s, r) => s + r.resumo.saldo, 0));
  aportado = computed(() => this.rows().reduce((s, r) => s + r.resumo.aportadoMes, 0));
  meta = computed(() => this.rows().reduce((s, r) => s + (r.resumo.metaMensal ?? 0), 0));
  falta = computed(() => this.rows().reduce((s, r) => s + r.resumo.faltaNoMes, 0));
  chart = computed<ChartConfiguration>(() => ({ type: 'bar',
    data: { labels: this.rows().map(r => r.nome), datasets: [{ label: 'Saldo', data: this.rows().map(r => r.resumo.saldo),
      backgroundColor: this.rows().map(r => r.cor), borderRadius: 4 }] },
    options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${brl(c.parsed.x)}` } } },
      scales: { x: { ticks: { callback: v => brlShort(+v) } } } } }));

  abs = Math.abs;
  min = (v: number | null) => Math.min(v ?? 0, 100);
  byId = (id: number) => this.cls().find(c => c.id === id);

  async ngOnInit() { this.cls.set((await this.api.classifications()).filter(c => c.ativa)); await this.load(); }
  async load() {
    this.rows.set(await this.api.get('/reserves/summary', { month: this.mes }));
    this.entries.set(await this.api.get('/reserves/entries'));
  }
  async quick(r: ReserveSummary) {
    await this.save(r.id, r.resumo.faltaNoMes, 'Aporte do mês');
  }
  async add() {
    if (!this.n.classificationId) { this.err.set('Escolha a reserva.'); return; }
    if (!(this.n.valor > 0)) { this.err.set('Informe um valor maior que zero.'); return; }
    await this.save(this.n.classificationId, this.n.tipo === 'retirada' ? -this.n.valor : this.n.valor, this.n.nota, this.n.data);
  }
  private async save(classificationId: number, valor: number, nota: string, data?: string) {
    this.err.set('');
    try {
      await this.api.post('/reserves/entries', { classificationId, valor, nota: nota || null, data: data ?? new Date().toISOString().slice(0, 10) });
      this.n.valor = 0; this.n.nota = '';
      await this.load();
    } catch (e: any) { this.err.set(e?.error?.error ?? 'Erro ao registrar.'); }
  }
  async del(e: ReserveEntry) { if (confirm('Excluir este lançamento?')) { await this.api.del(`/reserves/entries/${e.id}`); await this.load(); } }
}
