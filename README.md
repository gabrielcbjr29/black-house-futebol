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

O webhook recebe **só as listas do dia** (desde 16/12). O Telegram não muda. O `record` do bot (pg_cron de 30 em 30 min) monta as listas a partir das **8h30 de Brasília** (`bot_config.WHK_FUT_HORA`, aceita "8:30" ou "9") e manda **uma vez por dia por categoria**. Se até 15 min antes do 1º jogo da lista 1/3 ou mais das entradas saírem (escalação, lesão, linha que sumiu) ou sair uma das 3 primeiras, reenvia **uma vez** com `"atualizacao": true`. Lista vazia não é enviada.

**Em partes** (desde 16/12, o destino cortava corpo grande): **até 3 entradas por POST**, cada um **abaixo de 3 KB** (se passar, divide mais e, em último caso, encurta os textos), em ordem, com **2 s entre uma e outra**; parte que falha depois das tentativas vai para o log e as outras seguem. Cada parte tem a trava contra repetição própria (`whk:<id da parte>` na `bot_config`, 45 dias); 10 s por tentativa, a 1ª e mais 3 com espera de 5, 15 e 30 s.

**Configurar:** `BH_WEBHOOK_URL` (HTTPS; vazio = nada é enviado) e `BH_WEBHOOK_SECRET`, como secrets da função no Supabase ou, sem eles, na tabela `bot_config` (é onde estão hoje).

**Pedido:** `POST` com `Content-Type: application/json`, `X-BH-Secret: <BH_WEBHOOK_SECRET>` e `Authorization: Bearer <BH_WEBHOOK_SECRET>`.

**Categorias (até 10 entradas cada, da melhor para a pior: acerto nos últimos 10, depois últimos 5, sequência seguida e Nota BH):**
- `fut_sequencias_jogadores`: jogador com odd de casa 1,60+ e 7+ de 10 como titular acima da linha, sem quem começa no banco e sem os mercados em teste; um por jogador.
- `fut_sequencias_times`: time em chutes, chutes ao gol, desarmes e faltas cometidas (mais e menos), 7+ de 10; o mercado vem em cada entrada; `odd_referencia` null quando nenhuma casa abriu a linha.

```json
{
  "tipo": "top_do_dia", "categoria": "fut_sequencias_times", "gerado_em": "2026-12-16T09:05:00-03:00", "esporte": "Futebol", "data": "2026-12-16",
  "atualizacao": false,
  "id": "top-fut_sequencias_times-2026-12-16-p1", "lista_id": "top-fut_sequencias_times-2026-12-16", "parte": 1, "total_partes": 4, "total": 10,
  "entradas": [{
    "id": "fut-2026-12-16-t127-1-TFC-11.5-o", "jogo": "Flamengo x Palmeiras", "time": "Flamengo", "adversario": "Palmeiras",
    "inicio_jogo": "2026-12-16T21:30:00-03:00", "mercado": "Faltas cometidas do time", "jogador": null, "linha": "Over 11.5",
    "odd_referencia": null, "casa_odd": null, "confianca": 70,
    "sequencia": "bateu em 8 dos últimos 10 · over em 5 jogos seguidos · 5/5 nos últimos 5",
    "status": "Palmeiras sem Fulano",
    "resumo": "Média 12,5 / mediana 13 · últ.10: 8/10 · hoje em casa · Palmeiras sofre 12,8 · árbitro 27,1 faltas/jogo · proj. 12,9 · chance 66%"
  }]
}
```

- Cada entrada: `id`, `jogo` (mandante x visitante), `time`, `adversario`, `inicio_jogo`, `mercado`, `jogador` (null em mercado de time), `linha`, `odd_referencia`, `casa_odd`, `confianca` (Nota BH 0–100), `sequencia`, `status` (escalação e desfalques) e `resumo` (até 250 caracteres: média/mediana, últimos 10, casa/fora, minutos, o que o adversário cede, árbitro nas faltas, projeção, chance, EV, temporada).
- Para remontar a lista: junte as partes com o mesmo `lista_id`, em ordem de `parte`, até `total_partes`.
- Respostas 2xx = recebido. 5xx, 408, 425, 429, timeout e erro de rede repetem; outros 4xx não repetem.

**Testar:** `/webhookteste` (uma lista de exemplo, em partes) ou `/webhookteste sequencias` (um exemplo de cada categoria) no bot, só o administrador; ou `BH_WEBHOOK_URL=... BH_WEBHOOK_SECRET=... node scripts/webhook-teste.mjs [--sequencias] [--mostrar]`. Os exemplos usam dados fictícios, `lista_id` `teste-…` e `"teste": true`.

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
