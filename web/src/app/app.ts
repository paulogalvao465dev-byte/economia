import { Component, effect, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Api } from './api.service';
import { Auth } from './auth';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    @if (auth.logged()) {
      <nav [class.open]="menuOpen()">
        <h1>💰 Economia</h1>
        @for (l of links; track l.to) {
          <a [routerLink]="l.to" routerLinkActive="on" [class.main]="l.main" (click)="menuOpen.set(false)">
            <span class="material-symbols-outlined">{{ l.icon }}</span><span class="lbl">{{ l.label }}</span>
            @if (l.to === 'classificar' && api.pendentes() > 0) { <b class="badge">{{ api.pendentes() }}</b> }
          </a>
        }
        <button class="more" (click)="menuOpen.set(!menuOpen())" aria-label="Mais opções">
          <span class="material-symbols-outlined">{{ menuOpen() ? 'close' : 'menu' }}</span><span class="lbl">Mais</span></button>
      </nav>
    }
    <main [class.bare]="!auth.logged()"><router-outlet /></main>`,
})
export class App implements OnInit {
  api = inject(Api); auth = inject(Auth); private router = inject(Router);
  menuOpen = signal(false);
  links = [
    { to: 'dashboard', label: 'Painel', icon: 'dashboard', main: true },
    { to: 'classificar', label: 'Classificar', icon: 'inbox', main: true },
    { to: 'transacoes', label: 'Transações', icon: 'receipt_long', main: true },
    { to: 'reserva', label: 'Reservas', icon: 'savings', main: true },
    { to: 'parcelamentos', label: 'Parcelamentos', icon: 'credit_card' },
    { to: 'recorrentes', label: 'Recorrentes', icon: 'autorenew' },
    { to: 'projecao', label: 'Projeção', icon: 'timeline' },
    { to: 'dizimo', label: 'Dízimo', icon: 'volunteer_activism' },
    { to: 'reembolsos', label: 'Reembolsos', icon: 'payments' },
    { to: 'notificacoes', label: 'Notificações', icon: 'notifications' },
    { to: 'classificacoes', label: 'Configurações', icon: 'tune' },
    { to: 'importar', label: 'Importar', icon: 'upload_file' },
    { to: 'conta', label: 'Conta', icon: 'manage_accounts' },
  ];
  constructor() { effect(() => { if (this.auth.logged()) this.api.refreshPendentes().catch(() => {}); }); }
  async ngOnInit() { await this.auth.refresh(); }
}
