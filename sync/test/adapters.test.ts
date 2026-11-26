import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getAdapter } from "../src/adapters/index.js";
import { genericAdapter } from "../src/adapters/generic.js";
import { normalizePluggyTx } from "../src/pluggy/client.js";
import { parseMoney } from "../src/util.js";

const fx = (n: string) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), "utf8");

test("parseMoney entende formato BR e US", () => {
  assert.equal(parseMoney("1.234,56"), 1234.56);
  assert.equal(parseMoney("-23,90"), -23.9);
  assert.equal(parseMoney("450.00"), 450);
  assert.equal(parseMoney("R$ 12,00"), 12);
});

test("nubank cartão: compras são saída, estorno entrada, pagamento da fatura ignorado", () => {
  const tx = getAdapter("nubank").parse(fx("nubank-cartao.csv"), "fatura.csv", { accountType: "cartao" });
  assert.equal(tx.length, 5);
  assert.equal(tx[0].tipo, 1);
  assert.equal(tx.at(-1)!.tipo, 0);
  assert.ok(!tx.some((t) => /pagamento/i.test(t.descricao)));
});

test("nubank: mesma compra repetida no mesmo dia recebe ids distintos", () => {
  const csv = "date,category,title,amount\n2026-11-06,x,Netflix,55.90\n2026-11-06,x,Netflix,55.90\n";
  const tx = getAdapter("nubank").parse(csv, "f.csv", { accountType: "cartao" });
  assert.notEqual(tx[0].externalId, tx[1].externalId);
});

test("ids são estáveis entre importações (idempotência)", () => {
  const a = getAdapter("nubank").parse(fx("nubank-cartao.csv"), "f.csv", { accountType: "cartao" });
  const b = getAdapter("nubank").parse(fx("nubank-cartao.csv"), "f.csv", { accountType: "cartao" });
  assert.deepEqual(a.map((t) => t.externalId), b.map((t) => t.externalId));
});

test("itaú OFX: sinal, FITID e data", () => {
  const tx = getAdapter("itau").parse(fx("itau.ofx"), "extrato.ofx", { accountType: "conta" });
  assert.deepEqual(tx.map((t) => [t.externalId, t.data, t.valor, t.tipo]),
    [["202611030001", "2026-11-03", 123.45, 1], ["202611050002", "2026-11-05", 5000, 0]]);
});

test("itaú CSV: ignora saldo anterior e separa repetidas", () => {
  const tx = getAdapter("itau").parse(fx("itau.csv"), "extrato.csv", { accountType: "conta" });
  assert.equal(tx.length, 3);
  assert.notEqual(tx[0].externalId, tx[1].externalId);
  assert.equal(tx[2].tipo, 0);
});

test("banco novo via adapter genérico com mapeamento de colunas", () => {
  const inter = genericAdapter("inter", "Inter", { data: "data lancamento", descricao: "historico", valor: "valor" });
  const tx = inter.parse("Data Lançamento;Histórico;Valor\n01/11/2026;Compra;-10,00\n", "x.csv", { accountType: "conta" });
  assert.deepEqual([tx[0].data, tx[0].valor, tx[0].tipo], ["2026-11-01", 10, 1]);
});

test("pluggy: adiciona PARC n/t quando a descrição vem limpa", () => {
  const t = normalizePluggyTx({ id: "1", description: "AMAZON", amount: -99.9, date: "2026-11-05T00:00:00Z", type: "CREDIT",
    creditCardMetadata: { installmentNumber: 2, totalInstallments: 6 } });
  assert.equal(t!.descricao, "AMAZON PARC 2/6");
  assert.equal(t!.tipo, 1);
});
