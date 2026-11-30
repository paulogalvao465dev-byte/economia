import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { isDue, runNotifications } from "../src/notify/dispatcher.js";

let api: Server, ntfy: Server, cmb: Server;
let settings: any, digest: any;
let marked: string[], ntfyBodies: any[], cmbUrls: string[], cmbReply: string;

const listen = (s: Server) => new Promise<number>((r) => s.listen(0, () => r((s.address() as AddressInfo).port)));
const read = (req: any) => new Promise<string>((r) => { let b = ""; req.on("data", (c: string) => (b += c)); req.on("end", () => r(b)); });

before(async () => {
  api = createServer((req, res) => {
    const url = new URL(req.url!, "http://x");
    if (req.headers["x-api-key"] !== "k") { res.writeHead(401).end(); return; }
    if (url.pathname === "/api/notifications/dispatch") { res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ settings, digest })); return; }
    if (url.pathname === "/api/notifications/sent") { marked.push(url.searchParams.get("today")!); res.writeHead(204).end(); return; }
    res.writeHead(404).end();
  });
  ntfy = createServer(async (req, res) => { ntfyBodies.push(JSON.parse(await read(req))); res.writeHead(200).end("{}"); });
  cmb = createServer((req, res) => { cmbUrls.push(req.url!); res.writeHead(200).end(cmbReply); });
  process.env.API_URL = `http://localhost:${await listen(api)}`;
  process.env.INGEST_API_KEY = "k";
  process.env.CALLMEBOT_URL = `http://localhost:${await listen(cmb)}/whatsapp.php`;
  (globalThis as any).__ntfy = `http://localhost:${await listen(ntfy)}`;
});
after(() => { api.close(); ntfy.close(); cmb.close(); });

beforeEach(() => {
  marked = []; ntfyBodies = []; cmbUrls = []; cmbReply = "Message queued. You will receive it in a few seconds.";
  digest = { titulo: "Economia — resumo de hoje", linhas: ["📥 3 lançamentos aguardando classificação"], vazio: false, texto: "📥 3 lançamentos aguardando classificação" };
  settings = { ativo: true, horario: "20:00", ntfyAtivo: true, ntfyServidor: (globalThis as any).__ntfy, ntfyTopico: "meu-topico",
    whatsAppAtivo: false, whatsAppTelefone: "+5511999999999", whatsAppChave: "123456", enviarSemNovidades: false, ultimoEnvio: null };
});

const at = (h: number, m = 0) => new Date(2026, 10, 30, h, m); // 30/11/2026 hora local

test("isDue: só depois do horário e uma vez por dia", () => {
  assert.equal(isDue(at(19, 59), "20:00", null), false);
  assert.equal(isDue(at(20, 0), "20:00", null), true);
  assert.equal(isDue(at(23, 30), "20:00", null), true);            // PC ligou tarde: recupera
  assert.equal(isDue(at(21, 0), "20:00", "2026-11-30"), false);    // já enviado hoje
  assert.equal(isDue(at(21, 0), "20:00", "2026-11-29"), true);
});

test("envia no ntfy com título e texto e marca o dia como enviado", async () => {
  const r = await runNotifications({ now: at(20, 1) });
  assert.deepEqual(r.sent, ["ntfy"]);
  assert.equal(ntfyBodies[0].topic, "meu-topico");
  assert.equal(ntfyBodies[0].title, "Economia — resumo de hoje");
  assert.match(ntfyBodies[0].message, /3 lançamentos/);
  assert.deepEqual(marked, ["2026-11-30"]);
});

test("não envia antes do horário nem quando desativado", async () => {
  assert.match((await runNotifications({ now: at(19, 0) })).skipped!, /horário/);
  settings.ativo = false;
  assert.equal((await runNotifications({ now: at(21, 0) })).skipped, "desativado");
  assert.equal(ntfyBodies.length, 0);
});

test("resumo vazio: não envia, mas marca o dia; com 'enviar sem novidades' envia", async () => {
  digest = { titulo: "Economia — tudo em dia", linhas: ["✅ Nada pendente hoje."], vazio: true, texto: "✅ Nada pendente hoje." };
  const r = await runNotifications({ now: at(21) });
  assert.equal(r.skipped, "nada a avisar"); assert.equal(ntfyBodies.length, 0); assert.deepEqual(marked, ["2026-11-30"]);
  marked = []; settings.enviarSemNovidades = true;
  assert.deepEqual((await runNotifications({ now: at(21) })).sent, ["ntfy"]);
});

test("WhatsApp via CallMeBot leva telefone, chave e texto codificado", async () => {
  settings.ntfyAtivo = false; settings.whatsAppAtivo = true;
  const r = await runNotifications({ now: at(21) });
  assert.deepEqual(r.sent, ["whatsapp"]);
  const q = new URL(cmbUrls[0], "http://x").searchParams;
  assert.equal(q.get("phone"), "+5511999999999"); assert.equal(q.get("apikey"), "123456");
  assert.match(q.get("text")!, /resumo de hoje[\s\S]*3 lançamentos/);
});

test("falha em um canal não impede o outro, e se algum entregou o dia é marcado", async () => {
  settings.whatsAppAtivo = true; cmbReply = "ERROR: apikey is invalid";
  const r = await runNotifications({ now: at(21) });
  assert.deepEqual(r.sent, ["ntfy"]); assert.equal(r.failed[0].channel, "whatsapp"); assert.match(r.failed[0].error, /CallMeBot/);
  assert.deepEqual(marked, ["2026-11-30"]);
});

test("se todos os canais falham, NÃO marca o dia (tenta de novo no próximo minuto)", async () => {
  settings.ntfyServidor = "http://localhost:1"; // recusa conexão
  const r = await runNotifications({ now: at(21) });
  assert.equal(r.sent.length, 0); assert.equal(r.failed.length, 1); assert.deepEqual(marked, []);
});

test("teste forçado ignora horário/ativo, prefixa [Teste] e não marca o dia", async () => {
  settings.ativo = false; settings.ultimoEnvio = "2026-11-30";
  const r = await runNotifications({ force: true, now: at(8) });
  assert.deepEqual(r.sent, ["ntfy"]); assert.match(ntfyBodies[0].title, /^\[Teste\]/); assert.deepEqual(marked, []);
});
