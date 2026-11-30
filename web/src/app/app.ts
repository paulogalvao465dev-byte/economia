import { Component, inject, OnInit } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Api } from './api.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <nav>
      <h1>💰 Economia</h1>
      @for (l of links; track l.to) {
        <a [routerLink]="l.to" routerLinkActive="on">
          <span class="material-symbols-outlined">{{ l.icon }}</span>{{ l.label }}
          @if (l.to === 'classificar' && api.pendentes() > 0) { <b class="badge">{{ api.pendentes() }}</b> }
        </a>
      }
    </nav>
    <main><router-outlet /></main>`,
})
export class App implements OnInit {
  api = inject(Api);
  links = [
    { to: 'dashboard', label: 'Painel', icon: 'dashboard' },
    { to: 'classificar', label: 'Classificar', icon: 'inbox' },
    { to: 'transacoes', label: 'Transações', icon: 'receipt_long' },
    { to: 'parcelamentos', label: 'Parcelamentos', icon: 'credit_card' },
    { to: 'recorrentes', label: 'Recorrentes', icon: 'autorenew' },
    { to: 'projecao', label: 'Projeção', icon: 'timeline' },
    { to: 'reserva', label: 'Reservas', icon: 'savings' },
    { to: 'dizimo', label: 'Dízimo', icon: 'volunteer_activism' },
    { to: 'reembolsos', label: 'Reembolsos', icon: 'payments' },
    { to: 'notificacoes', label: 'Notificações', icon: 'notifications' },
    { to: 'classificacoes', label: 'Configurações', icon: 'tune' },
    { to: 'importar', label: 'Importar', icon: 'upload_file' },
  ];
  ngOnInit() { this.api.refreshPendentes().catch(() => {}); }
}
