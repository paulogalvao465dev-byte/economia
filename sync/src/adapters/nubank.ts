import { hashId, parseCsv, parseDate, parseMoney } from "../util.js";
import { parseOfx } from "./ofx.js";
import type { BankAdapter, NormalizedTx } from "../types.js";

export const nubank: BankAdapter = {
  key: "nubank",
  nome: "Nubank",
  parse(content, filename, opts) {
    if (/\.ofx$/i.test(filename) || /<OFX>/i.test(content)) return parseOfx(content, opts.accountType);
    const rows = parseCsv(content);
    const seen = new Map<string, number>();
    const out: NormalizedTx[] = [];
    for (const r of rows) {
      if (r["date"] !== undefined && r["amount"] !== undefined) {
        // Fatura do cartão: date,category,title,amount (positivo = compra, negativo = estorno/pagamento)
        const v = parseMoney(r["amount"]);
        if (/pagamento recebido/i.test(r["title"])) continue; // pagamento da fatura não é gasto
        out.push({
          externalId: hashId([r["date"], r["title"], r["amount"]], seen),
          data: parseDate(r["date"]),
          descricao: r["title"],
          valor: Math.abs(v),
          tipo: v >= 0 ? 1 : 0,
        });
      } else if (r["valor"] !== undefined) {
        // Conta: Data,Valor,Identificador,Descrição (negativo = saída)
        const v = parseMoney(r["valor"]);
        out.push({
          externalId: r["identificador"] || hashId([r["data"], r["descricao"], r["valor"]], seen),
          data: parseDate(r["data"]),
          descricao: r["descricao"],
          valor: Math.abs(v),
          tipo: v < 0 ? 1 : 0,
        });
      }
    }
    return out;
  },
};
