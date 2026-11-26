import { Component, inject, OnInit, signal } from '@angular/core';
import { Api, brl } from '../api.service';

interface Plan { id: number; descricao: string; valorParcela: number; totalParcelas: number; parcelaAtual: number; dataParcelaAtual: string; }
interface Month { mes: string; total: number; itens: { descricao: string; data: string; numero: number; total: number; valor: number }[]; }

@Component({
  template: `
  <h2>Parcelamentos</h2>
  <div class="card"><h3>Planos ativos</h3><table>
    <tr><th>Compra</th><th>Próxima parcela</th><th>Restam</th><th class="n">Parcela</th><th class="n">Saldo devedor</th></tr>
    @for (p of ativos(); track p.id) {
      <tr><td>{{ p.descricao }}</td><td>{{ p.parcelaAtual }}/{{ p.totalParcelas }} em {{ p.dataParcelaAtual }}</td>
        <td>{{ p.totalParcelas - p.parcelaAtual + 1 }}</td><td class="n">{{ f(p.valorParcela) }}</td>
        <td class="n">{{ f(p.valorParcela * (p.totalParcelas - p.parcelaAtual + 1)) }}</td></tr>
    } @empty { <tr><td colspan="5" class="mut">Nenhum parcelamento detectado.</td></tr> }
  </table>
  <p class="mut">Parcelas são detectadas automaticamente na importação ("PARC 3/10", "3/10", "Parcela 3 de 10").</p></div>
  <div class="card"><h3>Calendário de parcelas futuras</h3>
    @for (m of sched(); track m.mes) { @if (m.total > 0) {
      <div class="row" style="padding:6px 0;border-top:1px solid var(--line)"><b>{{ m.mes }}</b><span class="sp"></span><b>{{ f(m.total) }}</b></div>
      @for (i of m.itens; track $index) { <div class="row mut" style="padding-left:12px"><span>{{ i.descricao }} ({{ i.numero }}/{{ i.total }})</span><span class="sp"></span><span>{{ f(i.valor) }}</span></div> }
    } }
  </div>`,
})
export class Installments implements OnInit {
  private api = inject(Api);
  plans = signal<Plan[]>([]); sched = signal<Month[]>([]); f = brl;
  ativos = () => this.plans().filter(p => p.parcelaAtual <= p.totalParcelas);
  async ngOnInit() { this.plans.set(await this.api.get('/installments')); this.sched.set(await this.api.get('/installments/schedule', { months: 12 })); }
}
