import { test } from "node:test";
import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import * as webpush from "web-push";
import { ngswPayload, pushChannel } from "../src/notify/channels.js";
import type { Ctx } from "../src/notify/types.js";

const b64u = (b: Buffer) => b.toString("base64url");
function fakeDevice() { // o que o navegador do celular entrega na assinatura
  const ecdh = createECDH("prime256v1"); ecdh.generateKeys();
  return { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(randomBytes(16)) };
}
const vapid = webpush.generateVAPIDKeys();
const mkCtx = (n: number): Ctx => ({
  settings: { pushAtivo: true } as any,
  digest: { titulo: "Economia — resumo de hoje", linhas: ["x"], vazio: false, texto: "📥 3 lançamentos" },
  push: { publica: vapid.publicKey, privada: vapid.privateKey, assinaturas: Array.from({ length: n }, (_, i) => ({ id: i + 1, endpoint: `https://push.example/${i + 1}`, ...fakeDevice() })) },
});

test("payload no formato do service worker do Angular, abrindo a tela de classificar", () => {
  const n = JSON.parse(ngswPayload("T", "B")).notification;
  assert.equal(n.title, "T"); assert.equal(n.body, "B");
  assert.equal(n.data.onActionClick.default.operation, "navigateLastFocusedOrOpen");
  assert.equal(n.data.onActionClick.default.url, "/classificar");
});

test("chaves VAPID da API e assinatura no formato do navegador geram uma requisição Web Push criptografada válida", async () => {
  const c = mkCtx(1); const sub = c.push!.assinaturas[0];
  const d = webpush.generateRequestDetails({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, ngswPayload("T", "B"),
    { vapidDetails: { subject: "mailto:a@b.c", publicKey: vapid.publicKey, privateKey: vapid.privateKey }, TTL: 60 });
  assert.equal(d.method, "POST");
  assert.match(String(d.headers["Authorization"]), /^vapid t=.+, k=.+/);
  assert.equal(d.headers["Content-Encoding"], "aes128gcm");
  assert.ok((d.body as Buffer).length > 0 && !(d.body as Buffer).toString("utf8").includes("lançamentos")); // corpo cifrado
});

test("entrega a todos os aparelhos e remove os que o serviço de push disse que expiraram (410)", async () => {
  const sent: string[] = [], removed: number[] = [];
  const ch = pushChannel({
    sender: async (sub) => { if (sub.endpoint.endsWith("/2")) throw Object.assign(new Error("gone"), { statusCode: 410 }); sent.push(sub.endpoint); },
    removeSub: async (id) => { removed.push(id); },
  });
  await ch.send(mkCtx(3));
  assert.deepEqual(sent, ["https://push.example/1", "https://push.example/3"]); assert.deepEqual(removed, [2]);
});

test("falha só se NENHUM aparelho recebeu por erro não-expiração", async () => {
  const ch = pushChannel({ sender: async () => { throw Object.assign(new Error("boom"), { statusCode: 500 }); } });
  await assert.rejects(ch.send(mkCtx(2)), /Web Push: 500/);
});

test("canal só ativa com push ligado e ao menos um aparelho inscrito", () => {
  const ch = pushChannel();
  assert.equal(ch.enabled(mkCtx(1)), true);
  assert.equal(ch.enabled(mkCtx(0)), false);
  assert.equal(ch.enabled({ ...mkCtx(1), settings: { pushAtivo: false } as any }), false);
});
