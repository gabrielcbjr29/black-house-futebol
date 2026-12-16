// Listas do dia para o webhook externo (16/12, pedido do dono). Só listas, uma vez por dia por categoria:
//   fut_sequencias_jogadores (só com odd de casa 1,60+) · fut_sequencias_times (chutes, chutes ao gol, desarmes, faltas)
// Cada entrada no formato de análise, com o máximo de contexto (quem recebe não refaz a análise). Fonte: bot.json.
import { isoBR, linhaTxt, corta, partesDaLista } from './webhook-core.js';

export const MERCADO = { SH: 'Chutes', SOT: 'Chutes ao gol', SH1: 'Chutes no 1º tempo', SOT1: 'Chutes ao gol no 1º tempo', FC: 'Faltas cometidas', FS: 'Faltas sofridas',
  TK: 'Desarmes', SV: 'Defesas do goleiro', TSH: 'Chutes do time', TSOT: 'Chutes ao gol do time', TFC: 'Faltas cometidas do time', JSH: 'Chutes no jogo', JSOT: 'Chutes ao gol no jogo',
  JFC: 'Faltas no jogo', TYC: 'Cartões do time', JYC: 'Cartões no jogo', TTK: 'Desarmes do time', TCOR: 'Escanteios do time', TOFF: 'Impedimentos do time' };
export const LIGA = { 39: 'Premier League', 140: 'La Liga', 135: 'Serie A', 78: 'Bundesliga', 61: 'Ligue 1', 71: 'Brasileirão', 2: 'Champions League', 3: 'Europa League', 848: 'Conference League' };
export const CATEGORIAS_FUT = ['fut_sequencias_jogadores', 'fut_sequencias_times'];
export const MERCADOS_TIME = ['TSH', 'TSOT', 'TTK', 'TFC'];
export const MAX = 10, ODD_MIN = 1.6;

const n1 = x => (Number.isInteger(+x) ? String(+x) : (+x).toFixed(1)).replace('.', ',');
const n2 = x => (+x).toFixed(2).replace('.', ',');
const pc = x => Math.round(x * 100) + '%';
const pctS = x => (x >= 0 ? '+' : '') + Math.round(x * 100) + '%';
const mean = v => v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
const median = v => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const rate = h => h?.[1] ? h[0] / h[1] : 0;
const vs = r => r.home ? `${r.t} x ${r.o}` : `${r.o} x ${r.t}`;
const POSN = { G: 'goleiros', D: 'defensores', M: 'meio-campistas', F: 'atacantes' };
// o que o adversário faz no mercado (para o jogador e para o time)
const ADV = { SH: ['cede', 'chutes'], SOT: ['cede', 'chutes no gol'], FC: ['sofre', 'faltas'], FS: ['comete', 'faltas'], TK: ['sofre', 'desarmes'], SV: ['dá', 'chutes no gol'],
  TSH: ['cede', 'chutes'], TSOT: ['cede', 'chutes no gol'], TFC: ['sofre', 'faltas'], TTK: ['sofre', 'desarmes'] };
const STATUS = { xi: 'titular confirmado na escalação oficial', duvida: 'em dúvida', banco: 'começa no banco' };
const FALTAS = new Set(['FC', 'FS', 'TFC', 'JFC']);

export const idFut = (date, r) => `fut-${date}-${r.id}-${r.m}-${r.l}-${r.s === 'u' ? 'u' : 'o'}`;

