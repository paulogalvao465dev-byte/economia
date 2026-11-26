import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Api, PluggyItem, SyncRow } from '../api.service';

// Versão do widget Pluggy Connect (https://docs.pluggy.ai/docs/pluggy-connect). Atualize se a Pluggy publicar outra.
const WIDGET_URL = 'https://cdn.pluggy.ai/pluggy-connect/v2.8.2/pluggy-connect.js';

declare global { interface Window { PluggyConnect?: new (o: Record<string, unknown>) => { init(): void }; } }

function loadWidget(): Promise<void> {
  if (window.PluggyConnect) return Promise.resolve();
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = WIDGET_URL; s.onload = () => ok(); s.onerror = () => fail(new Error('Não foi possível carregar o widget da Pluggy.'));
    document.head.appendChild(s);
  });
}

@Component({
  imports: [FormsModule],
  template: `
  <h2>Importar e conectar bancos</h2>

  <div class="card"><h3>Open Finance (Pluggy)</h3>
    @if (!configured()) {
      <p class="warn">Pluggy não configurado. Preencha <code>PLUGGY_CLIENT_ID</code> e <code>PLUGGY_CLIENT_SECRET</code> em <code>sync/.env</code> e reinicie o serviço de sync.</p>
    } @else {
      <div class="row">
        <button class="pri" (click)="connect()" [disabled]="busy()">+ Conectar banco</button>
        <label class="mut"><input type="checkbox" [(ngModel)]="sandbox"> incluir banco de testes (sandbox)</label>
        <span class="sp"></span>
        <button (click)="sync()" [disabled]="busy() || items().length === 0">Sincronizar agora</button>
      </div>
      <p class="mut">O login no banco acontece dentro do widget da Pluggy — suas senhas não passam por este app.</p>
      @for (i of items(); track i.itemId) {
        <div class="row" style="padding:6px 0;border-top:1px solid var(--line)">
          <b>{{ i.connector ?? i.bank }}</b><span class="mut">{{ i.itemId }}</span><span class="sp"></span>
          <button class="link" (click)="renew(i)">renovar consentimento</button>
          <button class="link" (click)="remove(i)">desconectar</button>
        </div>
      } @empty { <p class="mut">Nenhum banco conectado ainda.</p> }
    }
    @if (msg()) { <p>{{ msg() }}</p> } @if (err()) { <p class="err">{{ err() }}</p> }
    @for (r of report(); track $index) {
      <div [class]="r.error ? 'err' : 'ok'">{{ r.bank }} {{ r.account ?? '' }}:
        {{ r.error ? r.error : r.added + ' novos, ' + r.duplicates + ' já existiam' }}</div>
    }
  </div>

  <div class="card"><h3>Importar arquivo (CSV/OFX)</h3><div class="row">
    <label>Banco <select [(ngModel)]="bank">@for (a of adapters(); track a.key) { <option [value]="a.key">{{ a.nome }}</option> }</select></label>
    <label>Tipo <select [(ngModel)]="type"><option value="conta">Conta corrente</option><option value="cartao">Cartão (fatura)</option></select></label>
    <label>Nome da conta <input [(ngModel)]="name" placeholder="Ex.: Nubank Cartão"></label></div>
    <p><input type="file" accept=".csv,.ofx,.txt" (change)="pick($event)"></p>
    <button class="pri" [disabled]="!file" (click)="go()">Importar</button>
    @if (fileMsg()) { <p>{{ fileMsg() }}</p> }</div>
  <div class="card"><h3>Como exportar</h3><p class="mut">Nubank: app → fatura → “Exportar CSV”; conta → extrato → exportar. Itaú: extrato/fatura → baixar OFX ou CSV.
    Outros bancos: escolha “Genérico” (OFX ou CSV com colunas data/descricao/valor).</p></div>`,
})
export class ImportPage implements OnInit {
  private api = inject(Api); private http = inject(HttpClient);
  adapters = signal<{ key: string; nome: string }[]>([]);
  configured = signal(false); items = signal<PluggyItem[]>([]); report = signal<SyncRow[]>([]);
  busy = signal(false); msg = signal(''); err = signal(''); fileMsg = signal('');
  sandbox = false; bank = 'nubank'; type = 'cartao'; name = ''; file?: File;

  async ngOnInit() {
    this.adapters.set(await firstValueFrom(this.http.get<{ key: string; nome: string }[]>('http://localhost:5090/adapters')));
    await this.status();
  }
  async status() { try { const s = await this.api.pluggyStatus(); this.configured.set(s.configured); this.items.set(s.items); } catch { this.err.set('Serviço de sync fora do ar (porta 5090).'); } }

  async connect(itemId?: string) {
    this.err.set(''); this.msg.set(''); this.busy.set(true);
    try {
      const { accessToken } = await this.api.connectToken(itemId);
      await loadWidget();
      new window.PluggyConnect!({
        connectToken: accessToken, includeSandbox: this.sandbox,
        onSuccess: async (data: { item: { id: string } }) => {
          try {
            const r = await this.api.saveItem(data.item.id);
            this.msg.set(`${r.connector} conectado. Sincronizando…`);
            await this.status(); await this.sync();
          } catch (e: any) { this.err.set(e?.error?.error ?? 'Falha ao salvar a conexão.'); this.busy.set(false); }
        },
        onError: (e: { message?: string }) => { this.err.set(e?.message ?? 'Erro no widget da Pluggy.'); this.busy.set(false); },
        onClose: () => this.busy.set(false),
      }).init();
    } catch (e: any) { this.err.set(e?.error?.error ?? e?.message ?? 'Falha ao abrir o widget.'); this.busy.set(false); }
  }
  renew(i: PluggyItem) { return this.connect(i.itemId); }
  async remove(i: PluggyItem) {
    if (!confirm(`Desconectar ${i.connector ?? i.bank}? Lançamentos já importados são mantidos.`)) return;
    await this.api.removeItem(i.itemId); await this.status();
  }
  async sync() {
    this.err.set(''); this.busy.set(true);
    try { this.report.set(await this.api.syncPluggy(365)); this.msg.set('Sincronização concluída.'); await this.api.refreshPendentes(); }
    catch (e: any) { this.err.set(e?.error?.error ?? 'Falha na sincronização.'); }
    finally { this.busy.set(false); }
  }

  pick(e: Event) { this.file = (e.target as HTMLInputElement).files?.[0]; }
  async go() {
    this.fileMsg.set('');
    try {
      const r = await this.api.importFile(this.bank, this.type, this.name || `${this.bank} ${this.type}`, this.file!.name, await this.file!.text());
      this.fileMsg.set(`${r.added} novos, ${r.duplicates} já existiam (${r.parsed} lidos).`);
      await this.api.refreshPendentes();
    } catch (e: any) { this.fileMsg.set(e?.error?.error ?? 'Falha na importação.'); }
  }
}
