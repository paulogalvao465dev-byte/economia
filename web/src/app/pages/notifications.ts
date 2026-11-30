import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SwPush } from '@angular/service-worker';
import { firstValueFrom } from 'rxjs';
import { Api, Digest, NotifSettings, SendReport } from '../api.service';

@Component({
  imports: [FormsModule],
  template: `
  <h2>Notificações diárias</h2>
  @if (s(); as s) {
    <div class="card">
      <div class="row"><label><input type="checkbox" [(ngModel)]="s.ativo"> <b>Enviar resumo diário</b></label><span class="sp"></span>
        <label>às <input type="time" [(ngModel)]="s.horario"></label></div>
      <p class="mut">Se o serviço estiver desligado no horário, o resumo sai assim que ele voltar (uma vez por dia).
        @if (s.ultimoEnvio) { Último envio: {{ s.ultimoEnvio }}. }</p>
      <label><input type="checkbox" [(ngModel)]="s.enviarSemNovidades"> Enviar mesmo quando não houver nada pendente</label>
    </div>

    <div class="card"><h3>O que avisar</h3>
      <div class="row">
        <label><input type="checkbox" [(ngModel)]="s.incluirPendentes"> Lançamentos para classificar</label>
        <label><input type="checkbox" [(ngModel)]="s.incluirDizimo"> Dízimo pendente</label>
        <label><input type="checkbox" [(ngModel)]="s.incluirLimites"> Limites (80% / estourado)</label>
        <label><input type="checkbox" [(ngModel)]="s.incluirParcelas"> Parcelas dos próximos 7 dias</label>
        <label><input type="checkbox" [(ngModel)]="s.incluirAReceber"> A receber</label></div>
      <p><button (click)="preview()">Ver prévia</button></p>
      @if (prev(); as p) { <div style="background:var(--bg);border-radius:8px;padding:10px 14px">
        <b>{{ p.titulo }}</b>@for (l of p.linhas; track $index) { <div>{{ l }}</div> }</div> }
    </div>

    <div class="card"><h3>Neste celular — notificação do app</h3>
      <label><input type="checkbox" [(ngModel)]="s.pushAtivo"> Enviar notificação para os aparelhos com o app instalado</label>
      @if (!push.isEnabled) {
        <p class="warn">As notificações do app só funcionam na versão instalada e em HTTPS. No Chrome do Android: abra o endereço do app → menu ⋮ → <b>Instalar app</b>.</p>
      } @else {
        <p class="mut">{{ dispositivos() }} aparelho(s) inscrito(s). @if (inscrito()) { <b class="ok">Este aparelho está inscrito.</b> }</p>
        @if (!inscrito()) { <button class="pri" (click)="ativarPush()" [disabled]="busy()">Ativar notificações neste aparelho</button> }
        @else { <button (click)="desativarPush()" [disabled]="busy()">Desativar neste aparelho</button> }
      }
    </div>

    <div class="card"><h3>Android — ntfy (opcional)</h3>
      <label><input type="checkbox" [(ngModel)]="s.ntfyAtivo"> Enviar pelo ntfy</label>
      <ol class="mut">
        <li>Instale o app <b>ntfy</b> (Play Store ou F-Droid).</li>
        <li>No app, toque em “+” e assine o tópico abaixo.</li>
      </ol>
      <div class="row"><label>Tópico <input [(ngModel)]="s.ntfyTopico" style="width:260px" placeholder="economia-xxxxxxxxxxxx"></label>
        <button (click)="randomTopic()">Gerar aleatório</button></div>
      <p class="mut">O tópico é a “senha”: quem o souber lê as mensagens. Use o gerado.</p>
      <label>Servidor <input [(ngModel)]="s.ntfyServidor" style="width:240px"></label>
    </div>

    <div class="card"><h3>WhatsApp — CallMeBot</h3>
      <label><input type="checkbox" [(ngModel)]="s.whatsAppAtivo"> Enviar pelo WhatsApp</label>
      <ol class="mut">
        <li>Salve o contato do CallMeBot e mande a mensagem de ativação (veja callmebot.com/blog/free-api-whatsapp-messages).</li>
        <li>Você recebe uma chave; informe-a abaixo junto com seu número.</li>
      </ol>
      <div class="row"><label>Telefone <input [(ngModel)]="s.whatsAppTelefone" placeholder="+5511999999999" style="width:170px"></label>
        <label>Chave <input type="password" [(ngModel)]="s.whatsAppChave" style="width:160px" autocomplete="off"></label></div>
      <p class="mut">Serviço de terceiros, não oficial: pode ficar fora do ar. Envia só para o seu número.</p>
    </div>

    <div class="row">
      <button class="pri" (click)="save()">Salvar</button>
      <button (click)="test()" [disabled]="busy()">Salvar e enviar teste</button>
      @if (msg()) { <span class="ok">{{ msg() }}</span> } @if (err()) { <span class="err">{{ err() }}</span> }
    </div>
    @if (report(); as r) { <div class="card" style="margin-top:12px">
      @for (c of r.sent; track c) { <div class="ok">✔ Enviado por {{ c }}</div> }
      @for (f of r.failed; track f.channel) { <div class="err">✘ {{ f.channel }}: {{ f.error }}</div> }
      @if (r.skipped) { <div class="warn">{{ r.skipped }}</div> }</div> }
  }`,
})
export class Notifications implements OnInit {
  private api = inject(Api); push = inject(SwPush);
  dispositivos = signal(0); inscrito = signal(false);
  s = signal<NotifSettings | null>(null); prev = signal<Digest | null>(null); report = signal<SendReport | null>(null);
  msg = signal(''); err = signal(''); busy = signal(false);

