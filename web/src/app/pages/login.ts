import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth } from '../auth';

@Component({
  imports: [FormsModule],
  styles: [`.box{max-width:380px;margin:8vh auto 0;padding:0 4px} .big{width:100%;padding:14px;font-size:16px} label{display:block;margin:10px 0 4px}
    input{width:100%} h1{margin:0 0 4px} .logo{width:64px;height:64px;border-radius:16px;margin-bottom:12px}`],
  template: `
  <div class="box">
    <img class="logo" src="icons/icon-192x192.png" alt="">
    <h1>Economia</h1>
    @if (auth.state(); as st) {
      @if (!st.configurado) {
        <p class="mut">Primeiro acesso. Crie sua conta com o <b>código de instalação</b> que aparece no log da API ao iniciar (ou em <code>AUTH_SETUP_CODE</code>).</p>
        <div class="card">
          <label for="codigo">Código de instalação</label><input id="codigo" name="codigo" [(ngModel)]="codigo" autocomplete="off" autocapitalize="characters">
          <label for="usuario">Usuário</label><input id="usuario" name="username" [(ngModel)]="usuario" autocomplete="username" autocapitalize="none">
          <label for="senha">Senha (mínimo 10 caracteres)</label><input id="senha" name="new-password" type="password" [(ngModel)]="senha" autocomplete="new-password">
          <p><button class="pri big" (click)="setup()" [disabled]="busy()">Criar conta</button></p>
        </div>
      } @else {
        @if (auth.passkeySupported && !soSenha()) {
          <p class="mut">Entre com a biometria deste celular.</p>
          <button class="pri big" (click)="bio()" [disabled]="busy()"><span class="material-symbols-outlined" style="vertical-align:middle">fingerprint</span> Entrar com biometria</button>
          <p style="text-align:center"><button class="link" (click)="soSenha.set(true)">Usar usuário e senha</button></p>
        } @else {
          <div class="card">
            <label for="usuario">Usuário</label><input id="usuario" name="username" [(ngModel)]="usuario" autocomplete="username" autocapitalize="none">
            <label for="senha">Senha</label><input id="senha" name="password" type="password" [(ngModel)]="senha" autocomplete="current-password" (keyup.enter)="entrar()">
            <p><button class="pri big" (click)="entrar()" [disabled]="busy()">Entrar</button></p>
          </div>
          @if (auth.passkeySupported) { <p style="text-align:center"><button class="link" (click)="soSenha.set(false)">Usar biometria</button></p> }
        }
      }
    }
    @if (err()) { <p class="err">{{ err() }}</p> }
  </div>`,
})
export class Login implements OnInit {
  auth = inject(Auth); private router = inject(Router);
  codigo = ''; usuario = ''; senha = '';
  soSenha = signal(false); busy = signal(false); err = signal('');

  async ngOnInit() { await this.auth.refresh(); if (this.auth.logged()) this.router.navigateByUrl('/dashboard'); }

  private async run(fn: () => Promise<void>) {
    this.err.set(''); this.busy.set(true);
    try { await fn(); if (this.auth.logged()) await this.router.navigateByUrl('/dashboard'); }
    catch (e: any) {
      this.err.set(e?.status === 429 ? 'Muitas tentativas. Aguarde um minuto.' : e?.error?.error ?? (e?.name === 'NotAllowedError' ? 'Biometria cancelada.' : e?.message ?? 'Não foi possível entrar.'));
    } finally { this.busy.set(false); }
  }
  setup() { return this.run(() => this.auth.setup(this.codigo, this.usuario, this.senha)); }
  entrar() { return this.run(() => this.auth.login(this.usuario, this.senha)); }
  bio() { return this.run(() => this.auth.loginWithPasskey()); }
}
