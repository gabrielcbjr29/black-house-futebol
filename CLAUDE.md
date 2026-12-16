# CLAUDE.md · Black House Futebol

Contexto para o Claude Code continuar este projeto. **Responda sempre em português (Brasil).** O dono é tipster;
fuso America/Sao_Paulo (o "dia" do projeto segue Brasília).

## O que é
Props de futebol com modelo próprio (Modelo BH), copiando a arquitetura do Black House da NBA (fábrica de estratégias).
- Jogador: chutes, chutes ao gol, chutes 1º tempo, no gol 1º tempo, faltas cometidas, faltas sofridas, desarmes, defesas.
- Time e jogo: chutes, chutes ao gol, faltas (MAIS; MENOS só com linha de casa, em `rowsU`).
- Ligas: PL, La Liga, Serie A, Bundesliga, Ligue 1, Brasileirão, Champions, Europa League e Conference League (`config/leagues.js`).
  As três copas (`cup: true`, `CUP_IDS`) não definem a liga do time nem o ranking de defesa. As estratégias em papel só
  usam as 7 ligas originais (`STRAT_LEAGUES`); Europa e Conference entram no app, bot e Raio-X, e nas estratégias só com versão nova.
- Aba Times por mercado (10/12/2026, pedido do dono): `/times` no bot é um menu (finalizações TSH, chutes ao gol TSOT, desarmes TTK, impedimentos TOFF, faltas TFC, cartões TYC, escanteios TCOR). Desarmes = soma dos jogadores; escanteios e impedimentos da estatística do time (`extraProfiles`/`extraMu` em `collector/profiles.js`; walk-forward 60 dias contra a média da liga: desarmes +6,1%, escanteios +2,7% de log loss). Impedimentos: o histórico guarda o 7º número desde 10/12 e `collector/backfill-off.js` (passo do pipeline) reconsulta os jogos antigos, 80 por execução e só com 2.500 de folga na cota; cada liga entra com 30 jogos com o dado. TTK/TCOR/TOFF são informação (`xp`): fora das listas gerais e das estratégias.
- Fábrica de estratégias: papel → ROI/CLV → stake. Só sai do papel com 50+ entradas, ROI+ e CLV+; revisão com 150–200.
- Valuestats (valuestats.com) é a **referência de funcionalidades** do usuário. Os termos dele proíbem copiar e
  redistribuir o conteúdo e o robots.txt bloqueia /api/, então **não raspe nem use dados do Valuestats**: as ideias
  dele foram refeitas com o nosso histórico (Raio-X, tendências L x/y, árbitros completos).

## Arquitetura
```
API-Football Pro ─► GitHub Actions (relogio.yml dispara atualizar.yml às :20 e :50, 24h)
   testes → histórico (data/hist/*.ndjson) → calibração → build (slate, bot, hunt, raiox, strategies, results) → commit → cards + PDF → Pages
Tarefa agendada "Black House Futebol · Linhas da 99play" (navegador do app Claude no PC do usuário, de hora em hora aos :05, 8h–23h) e
leitores Tampermonkey (99play, farra) ─► função linhas (Supabase)
Supabase mccxlgtiulpknubdiyrz: telegram-bot · estrategias · linhas · pg_cron (supabase/cron.sql)
```
| Caminho | Papel |
|---|---|
| `collector/history.js` | histórico próprio; layout das linhas `P` (jogador) e `T` (time) |
| `collector/profiles.js` | médias da liga, times, jogadores (hx, ss, sq), árbitro (`refKey`), defesa por posição |
| `collector/model.js` | modelo do dia (abertura e escalação) |
| `public/engine.js` | matemática (binomial negativa, P(mais), EV, Nota BH), compartilhada app/coleta |
| `collector/lines.js` | encaixe das linhas das casas (nome do jogador estrito; testes em `test/lines.test.js`) |
| `collector/botdata.js` | `bot.json` / `hunt.json` |
| `collector/strategies.js` | estratégias m-*/t-*/j-*, top10-forte, oport-forte, tendencia |
| `collector/raiox.js` + `public/raiox-lib.js` | Raio-X do jogo, tendências L x/y (time, jogo, jogador), árbitros → `raiox.json` |
| `public/` | PWA (app.js, hunter.js, raiox.js, avatar.js, sw.js — **suba a versão do cache ao mudar o shell**) |
| `bot/telegram/index.ts` | bot (Deno) |
| `bot/estrategias/index.ts` | registro, alerta, monitor de risco, conferência |
| `bot/linhas/index.ts` | recebe as fotos dos leitores |
| `tools/navegador/` | leitores das casas (placeholder `__LINHAS_TOKEN__`, nunca o token real) |
| `tools/c99-reader-futebol.js` | o mesmo leitor da 99play em formato de tarefa agendada (javascript_tool na aba da 99play); o token é lido da `bot_config` na hora |
| `public/planilha.js` | aba Planilha do app: placar + todas as entradas (papel e Top 10), quebras por estratégia, mercado, faixa de EV e de odd, gabarito, CSV; lê `estrategias?planilha=1` (sem dados de usuário) |
| `scripts/cards.mjs`, `scripts/pdf.mjs` | imagens e PDF do dia (Playwright) |

