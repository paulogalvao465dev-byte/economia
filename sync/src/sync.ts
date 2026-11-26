import { ingest } from "./api.js";
import { PluggyClient } from "./pluggy/client.js";
import { normalizePluggyTx } from "./pluggy/client.js";
import { listItems } from "./pluggy/items.js";
import type { NormalizedTx } from "./types.js";

export function pluggyClient(): PluggyClient {
  const { PLUGGY_CLIENT_ID: id, PLUGGY_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) throw new Error("Pluggy não configurado: defina PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET em sync/.env.");
  return new PluggyClient(id, secret);
}

export async function syncPluggy(daysBack = 90) {
  const client = pluggyClient();
  const items = listItems();
  if (items.length === 0) throw new Error("Nenhum banco conectado. Use “Conectar banco” na tela Importar.");
  const from = new Date(Date.now() - daysBack * 86_400_000).toISOString().slice(0, 10);
  const report: Record<string, unknown>[] = [];

  for (const { bank, itemId } of items) {
    try {
      for (const acc of await client.accounts(itemId)) {
        const tipo = acc.type === "CREDIT" ? "cartao" : "conta";
        const txs = (await client.transactions(acc.id, from))
          .map((t) => normalizePluggyTx(t, tipo)).filter((t): t is NormalizedTx => t !== null);
        const r = await ingest({ bankAdapterKey: bank, accountExternalId: acc.id, accountName: `${bank} ${acc.name}`, accountType: tipo }, txs);
        report.push({ bank, account: acc.name, tipo, ...r });
      }
    } catch (e) {
      // Um banco com problema (ex.: consentimento expirado) não impede os demais.
      report.push({ bank, itemId, error: (e as Error).message });
    }
  }
  return report;
}
