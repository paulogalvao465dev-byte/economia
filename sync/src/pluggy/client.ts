import type { NormalizedTx } from "../types.js";

const base = () => process.env.PLUGGY_BASE_URL ?? "https://api.pluggy.ai";

export interface PluggyAccount { id: string; type: "BANK" | "CREDIT"; name: string; number?: string }
export interface PluggyItemInfo { id: string; status: string; connector: { id: number; name: string }; }
export interface PluggyTx {
  id: string; description: string; amount: number; date: string; type: "CREDIT" | "DEBIT"; category?: string;
  creditCardMetadata?: { installmentNumber?: number; totalInstallments?: number };
}

/** Cliente mínimo da Pluggy (Open Finance). Credenciais ficam só neste serviço (.env). */
export class PluggyClient {
  private apiKey?: string;
  private apiKeyAt = 0;
  constructor(private clientId: string, private clientSecret: string) {}

  private async auth() {
    // A apiKey da Pluggy vale 2h; renovamos a cada 1h50.
    if (this.apiKey && Date.now() - this.apiKeyAt < 110 * 60_000) return this.apiKey;
    const r = await fetch(`${base()}/auth`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId: this.clientId, clientSecret: this.clientSecret }) });
    if (!r.ok) throw new Error(`Pluggy auth ${r.status} — confira PLUGGY_CLIENT_ID/SECRET`);
    this.apiKey = ((await r.json()) as { apiKey: string }).apiKey;
    this.apiKeyAt = Date.now();
    return this.apiKey;
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const r = await fetch(`${base()}${path}`, { method, headers: { "X-API-KEY": await this.auth(), "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error(`Pluggy ${method} ${path} -> ${r.status}`);
    return (await r.json()) as T;
  }

  /** Token de curta duração para o widget Pluggy Connect rodar no navegador (sem expor o secret). */
  connectToken(itemId?: string) {
    return this.call<{ accessToken: string }>("POST", "/connect_token", itemId ? { itemId } : {}).then((r) => r.accessToken);
  }
  item(itemId: string) { return this.call<PluggyItemInfo>("GET", `/items/${itemId}`); }
  deleteItem(itemId: string) { return this.call<unknown>("DELETE", `/items/${itemId}`); }
  accounts(itemId: string) { return this.call<{ results: PluggyAccount[] }>("GET", `/accounts?itemId=${itemId}`).then((r) => r.results); }

  /** GET /v2/transactions (o /transactions antigo responde 410). Paginação por cursor: resposta traz `next`, enviado como `after`. */
  async transactions(accountId: string, from: string): Promise<PluggyTx[]> {
    const out: PluggyTx[] = [];
    let after: string | null = null;
    do {
      const q = new URLSearchParams({ accountId, dateFrom: from });
      if (after) q.set("after", after);
      const r: { results: PluggyTx[]; next: string | null } = await this.call("GET", `/v2/transactions?${q}`);
      out.push(...r.results);
      after = r.next;
    } while (after);
    return out;
  }
}

const PAGAMENTO_FATURA = /pagamento\s+(de\s+|da\s+)?fatura|pagamento recebido|pagto\.?\s+fatura/i;

/**
 * O sentido vem do SINAL do valor (negativo = saiu, positivo = entrou), não do campo `type`:
 * na API real, compras de cartão chegam como type CREDIT com amount negativo.
 * Em cartão, valor positivo com texto de fatura é o pagamento da fatura (não é renda) e é descartado.
 */
export function normalizePluggyTx(t: PluggyTx, accountType: "conta" | "cartao" = "conta"): NormalizedTx | null {
  if (accountType === "cartao" && t.amount > 0 && PAGAMENTO_FATURA.test(t.description)) return null;
  let descricao = t.description;
  const m = t.creditCardMetadata;
  // Garante que o C# detecte parcelamento ("PARC 3/10") mesmo quando a descrição vem limpa.
  if (m?.totalInstallments && m.totalInstallments > 1 && m.installmentNumber && !/\d+\s*\/\s*\d+/.test(descricao))
    descricao = `${descricao} PARC ${m.installmentNumber}/${m.totalInstallments}`;
  return { externalId: t.id, data: t.date.slice(0, 10), descricao, valor: Math.abs(t.amount), tipo: t.amount < 0 ? 1 : 0 };
}