export function contextoFut(r, bot) {
  const lado = r.s === 'u' ? 'under' : 'over', ok = v => r.s === 'u' ? v < r.l : v > r.l;
  const v = (r.sq ?? []).map(Number).filter(Number.isFinite), v10 = v.slice(0, 10), v5 = v.slice(0, 5);
  const tit = r.k === 'p' ? ' como titular' : '';
  const seq = [];
  if (r.hit?.[1]) seq.push(`bateu em ${r.hit[0]} dos últimos ${r.hit[1]}${tit}`);
  let seguidos = r.sk ?? 0; if (!seguidos) for (const x of v) { if (!ok(x)) break; seguidos++; }
  if (seguidos >= 3) seq.push(`${lado} em ${seguidos} jogos seguidos`);
  if (r.h5?.[1]) seq.push(`${r.h5[0]}/${r.h5[1]} nos últimos 5`);

  const x = r.ex ?? {}, est = [];
  if (v10.length) est.push(`média ${n1(mean(v10))} e mediana ${n1(median(v10))} nos últimos ${v10.length}${tit} (linha ${n1(r.l)})`);
  if (v5.length) est.push(`últimos 5: ${v5.join('-')} (média ${n1(mean(v5))})`);
  if (v10.length) est.push(`últimos 10: ${v10.join('-')}`);
  if (r.k === 'p') {
    const t = [];
    if (x.sa != null && (x.ns ?? 0) >= 2) t.push(`${n1(x.sa)} por jogo como titular (${x.ns} jogos)`);
    if (x.p90 != null) t.push(`${n1(x.p90)} por 90 min`);
    if (t.length) est.push(`temporada: ${t.join(', ')}`);
    if (x.hm != null && x.aw != null && (x.nh ?? 0) >= 2 && (x.na ?? 0) >= 2) est.push(`em casa ${n1(x.hm)} (${x.nh} j) e fora ${n1(x.aw)} (${x.na} j); hoje ${r.home ? 'em casa' : 'fora'}`);
    if (r.ms) est.push(`minutos: ~${r.ms} por jogo quando titular`);
  } else {
    if (x.sa != null) est.push(`${r.t}: ${n1(x.sa)} por jogo nos últimos 10; hoje ${r.home ? 'em casa' : 'fora'}`);
  }
  const a = ADV[r.m];
  if (a && x.oa != null) est.push(`adversário ${r.o} ${a[0]} ${n1(x.oa)} ${a[1]} por jogo (últimos 10)${r.k === 'p' && x.op != null && Math.abs(x.op - 1) >= .06 && POSN[r.pos] ? `; contra ${POSN[r.pos]}: ${pctS(x.op - 1)} que o normal` : ''}`);
  else est.push(`adversário ${r.o}`);
  if (r.cx != null && Math.abs(r.cx - 1) >= .05) est.push(`contexto do jogo ${r.cx > 1 ? 'a favor' : 'contra'} (${pctS(r.cx - 1)} no mercado)`);
  const T = bot?.mdl?.t?.[String(r.g)], R = T?.ref ? bot?.refs?.[T.ref] : null;
  if (FALTAS.has(r.m) && T?.ref) est.push(`árbitro ${T.ref}${R ? `: ${n1(R.fpg)} faltas por jogo (liga ${n1(R.lfpg)}), ${n1(R.cpg)} cartões` : ''}`);
  if (r.pj != null) est.push(`projeção do Modelo BH ${n1(r.pj)}`);
  if (r.p != null) est.push(`chance do modelo ${pc(r.p)}`);
  if (r.e != null) est.push(`EV ${pctS(r.e)}`);
  if (r.d) est.push(`odd ${n2(r.d)}${r.b ? ` (${r.b})` : ''}${r.of?.length > 1 ? `; outras casas: ${r.of.slice(1).map(([h, o]) => `${h} ${n2(o)}`).join(', ')}` : ''}`);
  else est.push(`sem odd de casa (odd justa ${n2(1 / r.p)})`);

  const st = [];
  if (r.k === 'p') st.push(`${r.n}: ${r.st === 'provavel' ? `provável titular (${pc(r.ps ?? 0)})` : STATUS[r.st] ?? 'escalação ainda não saiu'}`);
  const inj = (bot?.inj ?? []).filter(i => i.g === r.g || i.g == null);
  const de = (t, out) => inj.filter(i => i.t === t && i.n !== r.n && ((i.st ?? 'out') === 'out') === out).map(i => i.n);
  for (const t of [r.t, r.o]) {
    const f = de(t, true), d = de(t, false);
    if (f.length) st.push(`${t} sem ${f.slice(0, 5).join(', ')}`);
    if (d.length) st.push(`em dúvida no ${t}: ${d.slice(0, 4).join(', ')}`);
  }
  // resumo (≤ 250 caracteres): os números que justificam a entrada, do mais importante para o menos
  const rs = [];
  if (v10.length) rs.push(`Média ${n1(mean(v10))} / mediana ${n1(median(v10))}`);
  if (r.hit?.[1]) rs.push(`últ.10: ${r.hit[0]}/${r.hit[1]}`);
  if (r.k === 'p' && x.hm != null && x.aw != null && (x.nh ?? 0) >= 2 && (x.na ?? 0) >= 2) rs.push(`casa ${n1(x.hm)} / fora ${n1(x.aw)} (hoje ${r.home ? 'casa' : 'fora'})`);
  else if (r.k === 't') rs.push(`hoje ${r.home ? 'em casa' : 'fora'}`);
  if (r.k === 'p' && r.ms) rs.push(`${r.ms} min`);
  if (a && x.oa != null) rs.push(`${r.o} ${a[0]} ${n1(x.oa)}`);
  if (FALTAS.has(r.m) && R) rs.push(`árbitro ${n1(R.fpg)} faltas/jogo`);
  if (r.pj != null) rs.push(`proj. ${n1(r.pj)}`);
  if (r.p != null) rs.push(`chance ${pc(r.p)}`);
  if (r.e != null) rs.push(`EV ${pctS(r.e)}`);
  if (r.k === 'p' && x.sa != null && (x.ns ?? 0) >= 2) rs.push(`temp. ${n1(x.sa)}/jogo`);
  let resumo = '';
  for (const y of rs) { const t = resumo ? `${resumo} · ${y}` : y; if (t.length > 250) break; resumo = t; }
  return { sequencia: corta(seq.join(' · ') || null, 160), estatisticas: est.join(' · '), status: corta(st.length ? st.join(' · ') : 'sem desfalques ou dúvidas conhecidos', 160), resumo };
}

