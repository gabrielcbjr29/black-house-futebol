# Black House Futebol

Props de futebol com modelo próprio, na mesma arquitetura e lógica do Black House da NBA: coleta e modelo no GitHub
Actions, app PWA no GitHub Pages, bot do Telegram e fábrica de estratégias no Supabase (projeto `black-house-futebol`,
separado do da NBA, com segredos próprios).

**Mercados (só MAIS; as casas não abrem o "menos"):**
jogador: chutes, chutes ao gol, chutes no 1º tempo, chutes ao gol no 1º tempo, faltas cometidas, faltas sofridas,
desarmes, defesas do goleiro · time: chutes, chutes ao gol e faltas (do time e total do jogo).

**Ligas (v1):** Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Brasileirão e Champions League; Europa League e Conference League desde 26/11/2026 (fora das estratégias em papel).

**Casas:** qualquer casa, sem uma principal. Cada casa ganha um leitor no navegador (ver `tools/navegador/`); a coleta
usa a melhor odd entre as casas lidas. Sem casa, o app mostra a odd justa da linha de referência do modelo.

## Como funciona

```
API-Football (Pro) ──► GitHub Actions (:20 e :50, 6h–23h50) ──► GitHub Pages (app + JSONs)
                          │ histórico → perfis → modelo → linhas      │ bot.json, strategies.json, results.json
Leitores no navegador ──► Supabase: função linhas ────────────────────┘
                          Supabase: estrategias (papel, alerta, risco, conferência) · telegram-bot · pg_cron
```

| Caminho | Função |
|---|---|
| `config/leagues.js` | Ligas e temporadas (IDs da API-Football) |
| `collector/history.js` | Histórico próprio, jogo a jogo (`data/hist/*.ndjson`), incremental |
| `collector/profiles.js` | Médias da liga, força dos times, taxas por 90 dos jogadores, titularidade, árbitro |
| `collector/model.js` | Modelo do dia: projeção dos times e dos jogadores, nas fases abertura e escalação |
| `public/engine.js` | Matemática do Modelo BH (binomial negativa, P(mais), EV, Nota BH), usada no app e na coleta |
| `collector/lines.js` | Linhas das casas: encaixe de jogo, jogador e time por nome |
| `collector/botdata.js` | Linhas do bot e do app (`bot.json`) |
| `collector/strategies.js` | Uma estratégia por mercado (papel) |
| `collector/raiox.js`, `public/raiox-lib.js` | Raio-X do jogo, tendências L x/y e árbitros completos (`raiox.json`), no estilo do Valuestats com dados próprios |
| `collector/calibrate.js` | Validação walk-forward com o histórico real (`calib.json`) e k calibrado |
| `collector/demo.js` | Dados simulados para testes e demonstração |
| `bot/telegram`, `bot/estrategias`, `bot/linhas` | Funções do Supabase |
| `supabase/schema.sql`, `supabase/cron.sql` | Banco e agendamentos |

## Webhook externo das análises

Todo alerta das estratégias que o bot posta no Telegram (função `telegram-bot`, `alertas()`) também é enviado, em segundo plano, para um webhook seu, uma vez por análise (mesmo indo para vários inscritos). O envio nunca atrasa nem derruba o alerta: roda depois dele, com 10 s de limite por tentativa, a 1ª tentativa e mais 3 com espera de 5, 15 e 30 s; se tudo falhar, só fica no log da função. Cada análise sai uma vez só (o id enviado com sucesso fica guardado na `bot_config` como `whk:<id>` por 45 dias).

**Configurar** (Supabase deste projeto → Edge Functions → Secrets, ou `supabase secrets set BH_WEBHOOK_URL=... BH_WEBHOOK_SECRET=...`):
- `BH_WEBHOOK_URL`: endereço HTTPS do webhook. Vazio = não envia nada e o resto segue normal.
- `BH_WEBHOOK_SECRET`: chave que vai nos cabeçalhos `X-BH-Secret` e `Authorization: Bearer <chave>` (o seu servidor confere qualquer um dos dois).

Sem os secrets, a função procura as mesmas chaves na tabela `bot_config`. Os valores reais nunca entram no repositório (ele é público); no computador, use um `.env` (já no `.gitignore`) a partir do `.env.example`.

**Pedido:** `POST` com `Content-Type: application/json`, `X-BH-Secret: <BH_WEBHOOK_SECRET>` e `Authorization: Bearer <BH_WEBHOOK_SECRET>` (sem segredo cadastrado, o `Authorization` não vai). Corpo de cada análise:

```json
{
  "tipo": "analise",
  "id": "fut-2026-12-15-p123-SOT-0.5-o",
  "gerado_em": "2026-12-15T20:21:07-03:00",
  "esporte": "Futebol",
  "jogo": "Palmeiras x Flamengo",
  "liga": "Brasileirão",
  "inicio_jogo": "2026-12-15T21:30:00-03:00",
  "mercado": "Chutes ao gol",
  "jogador": "Pedro",
  "linha": "Over 0.5",
  "odd_referencia": 1.8,
  "confianca": 72,
  "sequencia": "bateu em 8 dos últimos 10 jogos como titular",
  "estatisticas": "Modelo BH 1,3 · chance 66% · EV +6,1% · L5 4/5 · últimos 10: 1-2-0-1-1-3-1-0-2-1 · ~80 min como titular",
  "texto_telegram": "texto exatamente como saiu no alerta",
  "estrategia": "Top 10 forte"
}
```

- `jogo` = mandante x visitante; `jogador` = null nos mercados de time e de jogo; `confianca` = Nota BH (0–100); `odd_referencia` = a odd do alerta (melhor casa naquele momento); `estrategia` é um campo a mais (qual estratégia deu o alerta).
- **Top do dia** (`"tipo": "top_do_dia"`, id `top-fut-<data>`): uma vez por dia, no envio diário, com `entradas` = os Top 10 Chutes e Top 10 Faltas e desarmes juntos, um por jogador, da maior Nota BH para a menor, no mesmo formato (`texto_telegram` = o bloco daquela entrada na mensagem do Top 10). A mesma linha tem o mesmo `id` no alerta e no top.
- Respostas 2xx = recebido. 5xx, 408, 425, 429, timeout e erro de rede repetem; outros 4xx não repetem.

**Testar:**
- No ar (usa os secrets do Supabase): mande `/webhookteste` (ou `/webhookteste top`) para o bot; só o administrador pode. O bot responde com o HTTP e o número de tentativas.
- No computador: `BH_WEBHOOK_URL=https://... BH_WEBHOOK_SECRET=... node scripts/webhook-teste.mjs` (`--top` para um top do dia, `--mostrar` só imprime o JSON). O id de teste começa com `teste-` e tem `"teste": true`.

Código: `bot/_shared/webhook-core.js` (envio, tentativas, trava de repetição; cópia do mesmo arquivo do repositório da NBA), `bot/_shared/webhook-fut.js` (formato), `bot/_shared/webhook.ts` (config do Supabase); testes em `test/webhook.test.js`.

## Comandos

```
npm test            # roda antes de cada publicação (se falhar, nada é publicado)
npm run historico   # preenche o histórico (precisa de APIFOOTBALL_KEY)
npm run update      # coleta do dia completa
npm run calibrar    # validação do modelo com o histórico
npm run demo        # gera dados simulados em public/data
npm run serve       # app em http://localhost:8080
```

🔞 18+ · Apostas podem causar dependência. Jogue com responsabilidade.
