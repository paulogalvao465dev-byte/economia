import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth, PasskeyInfo } from '../auth';

@Component({
  imports: [FormsModule],
  template: `
  <h2>Conta e segurança</h2>
  <p class="mut">Conectado como <b>{{ auth.state()?.usuario }}</b>.</p>

  <div class="card"><h3>Biometria (passkey)</h3>
    @if (!auth.passkeySupported) { <p class="warn">Este navegador não suporta passkeys. Abra no Chrome do Android e instale o app.</p> }
    @else {
      <p class="mut">Cadastre este aparelho para entrar só com digital ou rosto. Requer a página aberta em HTTPS.</p>
      <div class="row"><input [(ngModel)]="nome" placeholder="Nome do aparelho" style="width:200px"><button class="pri" (click)="add()" [disabled]="busy()">Ativar biometria neste aparelho</button></div>
    }
    @for (p of keys(); track p.id) {
      <div class="row" style="padding:8px 0;border-top:1px solid var(--line)"><span class="material-symbols-outlined">fingerprint</span>
        <b>{{ p.nome }}</b><span class="mut">criada {{ p.criadoEm.slice(0,10) }}@if (p.ultimoUso) { · último uso {{ p.ultimoUso.slice(0,10) }} }</span>
        <span class="sp"></span><button class="link" (click)="remove(p)">remover</button></div>
    } @empty { <p class="mut">Nenhuma biometria cadastrada.</p> }
  </div>

  <div class="card"><h3>Trocar senha</h3>
    <div class="row"><input type="password" placeholder="Senha atual" [(ngModel)]="atual" autocomplete="current-password">
      <input type="password" placeholder="Nova senha (mín. 10)" [(ngModel)]="nova" autocomplete="new-password">
      <button (click)="changePw()">Trocar</button></div>
  </div>

  @if (msg()) { <p class="ok">{{ msg() }}</p> } @if (err()) { <p class="err">{{ err() }}</p> }
  <p><button (click)="sair()">Sair</button></p>`,
})
export class Account implements OnInit {
  auth = inject(Auth); private router = inject(Router);
  keys = signal<PasskeyInfo[]>([]); msg = signal(''); err = signal(''); busy = signal(false);
  nome = /android/i.test(navigator.userAgent) ? 'Celular Android' : 'Este aparelho'; atual = ''; nova = '';

  async ngOnInit() { await this.load(); }
  async load() { this.keys.set(await this.auth.passkeys()); }
  private async run(ok: string, fn: () => Promise<unknown>) {
    this.msg.set(''); this.err.set(''); this.busy.set(true);
    try { await fn(); this.msg.set(ok); await this.load(); }
    catch (e: any) { this.err.set(e?.error?.error ?? (e?.name === 'NotAllowedError' ? 'Cancelado.' : e?.message ?? 'Erro.')); }
    finally { this.busy.set(false); }
  }
  add() { return this.run('Biometria cadastrada. Na próxima vez, entre só com ela.', () => this.auth.registerPasskey(this.nome)); }
  remove(p: PasskeyInfo) { if (confirm(`Remover "${p.nome}"?`)) return this.run('Removida.', () => this.auth.removePasskey(p.id)); return; }
  changePw() { return this.run('Senha trocada.', async () => { await this.auth.changePassword(this.atual, this.nova); this.atual = this.nova = ''; }); }
  async sair() { await this.auth.logout(); await this.router.navigateByUrl('/entrar'); }
}
