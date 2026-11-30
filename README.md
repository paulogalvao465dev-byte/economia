# Economia — controle financeiro (Nubank, Itaú e outros)

Angular + API C# (.NET 10) + serviço Node/TypeScript. Veja o plano de arquitetura no histórico do projeto.

| Pasta | Papel |
|---|---|
| `api/` | Domínio e banco (PostgreSQL/EF Core): classificações com rateio, limites, reservas, reembolsos, parcelas, recorrentes, dízimo, projeção |
| `sync/` | Importação: CSV/OFX (Nubank, Itaú, genérico) e Open Finance via Pluggy; envia para a API |
| `web/` | Angular + Chart.js: painel com gráficos, caixa "Classificar", reservas, parcelamentos, projeção, dízimo, configurações |

## Usar pelo celular (app instalado + biometria + notificação)
O app roda no seu PC/Raspberry e o celular acessa por HTTPS privado usando o **Tailscale** (grátis, sem abrir portas no roteador).

1. Instale o Tailscale no PC (servidor) e no Android; entre na mesma conta. No painel do Tailscale ative **MagicDNS** e **HTTPS Certificates**.
2. No PC, copie `.env.example` para `.env` e preencha (`openssl rand -hex 32` gera os segredos):
   `INGEST_API_KEY`, `DB_PASSWORD`, `AUTH_SETUP_CODE`, e o endereço: `APP_HOST=meu-pc.tail1234.ts.net` e `APP_ORIGIN=https://meu-pc.tail1234.ts.net`
   (o endereço aparece em `tailscale status`). Para passkeys o `APP_HOST` precisa ser exatamente o domínio usado no celular.
3. Suba o app e publique no Tailscale:
```bash
docker compose up -d --build
tailscale serve --bg 4200
```
4. No Chrome do Android abra `https://meu-pc.tail1234.ts.net`, crie sua conta com o `AUTH_SETUP_CODE` e toque em **⋮ → Instalar app**.
5. No app: **Conta → Ativar biometria neste aparelho** (próximas vezes entra só com digital/rosto) e **Notificações → Ativar notificações neste aparelho**.

O PC precisa estar ligado na hora do aviso; se estava desligado, o resumo sai assim que ele voltar (uma vez por dia).
Nada é exposto à internet: só os aparelhos da sua conta Tailscale alcançam o app.

## Rodar em desenvolvimento
```bash
# banco: Postgres local com usuário/senha/db "economia" (ou: docker compose up db)
cd api && Auth__SetupCode=meu-codigo dotnet run --project Economia.Api --urls http://localhost:5080   # aplica migrations ao iniciar
cd sync && npm i && npm start
cd web && npm i && npm start    # proxy /api -> :5080 e /sync -> :5090 (proxy.conf.json)
```
O código de instalação (primeira conta) é o `Auth__SetupCode`; se não definir, aparece no log da API.
Em desenvolvimento o service worker/push fica desligado (só funciona no build de produção).

## Segurança
- Tudo exige login (cookie `HttpOnly`, `SameSite=Strict`); só a criação da primeira conta e o login são públicos, com limite de 8 tentativas/min por IP.
- Senha com PBKDF2-SHA256 (600 mil iterações). Passkeys (WebAuthn) exigem verificação do usuário (biometria/PIN).
- API e sync só conversam entre si com `INGEST_API_KEY`; as portas internas não são publicadas, só o nginx (em 127.0.0.1).
- Limitação conhecida: sair de um aparelho não derruba as sessões dos outros, e trocar a senha também não. Para encerrar todas as sessões, apague o volume `apikeys`.
- Troque o Client Secret da Pluggy se ele já foi exposto.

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
