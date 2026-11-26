import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { normalizePluggyTx } from "../src/pluggy/client.js";

let pluggy: Server, api: Server;
const ingested: any[] = [];
const calls: string[] = [];

const listen = (s: Server) => new Promise<number>((r) => s.listen(0, () => r((s.address() as AddressInfo).port)));
const json = (res: any, body: unknown, code = 200) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
const readBody = (req: any) => new Promise<string>((r) => { let b = ""; req.on("data", (c: string) => (b += c)); req.on("end", () => r(b)); });

before(async () => {
  // Pluggy falso: 1 conta corrente Itaú (com 1 tx) e 1 cartão Nubank (compra parcelada + pagamento de fatura)
  pluggy = createServer(async (req, res) => {
    const url = new URL(req.url!, "http://x");
    calls.push(`${req.method} ${url.pathname}`);
    if (url.pathname === "/auth") { const b = JSON.parse(await readBody(req)); return b.clientId === "id" && b.clientSecret === "secret" ? json(res, { apiKey: "KEY" }) : json(res, {}, 401); }
    if (req.headers["x-api-key"] !== "KEY") return json(res, {}, 403);
    if (url.pathname === "/connect_token") return json(res, { accessToken: "CONNECT-TOKEN" });
    if (url.pathname === "/items/item-itau") return json(res, { id: "item-itau", status: "UPDATED", connector: { id: 1, name: "Itaú" } });
    if (url.pathname === "/accounts" && url.searchParams.get("itemId") === "item-quebrado") return json(res, {}, 500);
    if (url.pathname === "/accounts") return json(res, { results: url.searchParams.get("itemId") === "item-nu"
      ? [{ id: "acc-cc", type: "CREDIT", name: "Cartão" }] : [{ id: "acc-bank", type: "BANK", name: "Conta" }] });
    if (url.pathname === "/transactions") return json(res, { message: "deprecated" }, 410); // como na API real
    if (url.pathname === "/v2/transactions") {
      const acc = url.searchParams.get("accountId"), after = url.searchParams.get("after");
      if (acc === "acc-cc") return after === null
        // formato real: compra de cartão = type CREDIT com amount NEGATIVO; 2 páginas por cursor
        ? json(res, { next: "CUR2", results: [{ id: "t1", description: "AMAZON", amount: -99.9, date: "2026-11-05T00:00:00.000Z", type: "CREDIT", creditCardMetadata: { installmentNumber: 2, totalInstallments: 6 } }] })
        : json(res, { next: null, results: [{ id: "t2", description: "Pagamento da fatura", amount: 500, date: "2026-11-10T00:00:00.000Z", type: "DEBIT" }, { id: "t4", description: "ESTORNO LOJA", amount: 30, date: "2026-11-11T00:00:00.000Z", type: "DEBIT" }] });
      return json(res, { next: null, results: [{ id: "t3", description: "SALARIO", amount: 5000, date: "2026-11-05T00:00:00.000Z", type: "CREDIT" }] });
    }
    json(res, {}, 404);
  });
  api = createServer(async (req, res) => { ingested.push({ key: req.headers["x-api-key"], body: JSON.parse(await readBody(req)) }); json(res, { added: 1, duplicates: 0, accountId: 1 }); });
  process.env.PLUGGY_BASE_URL = `http://localhost:${await listen(pluggy)}`;
  process.env.API_URL = `http://localhost:${await listen(api)}`;
  process.env.INGEST_API_KEY = "k";
  process.env.PLUGGY_CLIENT_ID = "id";
  process.env.PLUGGY_CLIENT_SECRET = "secret";
  process.env.ITEMS_FILE = join(mkdtempSync(join(tmpdir(), "items-")), "items.json");
  delete process.env.PLUGGY_ITEMS;
});
after(() => { pluggy.close(); api.close(); });

test("sentido pelo sinal: compra de cartão (CREDIT, negativo) é saída; pagamento da fatura é descartado", () => {
  const compra = normalizePluggyTx({ id: "c", description: "NETFLIX.COM", amount: -55.9, date: "2026-11-01", type: "CREDIT" }, "cartao");
  assert.deepEqual([compra!.valor, compra!.tipo], [55.9, 1]);
  assert.equal(normalizePluggyTx({ id: "x", description: "Pagamento da fatura", amount: 500, date: "2026-11-10", type: "DEBIT" }, "cartao"), null);
  assert.equal(normalizePluggyTx({ id: "x", description: "Pagamento da fatura", amount: 500, date: "2026-11-10", type: "DEBIT" }, "conta")?.tipo, 0);
});

test("connect token vem da Pluggy autenticada (secret nunca vai ao navegador)", async () => {
  const { pluggyClient } = await import("../src/sync.js");
  assert.equal(await pluggyClient().connectToken(), "CONNECT-TOKEN");
});

test("credenciais erradas dão erro claro", async () => {
  const { PluggyClient } = await import("../src/pluggy/client.js");
  await assert.rejects(new PluggyClient("id", "errado").connectToken(), /auth 401/);
});

test("fluxo completo: salvar item do widget -> sync -> API recebe contas já normalizadas", async () => {
  const { saveItem, listItems, bankKeyFromConnector } = await import("../src/pluggy/items.js");
  const { syncPluggy } = await import("../src/sync.js");
  assert.equal(bankKeyFromConnector("Itaú"), "itau");
  assert.equal(bankKeyFromConnector("Nubank"), "nubank");
  saveItem({ bank: "itau", itemId: "item-itau" });
  saveItem({ bank: "nubank", itemId: "item-nu" });
  assert.equal(listItems().length, 2);

  const report = await syncPluggy(30);
  assert.equal(report.length, 2);
  assert.ok(report.every((r) => !("error" in r)));

  const nu = ingested.find((i) => i.body.bankAdapterKey === "nubank")!;
  assert.equal(nu.key, "k");
  assert.equal(nu.body.accountType, 1); // cartão
  assert.deepEqual(nu.body.items.map((t: any) => [t.descricao, t.tipo]), [["AMAZON PARC 2/6", 1], ["ESTORNO LOJA", 0]]); // 2 páginas; fatura descartada
  const itau = ingested.find((i) => i.body.bankAdapterKey === "itau")!;
  assert.deepEqual(itau.body.items.map((t: any) => [t.valor, t.tipo]), [[5000, 0]]);
});

test("um banco com erro não derruba os outros", async () => {
  const { saveItem } = await import("../src/pluggy/items.js");
  const { syncPluggy } = await import("../src/sync.js");
  saveItem({ bank: "inter", itemId: "item-quebrado" }); // mock devolve 500 em /accounts desse item
  const report = await syncPluggy(30);
  assert.equal(report.length, 3);
  assert.match(String((report.find((r) => r.bank === "inter") as any).error), /500/);
  assert.ok(report.filter((r) => !("error" in r)).length === 2); // os outros dois seguiram
});