// entrada enxuta (16/12): os números detalhados viram o texto "resumo"
function entrada(r, bot, date) {
  const c = contextoFut(r, bot);
  return { id: idFut(date, r), jogo: vs(r), time: r.t, adversario: r.o, inicio_jogo: r.utc ? isoBR(new Date(r.utc)) : null,
    mercado: MERCADO[r.m] ?? r.m, jogador: r.k === 'p' ? r.n : null, linha: linhaTxt(r.s, r.l), odd_referencia: r.d ? +r.d : null,
    casa_odd: r.d ? (r.b ?? null) : null, confianca: r.nt != null ? Math.max(0, Math.min(100, Math.round(+r.nt))) : null,
    sequencia: c.sequencia, status: c.status, resumo: c.resumo };
}
const ordem = (a, b) => rate(b.hit) - rate(a.hit) || b.hit[1] - a.hit[1] || rate(b.h5) - rate(a.h5) || (b.sk ?? 0) - (a.sk ?? 0) || (b.nt ?? 0) - (a.nt ?? 0);
const unicos = (xs, key, n) => { const s = new Set(), o = []; for (const x of xs) { const k = key(x); if (s.has(k)) continue; s.add(k); o.push(x); if (o.length >= n) break; } return o; };
export const inicioDe = entradas => Math.min(...entradas.map(e => e.inicio_jogo).filter(Boolean).map(Date.parse));

