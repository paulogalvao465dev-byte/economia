import * as webpush from "web-push";
import type { Channel } from "./types.js";

/** ntfy: publicação em JSON (aceita acentos/emoji no título, ao contrário de headers HTTP). */
export const ntfy: Channel = {
  name: "ntfy",
  enabled: ({ settings: s }) => s.ntfyAtivo && !!s.ntfyTopico,
  async send({ settings: s, digest: d }) {
    const r = await fetch(s.ntfyServidor, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic: s.ntfyTopico, title: d.titulo, message: d.texto, priority: d.vazio ? 2 : 3, tags: [d.vazio ? "white_check_mark" : "moneybag"] }),
    });
    if (!r.ok) throw new Error(`ntfy ${r.status}`);
  },
};

/** CallMeBot (não oficial): envia WhatsApp para o próprio número que ativou a chave. */
export const whatsapp: Channel = {
  name: "whatsapp",
  enabled: ({ settings: s }) => s.whatsAppAtivo && !!s.whatsAppTelefone && !!s.whatsAppChave,
  async send({ settings: s, digest: d }) {
    const url = new URL(process.env.CALLMEBOT_URL ?? "https://api.callmebot.com/whatsapp.php");
    url.searchParams.set("phone", s.whatsAppTelefone);
    url.searchParams.set("text", `*${d.titulo}*\n${d.texto}`);
    url.searchParams.set("apikey", s.whatsAppChave!);
    const r = await fetch(url);
    const body = await r.text();
    // O CallMeBot responde 200 mesmo em alguns erros; o texto indica a falha.
    if (!r.ok || /error|invalid|not\s+activated|apikey/i.test(body)) throw new Error(`CallMeBot: ${body.replace(/<[^>]+>/g, " ").trim().slice(0, 140) || r.status}`);
  },
};

export type PushSender = (sub: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string, opts: webpush.RequestOptions) => Promise<unknown>;

/** Corpo no formato do service worker do Angular (ngsw): ele mesmo exibe a notificação e abre a tela certa ao tocar. */
export function ngswPayload(title: string, body: string, url = "/classificar") {
  return JSON.stringify({ notification: {
    title, body, icon: "icons/icon-192x192.png", badge: "icons/badge-72x72.png", tag: "economia-diario", renotify: true,
    data: { onActionClick: { default: { operation: "navigateLastFocusedOrOpen", url } } },
  } });
}

/** Push dentro do app (PWA instalado no Android). Assinaturas expiradas (404/410) são removidas na API. */
export function pushChannel(deps: { sender?: PushSender; removeSub?: (id: number) => Promise<void> } = {}): Channel {
  const sender: PushSender = deps.sender ?? ((sub, payload, opts) => webpush.sendNotification(sub, payload, opts));
  return {
    name: "push",
    enabled: ({ settings: s, push }) => s.pushAtivo && (push?.assinaturas.length ?? 0) > 0,
    async send({ digest: d, push }) {
      const p = push!;
      webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:noreply@economia.local", p.publica, p.privada);
      const payload = ngswPayload(d.titulo, d.texto);
      let ok = 0; const erros: string[] = [];
      for (const sub of p.assinaturas) {
        try { await sender({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 86_400, urgency: "normal" }); ok++; }
        catch (e: any) {
          if (e?.statusCode === 404 || e?.statusCode === 410) await deps.removeSub?.(sub.id); // aparelho desinstalou/revogou
          else erros.push(`${e?.statusCode ?? ""} ${e?.message ?? e}`.trim());
        }
      }
      if (ok === 0 && erros.length > 0) throw new Error(`Web Push: ${erros[0]}`);
    },
  };
}
