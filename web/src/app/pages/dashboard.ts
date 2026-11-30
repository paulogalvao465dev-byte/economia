import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ChartConfiguration } from 'chart.js';
import { Api, brl, Dashboard as Dash, HistoryMonth, thisMonth } from '../api.service';
import { brlShort, ChartView } from './chart';

@Component({
  imports: [FormsModule, RouterLink, DecimalPipe, ChartView],
  template: `
  <div class="row"><h2>Painel</h2><span class="sp"></span><input type="month" [ngModel]="mes()" (ngModelChange)="mes.set($event); load()"></div>
  @if (d(); as d) {
    @if (d.pendentesClassificacao > 0) {
      <div class="card row"><span class="material-symbols-outlined warn">inbox</span>
        <span>{{ d.pendentesClassificacao }} lançamento(s) aguardando classificação.</span><span class="sp"></span>
        <a routerLink="/classificar">Classificar agora →</a></div>
    }
    <div class="grid">
      <div class="card kpi"><small>Entradas</small><b class="ok">{{ f(d.entradas) }}</b></div>
      <div class="card kpi"><small>Saídas</small><b class="bad">{{ f(d.saidas) }}</b></div>
      <div class="card kpi"><small>Saldo</small><b>{{ f(d.saldo) }}</b></div>
      <div class="card kpi"><small>Meu gasto (sem reembolsos)</small><b>{{ f(d.gastoProprio) }}</b></div>
      <div class="card kpi"><small>A receber</small><b>{{ f(d.aReceber) }}</b></div>
    </div>
    <div class="card">
      <h3>Dízimo</h3>
      <div class="row"><span>Renda <b>{{ f(d.dizimo.renda) }}</b></span><span>Devido <b>{{ f(d.dizimo.devido) }}</b></span>
        <span>Pago <b class="ok">{{ f(d.dizimo.pago) }}</b></span><span>Pendente <b [class.bad]="d.dizimo.pendente>0">{{ f(d.dizimo.pendente) }}</b></span>
        <span class="sp"></span><a routerLink="/dizimo">Detalhes →</a></div>
    </div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
      <div class="card"><h3>Onde o dinheiro foi</h3>
        @if (pie(); as p) { <app-chart [config]="p" [height]="260" /> } @else { <p class="mut">Sem gastos classificados neste mês.</p> }</div>
      <div class="card"><h3>Entradas × saídas (6 meses)</h3>
        @if (hist(); as h) { <app-chart [config]="h" [height]="260" /> }</div>
    </div>
    <div class="card"><h3>Gastos por classificação</h3>
      @for (c of d.porClassificacao; track c.id) {
        <div style="margin:12px 0">
          <div class="row"><span class="chip" [style.background]="c.cor"><span class="material-symbols-outlined">{{ c.icone }}</span>{{ c.nome }}</span>
            @if (c.pagoPorOutro) { <small class="mut">pago por outro</small> }
            <span class="sp"></span>
            <span>{{ f(c.gastoBruto) }} @if (c.limite) { <span class="mut">/ {{ f(c.limite) }}</span> }</span></div>
          @if (c.limite && !c.pagoPorOutro) {
            <div class="bar"><i [style.width.%]="min(c.percentual)" [style.background]="c.status==='Estourado'?'var(--bad)':c.status==='Atencao'?'var(--warn)':'var(--ok)'"></i></div>
            <small [class]="c.status==='Estourado'?'bad':c.status==='Atencao'?'warn':'mut'">{{ c.percentual | number:'1.0-0' }}% do limite</small>
          }
        </div>
      } @empty { <p class="mut">Nenhum gasto classificado neste mês.</p> }
      @if (d.naoClassificado > 0) { <p class="mut">+ {{ f(d.naoClassificado) }} ainda sem classificação.</p> }
    </div>
  }`,
})
export class Dashboard implements OnInit {
  private api = inject(Api);
  mes = signal(thisMonth());
  d = signal<Dash | null>(null);
  hist = signal<ChartConfiguration | null>(null);
  pie = computed<ChartConfiguration | null>(() => {
    const rows = (this.d()?.porClassificacao ?? []).filter(c => !c.pagoPorOutro && c.gastoBruto > 0);
    const sem = this.d()?.naoClassificado ?? 0;
    if (!rows.length && !sem) return null;
    const labels = [...rows.map(r => r.nome), ...(sem > 0 ? ['Sem classificação'] : [])];
    return { type: 'doughnut', data: { labels, datasets: [{ data: [...rows.map(r => r.gastoBruto), ...(sem > 0 ? [sem] : [])],
      backgroundColor: [...rows.map(r => r.cor), ...(sem > 0 ? ['#9ca3af'] : [])], borderWidth: 0 }] },
      options: { cutout: '62%', plugins: { legend: { position: 'right' }, tooltip: { callbacks: { label: c => ` ${c.label}: ${brl(c.parsed)}` } } } } };
  });
  f = brl;
  min = (v: number | null) => Math.min(v ?? 0, 100);
  ngOnInit() { this.load(); }
  async load() {
    this.d.set(await this.api.get<Dash>('/dashboard', { month: this.mes() }));
    const h = await this.api.get<HistoryMonth[]>('/dashboard/history', { months: 6 });
    this.hist.set({ type: 'bar', data: { labels: h.map(m => m.mes),
      datasets: [{ label: 'Entradas', data: h.map(m => m.entradas), backgroundColor: '#16a34a', borderRadius: 4 },
                 { label: 'Saídas', data: h.map(m => m.saidas), backgroundColor: '#dc2626', borderRadius: 4 }] },
      options: { scales: { y: { ticks: { callback: v => brlShort(+v) } } }, plugins: { tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${brl(c.parsed.y)}` } } } } });
  }
}
