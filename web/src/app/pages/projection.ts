import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { Api, brl } from '../api.service';
import { brlShort, ChartView } from './chart';

interface P { mes: string; parcelas: number; recorrentes: number; comprometido: number; rendaMedia: number; livre: number; }

@Component({
  imports: [ChartView],
  template: `
  <h2>Projeção — próximos 12 meses</h2>
  <p class="mut">Comprometido = parcelas + recorrentes. Renda média = média das entradas dos últimos 3 meses.</p>
  <div class="card"><h3>Comprometido × renda média</h3><app-chart [config]="chart()" [height]="300" /></div>
  <div class="card"><table>
    <tr><th>Mês</th><th class="n">Parcelas</th><th class="n">Recorrentes</th><th class="n">Comprometido</th><th class="n">Livre</th><th style="width:30%"></th></tr>
    @for (p of rows(); track p.mes) {
      <tr><td>{{ p.mes }}</td><td class="n">{{ f(p.parcelas) }}</td><td class="n">{{ f(p.recorrentes) }}</td><td class="n">{{ f(p.comprometido) }}</td>
        <td class="n" [class.bad]="p.livre<0">{{ f(p.livre) }}</td>
        <td><div class="bar"><i [style.width.%]="pct(p)" [style.background]="pct(p)>=90?'var(--bad)':pct(p)>=70?'var(--warn)':'var(--pri)'"></i></div></td></tr> }
  </table></div>`,
})
export class Projection implements OnInit {
  private api = inject(Api);
  rows = signal<P[]>([]); f = brl;
  chart = computed<ChartConfiguration>(() => {
    const r = this.rows();
    return { type: 'bar', data: { labels: r.map(p => p.mes), datasets: [
      { label: 'Parcelas', data: r.map(p => p.parcelas), backgroundColor: '#2563eb', stack: 's', borderRadius: 3 },
      { label: 'Recorrentes', data: r.map(p => p.recorrentes), backgroundColor: '#a855f7', stack: 's', borderRadius: 3 },
      { label: 'Renda média', data: r.map(p => p.rendaMedia), type: 'line', borderColor: '#16a34a', backgroundColor: '#16a34a', borderDash: [6, 4], pointRadius: 0, borderWidth: 2 },
    ] }, options: { scales: { x: { stacked: true }, y: { stacked: true, ticks: { callback: v => brlShort(+v) } } },
      plugins: { tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${brl(c.parsed.y)}` } } } } };
  });
  pct = (p: P) => p.rendaMedia > 0 ? Math.min(100, p.comprometido / p.rendaMedia * 100) : (p.comprometido > 0 ? 100 : 0);
  async ngOnInit() { this.rows.set(await this.api.get('/projection', { months: 12 })); }
}
