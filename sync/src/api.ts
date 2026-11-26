import type { NormalizedTx } from "./types.js";

export interface IngestTarget {
  bankAdapterKey: string;
  accountExternalId: string;
  accountName: string;
  accountType: "conta" | "cartao";
}

// Lidos a cada chamada (e não no import) para permitir configurar/testar via process.env.
export async function ingest(target: IngestTarget, items: NormalizedTx[]) {
  const res = await fetch(`${process.env.API_URL ?? "http://localhost:5080"}/api/ingest/transactions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": process.env.INGEST_API_KEY ?? "troque-esta-chave" },
    body: JSON.stringify({
      bankAdapterKey: target.bankAdapterKey,
      accountExternalId: target.accountExternalId,
      accountName: target.accountName,
      accountType: target.accountType === "cartao" ? 1 : 0, // AccountType enum do C#
      items,
    }),
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return (await res.json()) as { added: number; duplicates: number; accountId: number };
}
