import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: 'dashboard', loadComponent: () => import('./pages/dashboard').then(m => m.Dashboard) },
  { path: 'classificar', loadComponent: () => import('./pages/inbox').then(m => m.InboxPage) },
  { path: 'transacoes', loadComponent: () => import('./pages/transactions').then(m => m.Transactions) },
  { path: 'parcelamentos', loadComponent: () => import('./pages/installments').then(m => m.Installments) },
  { path: 'recorrentes', loadComponent: () => import('./pages/recurring').then(m => m.Recurring) },
  { path: 'projecao', loadComponent: () => import('./pages/projection').then(m => m.Projection) },
  { path: 'reserva', loadComponent: () => import('./pages/reserve').then(m => m.Reserve) },
  { path: 'dizimo', loadComponent: () => import('./pages/tithing').then(m => m.Tithing) },
  { path: 'notificacoes', loadComponent: () => import('./pages/notifications').then(m => m.Notifications) },
  { path: 'reembolsos', loadComponent: () => import('./pages/reimbursements').then(m => m.Reimbursements) },
  { path: 'classificacoes', loadComponent: () => import('./pages/settings').then(m => m.Settings) },
  { path: 'importar', loadComponent: () => import('./pages/import').then(m => m.ImportPage) },
];
