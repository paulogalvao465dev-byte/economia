import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface PluggyItem { bank: string; itemId: string; connector?: string; createdAt: string; }

const file = () => process.env.ITEMS_FILE ?? "data/items.json";

/** Conexões Open Finance (um item por banco). Fonte: arquivo gravado pelo widget + env PLUGGY_ITEMS (legado). */
export function listItems(): PluggyItem[] {
  let stored: PluggyItem[] = [];
  try { stored = JSON.parse(readFileSync(file(), "utf8")); } catch { /* sem arquivo ainda */ }
  const fromEnv = (process.env.PLUGGY_ITEMS ?? "").split(",").map((s) => s.trim()).filter(Boolean).map((e) => {
    const [bank, itemId] = e.split(":").map((x) => x.trim());
    return { bank, itemId, createdAt: "env" } satisfies PluggyItem;
  });
  const seen = new Set(stored.map((i) => i.itemId));
  return [...stored, ...fromEnv.filter((i) => !seen.has(i.itemId))];
}

export function saveItem(item: Omit<PluggyItem, "createdAt">) {
  const items = listItems().filter((i) => i.createdAt !== "env" && i.itemId !== item.itemId);
  items.push({ ...item, createdAt: new Date().toISOString() });
  mkdirSync(dirname(file()), { recursive: true });
  writeFileSync(file(), JSON.stringify(items, null, 2));
}

export function removeItem(itemId: string) {
  const items = listItems().filter((i) => i.createdAt !== "env" && i.itemId !== itemId);
  mkdirSync(dirname(file()), { recursive: true });
  writeFileSync(file(), JSON.stringify(items, null, 2));
}

/** Mapeia o conector Pluggy (nome) para a chave do adapter do app. */
export function bankKeyFromConnector(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("nubank") || n === "nu") return "nubank";
  if (n.includes("ita")) return "itau";
  return n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "generic";
}
