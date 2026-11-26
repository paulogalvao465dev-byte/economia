import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, brl, Classification, Payer } from '../api.service';
import { Chip } from './chip';

const ICONS = ['shopping_cart', 'home', 'restaurant', 'directions_car', 'local_hospital', 'school', 'sports_esports', 'flight', 'pets', 'checkroom', 'bolt', 'wifi', 'savings', 'favorite', 'church', 'label', 'work', 'child_care', 'fitness_center', 'receipt_long'];
interface Rule { id: number; palavra: string; classificationId: number; }

@Component({
  imports: [FormsModule, Chip],
  template: `
  <h2>Classificações</h2>
  <div class="card"><h3>{{ n.id ? 'Editar' : 'Nova' }} classificação</h3>
    <div class="row"><input placeholder="Nome" [(ngModel)]="n.nome">
      <input type="color" [(ngModel)]="n.cor" title="Cor" style="padding:2px;width:44px">
      <select [(ngModel)]="n.icone">@for (i of icons; track i) { <option [value]="i">{{ i }}</option> }</select>
      <span class="material-symbols-outlined">{{ n.icone }}</span><app-chip [c]="n" /></div>
    <div class="row" style="margin-top:10px">
      <label>Limite mensal <input type="number" [(ngModel)]="n.limiteMensal" style="width:110px"></label>
      <label>Reserva mensal <input type="number" [(ngModel)]="n.reservaMensal" style="width:110px"></label>
      <label><input type="checkbox" [(ngModel)]="n.pagoPorOutro"> Pago por outra pessoa</label>
      @if (n.pagoPorOutro) { <select [(ngModel)]="n.payerId"><option [ngValue]="null">— quem paga —</option>
        @for (p of payers(); track p.id) { <option [ngValue]="p.id">{{ p.nome }}</option> }</select> }
      <span class="sp"></span>
      @if (n.id) { <button (click)="reset()">Cancelar</button> }
      <button class="pri" (click)="save()">Salvar</button></div></div>
  <div class="card"><table><tr><th>Classificação</th><th>Limite</th><th>Reserva</th><th>Pago por</th><th></th></tr>
    @for (c of cls(); track c.id) { <tr><td><app-chip [c]="c" /></td><td>{{ c.limiteMensal ? f(c.limiteMensal) : '—' }}</td><td>{{ c.reservaMensal ? f(c.reservaMensal) : '—' }}</td>
      <td>{{ c.pagoPorOutro ? payerName(c.payerId) : '—' }}</td>
      <td class="n"><button class="link" (click)="edit(c)">editar</button><button class="link" (click)="del(c)">excluir</button></td></tr> }</table></div>
  <div class="card"><h3>Pessoas (quem reembolsa)</h3>
    <div class="row"><input placeholder="Nome" [(ngModel)]="payerName_"><button (click)="addPayer()">Adicionar</button></div>
    @for (p of payers(); track p.id) { <div class="row">{{ p.nome }}<button class="link" (click)="delPayer(p)">remover</button></div> }</div>
  <div class="card"><h3>Regras automáticas</h3><p class="mut">Se a descrição contém a palavra, classifica sozinho na importação.</p>
    <div class="row"><input placeholder="Palavra (ex.: UBER)" [(ngModel)]="rule.palavra">
      <select [(ngModel)]="rule.classificationId"><option [ngValue]="0">—</option>@for (c of cls(); track c.id) { <option [ngValue]="c.id">{{ c.nome }}</option> }</select>
      <button (click)="addRule()">Adicionar</button></div>
    @for (r of rules(); track r.id) { <div class="row"><code>{{ r.palavra }}</code> → {{ nameOf(r.classificationId) }}<button class="link" (click)="delRule(r)">remover</button></div> }</div>`,
})
export class Settings implements OnInit {
  private api = inject(Api);
  cls = signal<Classification[]>([]); payers = signal<Payer[]>([]); rules = signal<Rule[]>([]);
  icons = ICONS; f = brl; payerName_ = ''; rule = { palavra: '', classificationId: 0 };
  n: Classification = this.blank();
  blank(): Classification { return { nome: '', cor: '#2563eb', icone: 'label', pagoPorOutro: false, ativa: true, limiteMensal: null, reservaMensal: null, payerId: null }; }
  async ngOnInit() { await this.load(); }
  async load() { this.cls.set(await this.api.classifications()); this.payers.set(await this.api.get('/payers')); this.rules.set(await this.api.get('/rules')); }
  payerName = (id?: number | null) => this.payers().find(p => p.id === id)?.nome ?? '—';
  nameOf = (id: number) => this.cls().find(c => c.id === id)?.nome ?? '?';
  edit(c: Classification) { this.n = { ...c }; }
  reset() { this.n = this.blank(); }
  async save() {
    if (!this.n.nome.trim()) return;
    const body = { ...this.n, limiteMensal: this.n.limiteMensal || null, reservaMensal: this.n.reservaMensal || null, payerId: this.n.pagoPorOutro ? this.n.payerId : null };
    this.n.id ? await this.api.put(`/classifications/${this.n.id}`, body) : await this.api.post('/classifications', body);
    this.reset(); await this.load();
  }
  async del(c: Classification) { if (confirm(`Excluir "${c.nome}"?`)) { try { await this.api.del(`/classifications/${c.id}`); await this.load(); } catch { alert('Em uso por lançamentos — desative em vez de excluir.'); } } }
  async addPayer() { if (!this.payerName_.trim()) return; await this.api.post('/payers', { nome: this.payerName_ }); this.payerName_ = ''; await this.load(); }
  async delPayer(p: Payer) { try { await this.api.del(`/payers/${p.id}`); await this.load(); } catch { alert('Pessoa em uso.'); } }
  async addRule() { if (!this.rule.palavra || !this.rule.classificationId) return; await this.api.post('/rules', this.rule); this.rule = { palavra: '', classificationId: 0 }; await this.load(); }
  async delRule(r: Rule) { await this.api.del(`/rules/${r.id}`); await this.load(); }
}
