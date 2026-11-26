import { hashId, parseCsv, parseDate, parseMoney } from "../util.js";
import { parseOfx } from "./ofx.js";
import type { BankAdapter, NormalizedTx } from "../types.js";

export interface ColumnMap { data: string; descricao: string; valor: string; }

/** Adapter para qualquer outro banco: OFX direto, ou CSV com mapeamento de colunas. */
export function genericAdapter(key: string, nome: string, map: ColumnMap, invertSign = false): BankAdapter {
  return {
    key, nome,
    parse(content, filename, opts) {
      if (/\.ofx$/i.test(filename) || /<OFX>/i.test(content)) return parseOfx(content, opts.accountType);
      const seen = new Map<string, number>();
      return parseCsv(content).filter((r) => r[map.data] && r[map.valor]).map((r): NormalizedTx => {
        let v = parseMoney(r[map.valor]);
        if (invertSign) v = -v;
        return { externalId: hashId([r[map.data], r[map.descricao], r[map.valor]], seen),
          data: parseDate(r[map.data]), descricao: r[map.descricao], valor: Math.abs(v), tipo: v < 0 ? 1 : 0 };
      });
    },
  };
}

export const generic: BankAdapter = genericAdapter("generic", "Genérico", { data: "data", descricao: "descricao", valor: "valor" });