  async ngOnInit() {
    this.s.set(await this.api.get<NotifSettings>('/notifications/settings'));
    await this.pushState();
  }
  private async pushState() {
    this.dispositivos.set((await this.api.pushStatus()).dispositivos);
    if (this.push.isEnabled) this.inscrito.set(!!(await firstValueFrom(this.push.subscription)));
  }
  async ativarPush() {
    this.err.set(''); this.msg.set(''); this.busy.set(true);
    try {
      const { publicKey } = await this.api.pushStatus();
      const sub = await this.push.requestSubscription({ serverPublicKey: publicKey });
      const j = sub.toJSON();
      await this.api.post('/push/subscribe', { endpoint: j.endpoint, keys: { p256dh: j.keys?.['p256dh'], auth: j.keys?.['auth'] }, dispositivo: navigator.userAgent.slice(0, 80) });
      this.s()!.pushAtivo = true; await this.save(false);
      await this.pushState(); this.msg.set('Notificações ativadas neste aparelho.');
    } catch (e: any) { this.err.set(e?.name === 'NotAllowedError' ? 'Permissão de notificação negada. Libere nas configurações do navegador.' : e?.error?.error ?? e?.message ?? 'Erro ao ativar.'); }
    finally { this.busy.set(false); }
  }
  async desativarPush() {
    this.busy.set(true);
    try {
      const sub = await firstValueFrom(this.push.subscription);
      if (sub) await this.api.post('/push/unsubscribe', { endpoint: sub.endpoint });
      await this.push.unsubscribe(); await this.pushState();
    } catch (e: any) { this.err.set(e?.message ?? 'Erro.'); } finally { this.busy.set(false); }
  }
  randomTopic() {
    const b = crypto.getRandomValues(new Uint8Array(12));
    this.s()!.ntfyTopico = 'economia-' + [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  async preview() { await this.save(false); this.prev.set(await this.api.get<Digest>('/notifications/preview')); }
  async save(show = true): Promise<boolean> {
    this.err.set(''); this.msg.set('');
    try { await this.api.put('/notifications/settings', this.s()); if (show) this.msg.set('Salvo.'); return true; }
    catch (e: any) { this.err.set(e?.error?.error ?? 'Erro ao salvar.'); return false; }
  }
  async test() {
    this.report.set(null); this.busy.set(true);
    try {
      if (!(await this.save(false))) return;
      this.report.set(await this.api.sendTest());
    } catch (e: any) { this.err.set(e?.error?.error ?? 'Serviço de sync fora do ar (porta 5090).'); }
    finally { this.busy.set(false); }
  }
}
