export type Kind = 0 | 1; // 0 = Entrada, 1 = Saida (espelha TransactionKind do C#)

export interface NormalizedTx {
  externalId: string;
  data: string; // yyyy-MM-dd
  descricao: string;
  valor: number; // sempre positivo
  tipo: Kind;
}

export interface ParseOptions {
  /** Cartão: valores positivos no CSV são compras (saída). Conta: sinal do valor define o sentido. */
  accountType: "conta" | "cartao";
}

/** Para suportar outro banco: implemente esta interface e registre em adapters/index.ts. */
export interface BankAdapter {
  key: string;
  nome: string;
  parse(content: string, filename: string, opts: ParseOptions): NormalizedTx[];
}
