import { ntfy, pushChannel, whatsapp } from "./channels.js";
import type { Channel, Ctx } from "./types.js";

const API = () => process.env.API_URL ?? "http://localhost:5080";
const KEY = () => process.env.INGEST_API_KEY ?? "troque-esta-chave";

const pad = (n: number) => String(n).padStart(2, "0");
/** Data e hora no fuso do processo (defina TZ=America/Sao_Paulo). */
export const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Devido se já passou do horário e ainda não foi enviado hoje (recupera envio perdido com o PC desligado). */
export function isDue(now: Date, horario: string, ultimoEnvio: string | null): boolean {
  return ultimoEnvio !== localDate(now) && localTime(now) >= horario;
}

async function removeSub(id: number) {
  await fetch(`${API()}/api/push/subscriptions/${id}`, { method: "DELETE", headers: { "X-Api-Key": KEY() } });
}

const channels: Channel[] = [ntfy, whatsapp, pushChannel({ removeSub })];

async function getDispatch(today: string) {
  const r = await fetch(`${API()}/api/notifications/dispatch?today=${today}`, { headers: { "X-Api-Key": KEY() } });
  if (!r.ok) throw new Error(`API ${r.status}`);
  return (await r.json()) as Ctx;
}

async function markSent(today: string) {
  const r = await fetch(`${API()}/api/notifications/sent?today=${today}`, { method: "POST", headers: { "X-Api-Key": KEY() } });
  if (!r.ok) throw new Error(`API ${r.status}`);
}

export interface SendReport { sent: string[]; failed: { channel: string; error: string }[]; skipped?: string; }

/** `force` (botão "Enviar teste") ignora horário, "ativo" e "enviar sem novidades", e não marca o dia como enviado. */
export async function runNotifications(opts: { force?: boolean; now?: Date } = {}): Promise<SendReport> {
  const now = opts.now ?? new Date();
  const today = localDate(now);
  const ctx = await getDispatch(today);
  const { settings: s, digest } = ctx;

  if (!opts.force) {
    if (!s.ativo) return { sent: [], failed: [], skipped: "desativado" };
    if (!isDue(now, s.horario, s.ultimoEnvio)) return { sent: [], failed: [], skipped: "fora do horário ou já enviado hoje" };
    if (digest.vazio && !s.enviarSemNovidades) { await markSent(today); return { sent: [], failed: [], skipped: "nada a avisar" }; }
  }

  const active = channels.filter((c) => c.enabled(ctx));
  if (active.length === 0) return { sent: [], failed: [], skipped: "nenhum canal configurado" };

  const sendCtx: Ctx = opts.force ? { ...ctx, digest: { ...digest, titulo: `[Teste] ${digest.titulo}` } } : ctx;
  const report: SendReport = { sent: [], failed: [] };
  for (const c of active) {
    try { await c.send(sendCtx); report.sent.push(c.name); }
    catch (e) { report.failed.push({ channel: c.name, error: (e as Error).message }); }
  }
  // Só marca como enviado se ao menos um canal entregou; senão tenta de novo no próximo minuto.
  if (!opts.force && report.sent.length > 0) await markSent(today);
  return report;
}

let running = false;
/** Chamado a cada minuto pelo cron. Evita execuções sobrepostas. */
export async function tick() {
  if (running) return;
  running = true;
  try {
    const r = await runNotifications();
    if (r.sent.length || r.failed.length) console.log("notificações:", JSON.stringify(r));
  } catch (e) { console.error("notificações falharam:", (e as Error).message); }
  finally { running = false; }
}