export function listasFut({ bot, now = Date.now(), max = MAX, oddMin = ODD_MIN }) {
  const date = bot?.date, aberto = r => Date.parse(r.utc) > now && r.hit?.[1] >= 7 && rate(r.hit) >= .7;
  const J = unicos((bot?.rows ?? []).filter(r => r.k === 'p' && !r.xp && aberto(r) && +r.d >= oddMin - 1e-9 && r.st !== 'banco').sort(ordem), r => r.id, max);
  const T = unicos([...(bot?.rows ?? []), ...(bot?.rowsU ?? [])].filter(r => r.k === 't' && MERCADOS_TIME.includes(r.m) && aberto(r)).sort(ordem), r => `${r.id}|${r.m}|${r.s}`, max);
  return { fut_sequencias_jogadores: J.map(r => entrada(r, bot, date)), fut_sequencias_times: T.map(r => entrada(r, bot, date)) };
}
// as partes de uma lista (cada POST: até 3 entradas, abaixo de 3 KB)
export function partesFut({ categoria, date, entradas, atualizacao = false, agora = new Date(), listaId = null, extra = {} }) {
  const id = listaId ?? `top-${categoria}-${date}${atualizacao ? '-v2' : ''}`;
  return partesDaLista({ listaId: id, entradas, porParte: 3,
    cabecalho: { tipo: 'top_do_dia', categoria, gerado_em: isoBR(agora), esporte: 'Futebol', data: date, atualizacao, ...extra } });
}
// exemplos (/webhookteste sequencias): dados fictícios no mesmo formato, um corpo por categoria
export function exemplosFut(agora = new Date()) {
  const date = isoBR(agora).slice(0, 10), utc = new Date(agora.getTime() + 4 * 36e5).toISOString();
  const base = { home: true, g: 1, lg: 71, utc, t: 'Flamengo', o: 'Palmeiras' };
  const bot = { date, mdl: { t: { 1: { ref: 'Árbitro Exemplo' } } }, refs: { 'Árbitro Exemplo': { fpg: 27.1, lfpg: 24.3, cpg: 5.2 } }, inj: [{ g: 1, n: 'Desfalque Exemplo', t: 'Palmeiras', st: 'out' }],
    rows: [{ ...base, id: 'p1', n: 'Jogador Exemplo', k: 'p', pos: 'F', st: 'xi', ms: 85, m: 'SH', s: 'o', l: 1.5, p: .68, d: 1.72, b: 'Betano', e: .07, pj: 2.4, hit: [8, 10], h5: [4, 5], sk: 4,
      sq: [3, 2, 4, 2, 2, 0, 3, 2, 2, 1], nt: 74, cx: 1.08, ex: { sa: 2.3, ns: 14, p90: 2.5, hm: 2.6, nh: 7, aw: 2, na: 7, oa: 13.1, op: 1.1 } },
    { ...base, id: 't127-1', n: 'Flamengo', k: 't', m: 'TFC', s: 'o', l: 11.5, p: .66, d: null, b: null, e: null, pj: 12.9, hit: [8, 10], h5: [5, 5], sk: 5,
      sq: [14, 13, 12, 15, 13, 9, 12, 14, 10, 13], nt: 70, ex: { sa: 12.5, oa: 12.8 } }] };
  // 4 jogadores e 4 linhas de time (2 partes em cada lista)
  const [p1, t1] = bot.rows;
  bot.rows.push(...[2, 3, 4].map(i => ({ ...p1, id: 'p' + i, n: `Jogador Exemplo ${i}`, hit: [11 - i, 10], nt: 74 - i })),
    { ...t1, id: 't127-2', m: 'TSH', l: 12.5, hit: [7, 10] }, { ...t1, id: 't127-3', m: 'TSOT', l: 4.5, hit: [9, 10] }, { ...t1, id: 't127-4', m: 'TTK', l: 15.5, hit: [7, 10] });
  const L = listasFut({ bot, now: agora.getTime() });
  return CATEGORIAS_FUT.map(c => ({ categoria: c, partes: partesFut({ categoria: c, date, entradas: L[c], agora, listaId: `teste-${c}-${agora.getTime()}`, extra: { teste: true } }) }));
}
