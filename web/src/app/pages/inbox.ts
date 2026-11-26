import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, brl, Classification, Inbox, InboxItem } from '../api.service';
import { Chip } from './chip';

interface Row { cid: number | null; valor: number; }
interface State { rows: Row[]; regra: boolean; erro: string; }

@Component({
  imports: [FormsModule, Chip],
  template: `
  <h2>Classificar lançamentos</h2>
  <p class="mut">Confirme a classificação de cada gasto. Use “Dividir” para ratear entre mais de uma.</p>
  @for (dia of inbox()?.dias; track dia.data) {
    <div class="card"><h3>{{ dia.data }}</h3>
      @for (it of dia.itens; track it.transacao.id) {
        <div style="padding:10px 0;border-top:1px solid var(--line)">
          <div class="row"><b>{{ it.transacao.descricao }}</b><span class="sp"></span><b>{{ f(it.transacao.valor) }}</b></div>
          @for (r of st(it).rows; track $index) {
            <div class="row" style="margin-top:6px">
              <select [(ngModel)]="r.cid">
                <option [ngValue]="null">— escolha —</option>
                @for (c of cls(); track c.id) { <option [ngValue]="c.id">{{ c.nome }}</option> }
              </select>
              @if (st(it).rows.length > 1) { <input type="number" step="0.01" [(ngModel)]="r.valor" style="width:110px"> }
              <app-chip [c]="byId(r.cid)" />
              @if (st(it).rows.length > 1) { <button class="link" (click)="remove(it,$index)">remover</button> }
            </div>
          }
          <div class="row" style="margin-top:8px">
            <button class="link" (click)="split(it)">+ Dividir</button>
            <label class="mut"><input type="checkbox" [(ngModel)]="st(it).regra"> sempre classificar assim</label>
            <span class="sp"></span>
            @if (st(it).erro) { <span class="err">{{ st(it).erro }}</span> }
            <button class="pri" (click)="save(it)">Confirmar</button>
          </div>
        </div>
      }
    </div>
  } @empty { <div class="card">🎉 Nada pendente.</div> }`,
})
export class InboxPage implements OnInit {
  private api = inject(Api);
  inbox = signal<Inbox | null>(null);
  cls = signal<Classification[]>([]);
  f = brl;
  private states = new Map<number, State>();

  async ngOnInit() { this.cls.set((await this.api.classifications()).filter(c => c.ativa)); await this.load(); }
  async load() { this.inbox.set(await this.api.get<Inbox>('/inbox')); this.api.pendentes.set(this.inbox()!.pendentes); }
  byId = (id: number | null) => this.cls().find(c => c.id === id);

  st(it: InboxItem): State {
    let s = this.states.get(it.transacao.id);
    if (!s) { s = { rows: [{ cid: it.sugestaoClassificationId, valor: it.transacao.valor }], regra: false, erro: '' }; this.states.set(it.transacao.id, s); }
    return s;
  }
  split(it: InboxItem) {
    const s = this.st(it);
    if (s.rows.length === 1) { s.rows[0].valor = +(it.transacao.valor / 2).toFixed(2); s.rows.push({ cid: null, valor: +(it.transacao.valor - s.rows[0].valor).toFixed(2) }); }
    else s.rows.push({ cid: null, valor: 0 });
  }
  remove(it: InboxItem, i: number) {
    const s = this.st(it); s.rows.splice(i, 1);
    if (s.rows.length === 1) s.rows[0].valor = it.transacao.valor;
  }
  async save(it: InboxItem) {
    const s = this.st(it);
    if (s.rows.some(r => r.cid == null)) { s.erro = 'Escolha a classificação.'; return; }
    try {
      await this.api.post(`/transactions/${it.transacao.id}/classify`, {
        splits: s.rows.map(r => ({ classificationId: r.cid, valor: r.valor })),
        criarRegra: s.regra && s.rows.length === 1, palavra: it.transacao.descricao,
      });
      this.states.delete(it.transacao.id);
      await this.load();
    } catch (e: any) { s.erro = e?.error?.error ?? 'Erro ao salvar.'; }
  }
}