## Regras (não negociáveis)
- **Segredos:** nada de chave, token ou senha no repositório (é público). Ficam nos secrets do GitHub e na tabela
  privada `bot_config`. Não reimprima segredos em respostas.
- **Casas:** os sites das casas só são lidos no navegador do usuário (leitores). Nada de proxy, servidor fingindo ser
  navegador ou cabeçalhos falsos; não contornar bloqueios de sites.
- **Conteúdo:** sem fotos de pessoas reais (avatar = camisa do clube); todo conteúdo com 🔞 18+ e aviso de jogo
  responsável. Não estimar odd para alerta (sem odd de casa, só "odd justa" informativa).
- **Estratégias:** não mude a regra de uma estratégia que já tem histórico; crie uma versão nova.
- **Etapas:** implemente por etapas e mostre o resultado de cada uma.
- **Testes:** `npm test` precisa passar antes de qualquer push (o CI roda os testes e não publica se falhar).
- **Banco:** migrações no Supabase só com aprovação do usuário naquele momento. Se uma der timeout, não repita na mesma hora.
- **Regulatório:** a MP 1.394/2026 (vigente desde 25/09/2026) proíbe oferta de aposta de quota fixa a quem está no
  Brasil e a publicidade. As casas usadas operam contra isso e a distribuição pelo bot pode contar como publicidade.
  Já foi avisado (não somos advogados); o bot está fechado (`ALLOWED_CHATS`, primeiro ID = admin; /liberar, /bloquear, /acessos).

## Deploy das funções do Supabase
As funções são carregadores de uma linha que importam o código do repositório fixado por commit:
```ts
// Carregador: o código fica no repositório público, fixado pelo commit (publicar = commit, push e trocar o hash aqui).
import 'https://raw.githubusercontent.com/gabrielcbjr29/black-house-futebol/<HASH>/bot/telegram/index.ts';
```
Publicar: commit → push → deploy do carregador com o hash novo (`verify_jwt: false`). A função `linhas` é publicada
com o código inteiro (inline). Ao mudar a lista de comandos do bot: chamar `<url>/telegram-bot?setup=<WEBHOOK_SECRET>`.
A máquina de desenvolvimento pode não alcançar supabase.co/github.io; teste pelo pg_net ou pelo pipeline.

## Comandos úteis
- `npm test` · `npm run demo` (dados simulados em public/data) · `npm run serve` (app em localhost:8080)
- `node collector/build.js` precisa de `APIFOOTBALL_KEY` (só no CI); `node collector/bot.js` refaz bot.json sem gastar a API
- Checar o bot localmente: `deno check bot/telegram/index.ts`

## Calibração v2 (desde 19/11/2026)
`collector/calibrate.js` mede o modelo cru em walk-forward e escolhe, por mercado (jogador, time e jogo), a combinação de menor
log loss nos últimos 60 dias fora da amostra: {cru, fator global, fator por liga (encolhido para o global)} × {k atual, k sugerido}
× {sem curva, curva Platt}. Nunca fica pior que o cru. Sai em `public/data/calib.json` (v:2); `applyCalib` liga `cf`, `cfl`, `pl`.
O bot.json leva `cal` (k e curva por mercado): o bot, o monitor de risco (estrategias) e o site aplicam a mesma curva.
As regras das estratégias não mudaram; mudou só o modelo (as entradas a partir de 19/11 usam a chance calibrada).

## Regras do método (19/11/2026)
- **Exposição por jogo:** no máximo 2 alertas por jogo no dia (`bot_config` `ALERT_POR_JOGO`), ficam os de maior EV. O papel continua
  gravando todas as entradas, então nenhuma estratégia mudou de regra; a planilha mostra o resultado por "1 / 2 / 3+ no mesmo jogo".
- **Stake:** estratégia graduada (50+ entradas decididas, ROI > 0, CLV médio > 0) recebe no alerta stake de ¼ de Kelly, de 0,5u a 2u
  (1u = 1% da banca). As outras seguem 1u no papel. Com o CLV ainda zerado (sem leitura de fechamento), nenhuma gradua por enquanto.
- **Registro de preços:** `collector/precos.js` grava em `data/precos/<dia>.json` a primeira e a última leitura de cada linha com
  odd de casa (chance do modelo, odd, casa, hora). Serve para medir o peso da chance implícita da casa (mistura modelo × mercado,
  ponto de partida 70/30) quando houver amostra; ainda não entra na chance.

