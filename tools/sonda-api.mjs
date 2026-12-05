// Sonda de uma chave de API de dados (05/12): descobre de qual serviço ela é e se entrega chute a chute com minuto e jogador
// (para a sequência de chutes no 1º tempo). Só imprime códigos de status e contagens, NUNCA a chave.
// Uso (GitHub Actions, workflow "Sonda de API"): a chave vem do secret SONDA_KEY.
const K = process.env.SONDA_KEY;
if (!K) { console.log('Falta o secret SONDA_KEY.'); process.exit(1); }
const get = async (url, headers) => {
  try { const r = await fetch(url, { headers }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t }; }
  catch (e) { return { s: 0, err: e.message }; }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = [];
// 1) API-Football (api-sports)
const af = await get('https://v3.football.api-sports.io/status', { 'x-apisports-key': K });
const afOk = af.s === 200 && af.j?.response && !Array.isArray(af.j.response);
out.push(`API-Football: ${af.s} ${afOk ? '→ chave VÁLIDA (plano ' + (af.j.response.subscription?.plan ?? '?') + ')' : '→ não'}`);
// 2) Sportradar (trial e produção; soccer e soccer-extended)
let sr = null;
for (const pkg of ['soccer', 'soccer-extended']) for (const lvl of ['trial', 'production']) {
  const r = await get(`https://api.sportradar.com/${pkg}/${lvl}/v4/en/competitions.json`, { 'x-api-key': K, accept: 'application/json' });
  out.push(`Sportradar ${pkg}/${lvl}: ${r.s}${r.s === 200 ? ' → chave VÁLIDA (' + (r.j?.competitions?.length ?? 0) + ' competições)' : ''}`);
  if (r.s === 200 && !sr) sr = { pkg, lvl };
  await sleep(1200); // trial: 1 pedido por segundo
}
// 3) the-odds-api (chaves de 32 hex também)
const oa = await get(`https://api.the-odds-api.com/v4/sports?apiKey=${K}`, {});
out.push(`The Odds API: ${oa.s}${oa.s === 200 ? ' → chave VÁLIDA' : ''}`);
// 4) Se for Sportradar: um jogo recente da Premier League e do Brasileirão, contando chutes com jogador e minuto no 1º tempo
if (sr) {
  const base = `https://api.sportradar.com/${sr.pkg}/${sr.lvl}/v4/en`, H = { 'x-api-key': K, accept: 'application/json' };
  for (const [nome, comp] of [['Premier League', 'sr:competition:17'], ['Brasileirão', 'sr:competition:325']]) {
    await sleep(1200);
    const ss = await get(`${base}/competitions/${comp}/seasons.json`, H);
    const season = ss.j?.seasons?.at(-1)?.id; if (!season) { out.push(`${nome}: sem temporada (${ss.s})`); continue; }
    await sleep(1200);
    const sm = await get(`${base}/seasons/${season}/summaries.json`, H);
    const fim = (sm.j?.summaries ?? []).filter(x => x.sport_event_status?.status === 'closed').at(-1);
    if (!fim) { out.push(`${nome}: nenhum jogo encerrado (${sm.s})`); continue; }
    await sleep(1200);
    const tl = await get(`${base}/sport_events/${fim.sport_event.id}/timeline.json`, H);
    const ev = tl.j?.timeline ?? [];
    const shots = ev.filter(e => /^shot_(on_target|off_target|saved)$/.test(e.type));
    const comJog = shots.filter(e => (e.players ?? []).length || e.player);
    const pt1 = comJog.filter(e => (e.period ?? (e.match_time <= 45 ? 1 : 2)) === 1 || e.match_time <= 45);
    const comps = fim.sport_event.competitors?.map(c => c.name).join(' x ');
    out.push(`${nome} · ${comps}: timeline ${tl.s} · ${ev.length} eventos · ${shots.length} chutes · ${comJog.length} com jogador · ${pt1.length} no 1º tempo`);
    const ex = comJog[0]; if (ex) out.push(`   exemplo: ${ex.type} min ${ex.match_time} · ${(ex.players?.[0]?.name ?? ex.player?.name ?? '?')}`);
    // estatística de jogador por tempo? (algumas contas trazem periods nos statistics)
    await sleep(1200);
    const su = await get(`${base}/sport_events/${fim.sport_event.id}/summary.json`, H);
    const p = su.j?.statistics?.totals?.competitors?.[0]?.players?.[0];
    out.push(`   summary ${su.s} · estatísticas do jogador: ${p ? Object.keys(p.statistics ?? {}).slice(0, 12).join(', ') : 'não veio'}`);
  }
}
console.log(out.join('\n'));
