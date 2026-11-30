import { HttpClient, HttpInterceptorFn } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, firstValueFrom, throwError } from 'rxjs';

interface Status { configurado: boolean; autenticado: boolean; usuario?: string | null; }
export interface PasskeyInfo { id: number; nome: string; criadoEm: string; ultimoUso: string | null; }

const b64uToBuf = (s: string) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
  return Uint8Array.from(b, c => c.charCodeAt(0)).buffer;
};
const bufToB64u = (buf: ArrayBuffer | null | undefined) => {
  if (!buf) return null;
  let s = ''; new Uint8Array(buf).forEach(b => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

@Injectable({ providedIn: 'root' })
export class Auth {
  private http = inject(HttpClient);
  state = signal<Status | null>(null);
  logged = computed(() => this.state()?.autenticado === true);
  passkeySupported = typeof window !== 'undefined' && !!window.PublicKeyCredential;

  async refresh() { this.state.set(await firstValueFrom(this.http.get<Status>('/api/auth/status'))); }
  async setup(codigo: string, usuario: string, senha: string) { await firstValueFrom(this.http.post('/api/auth/setup', { codigo, usuario, senha })); await this.refresh(); }
  async login(usuario: string, senha: string) { await firstValueFrom(this.http.post('/api/auth/login', { usuario, senha })); await this.refresh(); }
  async logout() { await firstValueFrom(this.http.post('/api/auth/logout', {})); await this.refresh(); }
  changePassword(atual: string, nova: string) { return firstValueFrom(this.http.post('/api/auth/change-password', { atual, nova })); }

  // ---------- Passkeys (biometria do celular) ----------
  passkeys() { return firstValueFrom(this.http.get<PasskeyInfo[]>('/api/auth/passkeys')); }
  removePasskey(id: number) { return firstValueFrom(this.http.delete(`/api/auth/passkeys/${id}`)); }

  async registerPasskey(nome: string) {
    const o: any = await firstValueFrom(this.http.post('/api/auth/passkeys/register/options', {}));
    const cred = await navigator.credentials.create({ publicKey: {
      ...o,
      challenge: b64uToBuf(o.challenge),
      user: { ...o.user, id: b64uToBuf(o.user.id) },
      excludeCredentials: (o.excludeCredentials ?? []).map((c: any) => ({ ...c, id: b64uToBuf(c.id) })),
    } }) as PublicKeyCredential | null;
    if (!cred) throw new Error('Cadastro cancelado.');
    const r = cred.response as AuthenticatorAttestationResponse;
    await firstValueFrom(this.http.post('/api/auth/passkeys/register', {
      id: cred.id, rawId: bufToB64u(cred.rawId), type: cred.type,
      response: { attestationObject: bufToB64u(r.attestationObject), clientDataJSON: bufToB64u(r.clientDataJSON), transports: r.getTransports?.() ?? [] },
      clientExtensionResults: cred.getClientExtensionResults(),
    }, { params: { nome } }));
  }

  async loginWithPasskey() {
    const { id, options: o } = await firstValueFrom(this.http.post<any>('/api/auth/passkeys/login/options', {}));
    const cred = await navigator.credentials.get({ publicKey: {
      ...o,
      challenge: b64uToBuf(o.challenge),
      allowCredentials: (o.allowCredentials ?? []).map((c: any) => ({ ...c, id: b64uToBuf(c.id) })),
    } }) as PublicKeyCredential | null;
    if (!cred) throw new Error('Biometria cancelada.');
    const r = cred.response as AuthenticatorAssertionResponse;
    await firstValueFrom(this.http.post('/api/auth/passkeys/login', { id, resposta: {
      id: cred.id, rawId: bufToB64u(cred.rawId), type: cred.type,
      response: { authenticatorData: bufToB64u(r.authenticatorData), signature: bufToB64u(r.signature),
        clientDataJSON: bufToB64u(r.clientDataJSON), userHandle: bufToB64u(r.userHandle) },
      clientExtensionResults: cred.getClientExtensionResults(),
    } }));
    await this.refresh();
  }
}

export const authGuard: CanActivateFn = async () => {
  const a = inject(Auth), router = inject(Router);
  if (a.state() === null) await a.refresh();
  return a.logged() || router.createUrlTree(['/entrar']);
};

/** Sessão expirada em qualquer chamada vira volta para o login (exceto as próprias chamadas de /auth). */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const a = inject(Auth), router = inject(Router);
  return next(req).pipe(catchError(err => {
    if (err.status === 401 && !req.url.includes('/auth/')) {
      a.state.update(s => (s ? { ...s, autenticado: false } : s));
      router.navigate(['/entrar']);
    }
    return throwError(() => err);
  }));
};
