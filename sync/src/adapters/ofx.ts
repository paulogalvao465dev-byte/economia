import { parseDate, parseMoney } from "../util.js";
import type { NormalizedTx } from "../types.js";

/** Parser OFX (SGML 1.x e XML 2.x) — usado por Itaú e outros bancos. */
export function parseOfx(content: string, accountType: "conta" | "cartao"): NormalizedTx[] {
  const blocks = content.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|$)/gi) ?? [];
  const tag = (b: string, t: string) => b.match(new RegExp(`<${t}>([^<\\r\\n]*)`, "i"))?.[1].trim() ?? "";
  return blocks.map((b) => {
    const amount = parseMoney(tag(b, "TRNAMT"));
    const memo = tag(b, "MEMO") || tag(b, "NAME");
    // Em OFX de cartão alguns bancos invertem o sinal; aqui negativo = saída em ambos os casos.
    void accountType;
    return {
      externalId: tag(b, "FITID"),
      data: parseDate(tag(b, "DTPOSTED")),
      descricao: memo,
      valor: Math.abs(amount),
      tipo: amount < 0 ? 1 : 0,
    } satisfies NormalizedTx;
  });
}
