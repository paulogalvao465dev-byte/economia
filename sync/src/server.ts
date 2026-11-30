import express from "express";
import cron from "node-cron";
import { getAdapter, listAdapters } from "./adapters/index.js";
import { ingest } from "./api.js";
import { pluggyClient, syncPluggy } from "./sync.js";
import { runNotifications, tick } from "./notify/dispatcher.js";
import { bankKeyFromConnector, listItems, removeItem, saveItem } from "./pluggy/items.js";

const app = express();
// Todas as rotas (exceto /health) exigem a sessão do app: o cookie do navegador é validado na API.
// O app e este serviço são servidos na mesma origem pelo proxy (/sync/...), então não há CORS.
app.use(async (req, res, next) => {
  if (req.path === "/health") { next(); return; }
  try {
    const r = await fetch(`${process.env.API_URL ?? "http://localhost:5080"}/api/auth/me`, { headers: { cookie: req.headers.cookie ?? "" } });
    if (r.ok) { next(); return; }
  } catch { /* API fora do ar: nega por segurança */ }
  res.status(401).json({ error: "Não autenticado." });
});
app.use(express.json({ limit: "1mb" }));
app.use(express.text({ type: (r) => !(r.headers["content-type"] ?? "").includes("json"), limit: "10mb" })); // arquivo enviado como texto puro

app.get("/health", (_, res) => { res.json({ ok: true }); });
app.get("/adapters", (_, res) => { res.json(listAdapters()); });

/** POST /import/:bank?accountType=cartao&accountName=Nubank%20Cartão&filename=fatura.csv  (corpo = conteúdo do arquivo) */
app.post("/import/:bank", async (req, res) => {
  try {
    const bank = req.params.bank;
    const accountType = req.query.accountType === "cartao" ? "cartao" : "conta";
    const filename = String(req.query.filename ?? "arquivo.csv");
    const accountName = String(req.query.accountName ?? `${bank} ${accountType}`);
    const items = getAdapter(bank).parse(String(req.body), filename, { accountType });
    const result = await ingest({ bankAdapterKey: bank, accountExternalId: `${bank}-${accountType}-${accountName}`, accountName, accountType }, items);
    res.json({ parsed: items.length, ...result });
  } catch (e) { res.status(400).json({ error: (e as Error).message }); }
});

app.post("/sync", async (req, res) => {
  try { res.json(await syncPluggy(Number(req.query.days ?? 90))); } catch (e) { res.status(500).json({ error: (e as Error).message }); }
});

/** Botão "Enviar teste" da tela de notificações. */
app.post("/notify/test", async (_, res) => {
  try { res.json(await runNotifications({ force: true })); } catch (e) { res.status(500).json({ error: (e as Error).message }); }
});

// --- Open Finance (Pluggy Connect) ---
app.get("/pluggy/status", (_, res) => {
  res.json({ configured: !!(process.env.PLUGGY_CLIENT_ID && process.env.PLUGGY_CLIENT_SECRET), items: listItems() });
});

/** Token para o widget; com ?itemId= reabre a conexão existente (renovar consentimento). */
app.post("/pluggy/connect-token", async (req, res) => {
  try { res.json({ accessToken: await pluggyClient().connectToken(req.query.itemId ? String(req.query.itemId) : undefined) }); }
  catch (e) { res.status(500).json({ error: (e as Error).message }); }
});

/** Chamado pelo front no onSuccess do widget: valida o item na Pluggy, descobre o banco, salva e já sincroniza. */
app.post("/pluggy/items", async (req, res) => {
  try {
    const itemId = String(req.body?.itemId ?? "");
    if (!itemId) { res.status(400).json({ error: "itemId obrigatório" }); return; }
    const info = await pluggyClient().item(itemId);
    saveItem({ bank: bankKeyFromConnector(info.connector.name), itemId, connector: info.connector.name });
    res.json({ itemId, connector: info.connector.name, status: info.status });
  } catch (e) { res.status(500).json({ error: (e as Error).message }); }
});

app.delete("/pluggy/items/:itemId", async (req, res) => {
  try { await pluggyClient().deleteItem(req.params.itemId).catch(() => {}); removeItem(req.params.itemId); res.sendStatus(204); }
  catch (e) { res.status(500).json({ error: (e as Error).message }); }
});

if (process.env.PLUGGY_CLIENT_ID) {
  cron.schedule(process.env.SYNC_CRON ?? "0 6 * * *", () => syncPluggy().catch((e) => console.error("sync falhou:", e)));
}

cron.schedule("* * * * *", () => { void tick(); }); // notificações: verifica o horário a cada minuto

const port = Number(process.env.PORT ?? 5090);
app.listen(port, () => console.log(`sync em http://localhost:${port}`));
