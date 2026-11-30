# Economia — controle financeiro (Nubank, Itaú e outros)

Angular + API C# (.NET 10) + serviço Node/TypeScript. Veja o plano de arquitetura no histórico do projeto.

| Pasta | Papel |
|---|---|
| `api/` | Domínio e banco (PostgreSQL/EF Core): classificações com rateio, limites, reservas, reembolsos, parcelas, recorrentes, dízimo, projeção |
| `sync/` | Importação: CSV/OFX (Nubank, Itaú, genérico) e Open Finance via Pluggy; envia para a API |
| `web/` | Angular + Chart.js: painel com gráficos, caixa "Classificar", reservas, parcelamentos, projeção, dízimo, configurações |

## Rodar com Docker
```bash
docker compose up --build
```
Web em http://localhost:4200 · API em :5080 · Sync em :5090.

## Rodar em desenvolvimento
```bash
# banco: Postgres local com usuário/senha/db "economia" (ou: docker compose up db)
cd api && dotnet run --project Economia.Api --urls http://localhost:5080   # aplica migrations ao iniciar
cd sync && npm i && npm start
cd web && npm i && npm start
```

## Testes
```bash
cd api && dotnet test
cd sync && npm test
```

## Adicionar um banco
Crie um `BankAdapter` em `sync/src/adapters/` (ou use `genericAdapter` com o mapeamento de colunas) e registre em `adapters/index.ts`.

## Open Finance (Pluggy)
1. Crie uma conta em https://dashboard.pluggy.ai e uma aplicação; copie o Client ID e o Client Secret.
2. `cp sync/.env.example sync/.env` e preencha `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET` (reinicie o sync).
3. No app: **Importar → Conectar banco**. O login do Nubank/Itaú acontece no widget da Pluggy (marque "sandbox" para testar com o banco de testes da Pluggy).
4. A conexão é salva em `sync/data/items.json` e sincroniza todo dia às 6h (`SYNC_CRON`) ou no botão "Sincronizar agora".
Troque `INGEST_API_KEY` (mesma chave na API e no sync).
