import { hashId, parseCsv, parseDate, parseMoney } from "../util.js";
import { parseOfx } from "./ofx.js";
import type { BankAdapter, NormalizedTx } from "../types.js";

export const itau: BankAdapter = {
  key: "itau",
  nome: "Itaú",
  parse(content, filename, opts) {
    if (/\.ofx$/i.test(filename) || /<OFX>/i.test(content)) return parseOfx(content, opts.accountType);
    // CSV (;) com colunas data;lancamento;valor — negativo = saída
    const seen = new Map<string, number>();
    return parseCsv(content)
      .filter((r) => r["data"] && (r["lancamento"] || r["descricao"]) && r["valor"])
      .filter((r) => !/^saldo/i.test(r["lancamento"] ?? ""))
      .map((r): NormalizedTx => {
        const desc = r["lancamento"] || r["descricao"];
        const v = parseMoney(r["valor"]);
        return {
          externalId: hashId([r["data"], desc, r["valor"]], seen),
          data: parseDate(r["data"]),
          descricao: desc,
          valor: Math.abs(v),
          tipo: v < 0 ? 1 : 0,
        };
      });
  },
};
