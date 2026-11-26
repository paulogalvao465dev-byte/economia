import { Component, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, brl, Dashboard as Dash, thisMonth } from '../api.service';

@Component({
  imports: [FormsModule, RouterLink, DecimalPipe],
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
  f = brl;
  min = (v: number | null) => Math.min(v ?? 0, 100);
  ngOnInit() { this.load(); }
  async load() { this.d.set(await this.api.get<Dash>('/dashboard', { month: this.mes() })); }
}