## Amanhã (desde 28/11/2026)
A coleta também monta o dia seguinte em `public/data/amanha/` (slate, bot, hunt, raiox): modelo de abertura (sem escalação),
linhas que as casas já abriram (os leitores leem as próximas 48 h) e Raio-X. Fica fora das estratégias, dos alertas e da planilha.
Site: botão Hoje | Amanhã (`?dia=amanha`). Bot: `/amanha` liga o modo amanhã no chat (bot_config `DIA_<chat>`), `/hojemodo` volta;
todos os comandos de lista passam a ler `amanha/bot.json`. Custa 2 pedidos a mais da API-Football por coleta.

## Under e cartões (05/12/2026)
- Bot: `/under` (botão ⬇️ Under) lista o MENOS de time e jogo (chutes, no gol, faltas, cartões), uma linha por time/jogo e mercado
  (a de melhor EV); `/under valor` = só EV 3%+.
- Cartões **em teste** (TYC time, JYC jogo; `xp: 1` nas linhas, `MARKETS.*.xp`): amarelos = soma dos amarelos dos jogadores.
  Modelo = faltas previstas × cartões por falta da liga × fator do time × fator do árbitro (`cardProfiles`, KC/KR 40). Walk-forward
  de 3.323 jogos: +1,4% (time) e +1,5% (jogo) de log loss contra a média da liga; sem as faltas não ganhava. Ficam fora das listas
  gerais e de todas as estratégias com histórico; só `/cartoes`, `/under` e as estratégias de teste `x-tyc`/`x-jyc` (`alert: 'nunca'`:
  papel sem alerta e sem stake). Leitores: 99play 139 (jogo) / 140-141 (time), Finta "Bookings". Resultado em results.json (índice 4).

## Webhook externo (15/12/2026; desde 16/12 só listas e em partes, pedidos do dono)
POST HTTPS para `BH_WEBHOOK_URL` com `X-BH-Secret` e `Authorization: Bearer` = `BH_WEBHOOK_SECRET` (hoje na `bot_config`; secrets da função passam
na frente; URL vazia = nada). O alerta por análise NÃO vai mais. `webhookListas()` no `telegram-bot` (a cada `?record`, em segundo plano, a partir de
`WHK_FUT_HORA` = 8:30, aceita "8:30" ou "9") manda `tipo: top_do_dia` com `categoria` `fut_sequencias_jogadores` (até 10, odd de casa 1,60+, 7+/10 como titular, sem banco e
sem `xp`) e `fut_sequencias_times` (até 10, TSH/TSOT/TTK/TFC, mais e menos, 7+/10). **Partes** (o destino cortava corpo grande): até 3 entradas por
POST, < 3 KB (`partesDaLista`), com `lista_id`, `parte`, `total_partes` e `id` = `lista_id-pN` (trava por parte), em ordem com 2 s entre elas; parte
que falha vai para o log e as outras seguem. Entrada enxuta: id, jogo, time, adversario, inicio_jogo, mercado, jogador, linha, odd_referencia,
casa_odd, confianca, sequencia, status e `resumo` (≤ 250 caracteres). Uma vez por dia por categoria; reenvio único com `atualizacao: true` se 1/3 ou
uma das 3 primeiras sair antes de 15 min do 1º jogo (`whk:snap:<lista_id>`). `bot/_shared/webhook-core.js` é cópia do repositório da NBA (mude lá e
copie), `webhook-fut.js`, `webhook.ts`; teste `/webhookteste [sequencias]` (só o administrador) e `scripts/webhook-teste.mjs`. Nas coletas de 13 e
14/12 conferidas, nenhuma linha de jogador tinha odd de casa no bot.json: sem odd, a lista de jogadores sai vazia e não é enviada.

## Pendências conhecidas
- 99play: desde 28/11 lida pelo leitor 99play do projeto da NBA (Tampermonkey `leitor99.user.js` 1.4, no Chrome do usuário, de 30 em 30 min),
  que manda para `linhas` com o token da NBA (conferido em `c99-ingest/leitor99.user.js`, sem guardar o token aqui). A tarefa agendada
  (navegador do app Claude) fica de reserva. farra.bet: só pelo Tampermonkey, ainda não instalado. finta.win: lida pelo `finta.user.js` 1.2 do projeto da NBA (envio pelo GM_xmlhttpRequest: o CSP da Finta bloqueia fetch para fora) (JSON público da página, no navegador do usuário, de 30 em 30 min;
  6 ligas + copas da UEFA; jogador só MAIS, inclusive desarmes).
- EV: sem teto (decisão do usuário em 18/11); só mínimo. O aviso "muito acima do mercado" (EV > 15%) é informativo.
- Escanteios, cartões e gols aparecem só como informação (Raio-X); modelo e estratégias continuam nos mercados de sempre.
- Doc de estado no projeto do claude.ai: `claude/black-house-futebol-estado.md`.
