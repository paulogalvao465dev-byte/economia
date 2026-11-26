import { Component, inject, OnInit, signal } from '@angular/core';
import { Api, brl } from '../api.service';

interface R { pessoa: string; pendente: number; recebido: number; itens: { id: number; valor: number; recebido: boolean }[]; }

@Component({
  template: `
  <h2>Reembolsos a receber</h2>
  @for (r of rows(); track r.pessoa) {
    <div class="card"><div class="row"><h3 style="margin:0">{{ r.pessoa }}</h3><span class="sp"></span>
      <span>Pendente <b class="warn">{{ f(r.pendente) }}</b></span><span>Recebido <b class="ok">{{ f(r.recebido) }}</b></span></div>
      <table>@for (i of r.itens; track i.id) { <tr><td>{{ f(i.valor) }}</td><td>{{ i.recebido ? 'recebido' : 'pendente' }}</td>
        <td class="n"><button class="link" (click)="toggle(i)">{{ i.recebido ? 'desfazer' : 'marcar recebido' }}</button></td></tr> }</table></div>
  } @empty { <div class="card mut">Nada a receber. Crie uma classificação “paga por outra pessoa” em Configurações.</div> }`,
})
export class Reimbursements implements OnInit {
  private api = inject(Api);
  rows = signal<R[]>([]); f = brl;
  async ngOnInit() { await this.load(); }
  async load() { this.rows.set(await this.api.get('/reimbursements')); }
  async toggle(i: { id: number; recebido: boolean }) { await this.api.post(`/reimbursements/${i.id}/received`, {}, { recebido: !i.recebido }); await this.load(); }
}
