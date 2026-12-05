// Sonda da The Odds API (05/12): mede a cota da chave e o que ela cobre para o nosso futebol, sem imprimir a chave.
// Uso: GitHub Actions → "Sonda de API" → Run workflow. A chave vem do secret ODDS_API_KEY.
// Gasta poucos créditos: /sports e /events não contam; um /events/{id}/odds com 2 mercados num jogo da Premier League.
const K = process.env.ODDS_API_KEY;
if (!K) { console.log('Falta o secret ODDS_API_KEY (Settings → Secrets and variables → Actions).'); process.exit(1); }
const B = 'https://api.the-odds-api.com/v4';
const get = async path => {
  const r = await fetch(B + path + (path.includes('?') ? '&' : '?') + 'apiKey=' + K);
  const cota = { restam: r.headers.get('x-requests-remaining'), usados: r.headers.get('x-requests-used'), ultimo: r.headers.get('x-requests-last') };
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j, cota };
};
const L = (...a) => console.log(...a);
const sp = await get('/sports?all=false');
L(`/sports: ${sp.s} · créditos usados ${sp.cota.usados} · restam ${sp.cota.restam}`);
if (sp.s !== 200) { L('Chave recusada:', JSON.stringify(sp.j)?.slice(0, 200)); process.exit(1); }
const NOSSAS = ['soccer_epl', 'soccer_spain_la_liga', 'soccer_italy_serie_a', 'soccer_germany_bundesliga', 'soccer_france_ligue_one', 'soccer_brazil_campeonato', 'soccer_uefa_champs_league', 'soccer_uefa_europa_league', 'soccer_uefa_europa_conference_league'];
const ativos = new Set(sp.j.map(x => x.key));
L('Nossas ligas na API:', NOSSAS.map(k => `${k.replace('soccer_', '')}${ativos.has(k) ? ' ✓' : ' ✗'}`).join(' · '));
const ev = await get('/sports/soccer_epl/events');
const prox = (ev.j ?? []).filter(e => Date.parse(e.commence_time) > Date.now()).slice(0, 1)[0];
L(`/events EPL: ${ev.s} · ${(ev.j ?? []).length} jogos`);
if (prox) {
  const od = await get(`/sports/soccer_epl/events/${prox.id}/odds?regions=us,eu,uk&markets=player_shots,player_shots_on_target&oddsFormat=decimal`);
  const bks = od.j?.bookmakers ?? [];
  L(`props ${prox.home_team} x ${prox.away_team}: ${od.s} · custo ${od.cota.ultimo} créditos · restam ${od.cota.restam}`);
  for (const b of bks) for (const m of b.markets ?? []) {
    const ex = m.outcomes?.[0];
    L(`   ${b.key} · ${m.key} · ${m.outcomes?.length ?? 0} seleções · ex.: ${ex ? `${ex.description ?? ''} ${ex.name} ${ex.point ?? ''} @${ex.price}` : '-'}`);
  }
  if (!bks.length) L('   nenhuma casa com props de chute neste jogo agora');
}
