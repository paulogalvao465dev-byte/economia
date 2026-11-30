import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

// Mesma origem: em dev o proxy (proxy.conf.json) e em produção o nginx encaminham /api e /sync.
export const API = '/api';
export const SYNC = '/sync';

export interface Classification { id?: number; nome: string; cor: string; icone: string; limiteMensal?: number | null; reservaMensal?: number | null; pagoPorOutro: boolean; payerId?: number | null; ativa: boolean; }
export interface Payer { id?: number; nome: string; }
export interface Split { id?: number; classificationId: number; valor: number; recebido?: boolean; }
export interface Tx { id: number; accountId: number; data: string; descricao: string; valor: number; tipo: 0 | 1; classificada: boolean; splits: Split[]; installmentPlanId?: number | null; }
export interface InboxItem { transacao: Tx; sugestaoClassificationId: number | null; }
export interface Inbox { pendentes: number; dias: { data: string; itens: InboxItem[] }[]; }
export interface Tithe { mes: string; renda: number; devido: number; pago: number; pendente: number; ofertas: number; }
export interface Dashboard {
  mes: string; entradas: number; saidas: number; saldo: number; gastoProprio: number; naoClassificado: number; aReceber: number; pendentesClassificacao: number;
  porClassificacao: { id: number; nome: string; cor: string; icone: string; pagoPorOutro: boolean; gastoBruto: number; gasto: number; limite: number | null; percentual: number | null; status: string; reservaMensal: number | null }[];
  dizimo: Tithe;
}

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  pendentes = signal(0);
  pushStatus = () => firstValueFrom(this.http.get<{ publicKey: string; dispositivos: number }>(`${API}/push/status`));

  get = <T>(path: string, params?: Record<string, string | number>) => firstValueFrom(this.http.get<T>(`${API}${path}`, { params }));
  post = <T>(path: string, body: unknown = {}, params?: Record<string, string | number | boolean>) => firstValueFrom(this.http.post<T>(`${API}${path}`, body, { params }));
  put = <T>(path: string, body: unknown) => firstValueFrom(this.http.put<T>(`${API}${path}`, body));
  del = (path: string) => firstValueFrom(this.http.delete(`${API}${path}`));

  classifications = () => this.get<Classification[]>('/classifications');
  async refreshPendentes() { this.pendentes.set((await this.get<Inbox>('/inbox')).pendentes); }

  importFile(bank: string, accountType: string, accountName: string, filename: string, content: string) {
    return firstValueFrom(this.http.post<{ parsed: number; added: number; duplicates: number }>(
      `${SYNC}/import/${bank}`, content, { params: { accountType, accountName, filename }, headers: { 'Content-Type': 'text/plain' } }));
  }
  syncPluggy = (days = 90) => firstValueFrom(this.http.post<SyncRow[]>(`${SYNC}/sync`, {}, { params: { days } }));
  sendTest = () => firstValueFrom(this.http.post<SendReport>(`${SYNC}/notify/test`, {}));
  pluggyStatus = () => firstValueFrom(this.http.get<{ configured: boolean; items: PluggyItem[] }>(`${SYNC}/pluggy/status`));
  connectToken = (itemId?: string) => firstValueFrom(this.http.post<{ accessToken: string }>(`${SYNC}/pluggy/connect-token`, {}, { params: itemId ? { itemId } : {} }));
  saveItem = (itemId: string) => firstValueFrom(this.http.post<{ connector: string }>(`${SYNC}/pluggy/items`, { itemId }));
  removeItem = (itemId: string) => firstValueFrom(this.http.delete(`${SYNC}/pluggy/items/${itemId}`));
}

export interface HistoryMonth { mes: string; entradas: number; saidas: number; }
export interface ReserveSummary { id: number; nome: string; cor: string; icone: string; resumo: { metaMensal: number | null; saldo: number; aportadoMes: number; retiradoMes: number; faltaNoMes: number; percentualMes: number | null; }; }
export interface ReserveEntry { id: number; classificationId: number; data: string; valor: number; nota?: string | null; }

export interface NotifSettings { ativo: boolean; pushAtivo: boolean; horario: string; ntfyAtivo: boolean; ntfyServidor: string; ntfyTopico: string; whatsAppAtivo: boolean; whatsAppTelefone: string; whatsAppChave: string | null; incluirPendentes: boolean; incluirDizimo: boolean; incluirLimites: boolean; incluirParcelas: boolean; incluirAReceber: boolean; enviarSemNovidades: boolean; ultimoEnvio: string | null; }
export interface Digest { titulo: string; linhas: string[]; vazio: boolean; }
export interface SendReport { sent: string[]; failed: { channel: string; error: string }[]; skipped?: string; }

export interface PluggyItem { bank: string; itemId: string; connector?: string; createdAt: string; }
export interface SyncRow { bank: string; account?: string; added?: number; duplicates?: number; error?: string; }

export const brl = (v: number | null | undefined) => (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const thisMonth = () => new Date().toISOString().slice(0, 7);
