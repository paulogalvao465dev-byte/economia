import type { Channel } from "./types.js";

/** ntfy: publicação em JSON (aceita acentos/emoji no título, ao contrário de headers HTTP). */
export const ntfy: Channel = {
  name: "ntfy",
  enabled: (s) => s.ntfyAtivo && !!s.ntfyTopico,
  async send(s, d) {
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
  enabled: (s) => s.whatsAppAtivo && !!s.whatsAppTelefone && !!s.whatsAppChave,
  async send(s, d) {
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
