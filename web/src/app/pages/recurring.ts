import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, brl } from '../api.service';

interface Rec { id?: number; descricao: string; valor: number; dia: number; periodicidade: 0 | 1; inicio: string; tipo: 0 | 1; ativo: boolean; }
interface Sug { descricao: string; valor: number; dia: number; meses: number; }

@Component({
  imports: [FormsModule],
  template: `
  <h2>Valores contínuos (recorrentes)</h2>
  @if (sug().length) { <div class="card"><h3>Sugestões detectadas</h3>
    @for (s of sug(); track s.descricao) {
      <div class="row"><span>{{ s.descricao }} — {{ f(s.valor) }}, dia {{ s.dia }} ({{ s.meses }} meses)</span><span class="sp"></span>
        <button class="pri" (click)="accept(s)">Adicionar</button></div> }</div> }
  <div class="card"><h3>Novo</h3><div class="row">
    <input placeholder="Descrição" [(ngModel)]="n.descricao"><input type="number" placeholder="Valor" [(ngModel)]="n.valor" style="width:110px">
    <input type="number" min="1" max="31" [(ngModel)]="n.dia" style="width:70px" title="Dia">
    <select [(ngModel)]="n.tipo"><option [ngValue]="1">Saída</option><option [ngValue]="0">Entrada</option></select>
    <select [(ngModel)]="n.periodicidade"><option [ngValue]="0">Mensal</option><option [ngValue]="1">Anual</option></select>
    <button class="pri" (click)="add()">Adicionar</button></div></div>
  <div class="card"><table><tr><th>Descrição</th><th>Dia</th><th>Tipo</th><th class="n">Valor</th><th></th></tr>
    @for (r of items(); track r.id) { <tr><td>{{ r.descricao }}</td><td>{{ r.dia }}</td><td>{{ r.tipo===0?'Entrada':'Saída' }} · {{ r.periodicidade===0?'mensal':'anual' }}</td>
      <td class="n">{{ f(r.valor) }}</td><td><button class="link" (click)="del(r)">remover</button></td></tr>
    } @empty { <tr><td colspan="5" class="mut">Nada cadastrado.</td></tr> }</table></div>`,
})
export class Recurring implements OnInit {
  private api = inject(Api);
  items = signal<Rec[]>([]); sug = signal<Sug[]>([]); f = brl;
  n: Rec = this.blank();
  blank(): Rec { return { descricao: '', valor: 0, dia: 1, periodicidade: 0, inicio: new Date().toISOString().slice(0, 10), tipo: 1, ativo: true }; }
  async ngOnInit() { await this.load(); }
  async load() { this.items.set(await this.api.get('/recurring')); this.sug.set(await this.api.get('/recurring/suggestions')); }
  async add() { if (!this.n.descricao || !this.n.valor) return; await this.api.post('/recurring', this.n); this.n = this.blank(); await this.load(); }
  async accept(s: Sug) { await this.api.post('/recurring', { ...this.blank(), descricao: s.descricao, valor: s.valor, dia: s.dia }); await this.load(); }
  async del(r: Rec) { await this.api.del(`/recurring/${r.id}`); await this.load(); }
}
