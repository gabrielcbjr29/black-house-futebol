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

O webhook recebe **só as listas do dia** (desde 16/12; o alerta por análise não vai mais). O Telegram não muda. O `record` do bot (pg_cron de 30 em 30 min) monta as listas a partir das **9h de Brasília** (`bot_config.WHK_FUT_HORA`) e manda **uma vez por dia por categoria**. Se até 15 min antes do 1º jogo da lista 1/3 ou mais das entradas saírem (escalação, lesão, linha que sumiu) ou sair uma das 3 primeiras, reenvia **uma vez** com `"atualizacao": true`. Tudo em segundo plano, com 10 s por tentativa, a 1ª e mais 3 com espera de 5, 15 e 30 s; falha só vai para o log. Cada lista sai uma vez só (`whk:<id>` e a foto do que foi enviado em `whk:snap:<id>`, na `bot_config`, por 45 dias). Lista vazia não é enviada.

**Configurar:** `BH_WEBHOOK_URL` (HTTPS; vazio = nada é enviado) e `BH_WEBHOOK_SECRET`, como secrets da função no Supabase ou, sem eles, na tabela `bot_config` (é onde estão hoje). Os valores reais nunca entram no repositório.

**Pedido:** `POST` com `Content-Type: application/json`, `X-BH-Secret: <BH_WEBHOOK_SECRET>` e `Authorization: Bearer <BH_WEBHOOK_SECRET>`.

**Categorias (até 15 entradas cada, da melhor para a pior: acerto nos últimos 10, depois últimos 5, sequência seguida e Nota BH):**
- `fut_sequencias_jogadores`: jogador com odd de casa 1,60+ e 7+ de 10 como titular acima da linha (7+ jogos), sem quem começa no banco e sem os mercados em teste; um por jogador.
- `fut_sequencias_times`: time em chutes, chutes ao gol, desarmes e faltas cometidas (`TSH`, `TSOT`, `TTK`, `TFC`; mais e menos), 7+ de 10; o mercado vem em cada entrada; `odd_referencia` null quando nenhuma casa abriu a linha.

```json
{
  "tipo": "top_do_dia", "categoria": "fut_sequencias_jogadores", "id": "top-fut_sequencias_jogadores-2026-12-16",
  "gerado_em": "2026-12-16T09:05:00-03:00", "esporte": "Futebol", "data": "2026-12-16", "atualizacao": false, "total": 15,
  "entradas": [{
    "id": "fut-2026-12-16-p1-SH-1.5-o", "esporte": "Futebol", "jogo": "Flamengo x Palmeiras", "liga": "Brasileirão",
    "inicio_jogo": "2026-12-16T21:30:00-03:00", "mercado": "Chutes", "jogador": "Pedro", "time": "Flamengo", "adversario": "Palmeiras",
    "linha": "Over 1.5", "odd_referencia": 1.72, "casa_odd": "Betano", "confianca": 74,
    "sequencia": "bateu em 8 dos últimos 10 como titular · over em 4 jogos seguidos · 4/5 nos últimos 5",
    "estatisticas": "média 2,1 e mediana 2 nos últimos 10 como titular (linha 1,5) · últimos 5 · últimos 10 · temporada por jogo e por 90 · em casa/fora · minutos · adversário Palmeiras cede 13,1 chutes por jogo (últimos 10) · árbitro (faltas) · Modelo BH · chance · EV · odd e outras casas",
    "status": "Pedro: titular confirmado na escalação oficial · Palmeiras sem Fulano"
  }]
}
```

- `jogo` = mandante x visitante; `confianca` = Nota BH (0–100); `status` = escalação do jogador e desfalques/dúvidas dos dois times. Campos a mais: `time`, `adversario`, `casa_odd`.
- Respostas 2xx = recebido. 5xx, 408, 425, 429, timeout e erro de rede repetem; outros 4xx não repetem.

**Testar:** `/webhookteste` (uma lista de exemplo) ou `/webhookteste sequencias` (um exemplo de cada categoria) no bot, só o administrador; ou `BH_WEBHOOK_URL=... BH_WEBHOOK_SECRET=... node scripts/webhook-teste.mjs [--sequencias] [--mostrar]`. Os exemplos usam dados fictícios, id `teste-…` e `"teste": true`.

Código: `bot/_shared/webhook-core.js` (cópia do repositório da NBA), `bot/_shared/webhook-fut.js` (listas e formato), `bot/_shared/webhook.ts`; `webhookListas()` no `telegram-bot`; testes em `test/webhook.test.js`.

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
