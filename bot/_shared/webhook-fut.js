// Monta o corpo do webhook a partir de uma linha do bot.json (Row) — 15/12, pedido do dono.
// Mesmo formato do bot da NBA (ver README, "Webhook externo das análises").
import { isoBR, linhaTxt } from './webhook-core.js';

export const MERCADO = { SH: 'Chutes', SOT: 'Chutes ao gol', SH1: 'Chutes no 1º tempo', SOT1: 'Chutes ao gol no 1º tempo', FC: 'Faltas cometidas', FS: 'Faltas sofridas',
  TK: 'Desarmes', SV: 'Defesas do goleiro', TSH: 'Chutes do time', TSOT: 'Chutes ao gol do time', TFC: 'Faltas do time', JSH: 'Chutes no jogo', JSOT: 'Chutes ao gol no jogo',
  JFC: 'Faltas no jogo', TYC: 'Cartões do time', JYC: 'Cartões no jogo', TTK: 'Desarmes do time', TCOR: 'Escanteios do time', TOFF: 'Impedimentos do time' };
export const LIGA = { 39: 'Premier League', 140: 'La Liga', 135: 'Serie A', 78: 'Bundesliga', 61: 'Ligue 1', 71: 'Brasileirão', 2: 'Champions League', 3: 'Europa League', 848: 'Conference League' };

const num = x => (Number.isInteger(+x) ? String(+x) : (+x).toFixed(1)).replace('.', ',');
const pctS = x => (x >= 0 ? '+' : '') + (x * 100).toFixed(1).replace('.', ',') + '%';
const vs = r => r.home ? `${r.t} x ${r.o}` : `${r.o} x ${r.t}`;
// a mesma análise (linha do dia) tem o mesmo id no alerta e no top do dia
export const idFut = (date, r) => `fut-${date}-${r.id}-${r.m}-${r.l}-${r.s === 'u' ? 'u' : 'o'}`;

function seqDe(r) {
  if (r.hit?.[1]) return `bateu em ${r.hit[0]} dos últimos ${r.hit[1]} ${r.k === 'p' ? 'jogos como titular' : 'jogos'}`;
  const v = (r.sq ?? []).slice(0, 10).map(Number).filter(Number.isFinite);
  if (!v.length) return null;
  return `bateu em ${v.filter(x => r.s === 'u' ? x < r.l : x > r.l).length} dos últimos ${v.length} jogos`;
}
function statsDe(r, odd) {
  const out = [];
  if (r.pj != null) out.push(`Modelo BH ${num(r.pj)}`);
  if (r.p != null) out.push(`chance ${Math.round(r.p * 100)}%`);
  if (r.e != null) out.push(`EV ${pctS(+r.e)}`);
  if (r.h5?.[1]) out.push(`L5 ${r.h5[0]}/${r.h5[1]}`);
  const v = (r.sq ?? []).slice(0, 10);
  if (v.length) out.push(`últimos ${v.length}: ${v.join('-')}`);
  if (r.k === 'p' && r.ms) out.push(`~${r.ms} min como titular`);
  if (r.st === 'xi') out.push('titular confirmado');
  if (r.cx != null && Math.abs(r.cx - 1) >= .05) out.push(`adversário ${r.cx > 1 ? 'cede' : 'segura'} ${Math.abs(Math.round((r.cx - 1) * 100))}% ${r.cx > 1 ? 'a mais' : 'a menos'}`);
  if (odd && r.b) out.push(`melhor odd ${(+odd).toFixed(2).replace('.', ',')} (${r.b})`);
  return out.join(' · ') || null;
}

// r = linha do bot.json; x = entrada da estratégia (alerta), se houver; texto = exatamente o que saiu no Telegram (ou null)
export function analiseFut({ r, x = null, date, texto = null, estrategia = null, agora = new Date() }) {
  const odd = x ? +(x.open_odd ?? x.odd) : r.d;
  return {
    tipo: 'analise',
    id: idFut(date, r),
    gerado_em: isoBR(agora),
    esporte: 'Futebol',
    jogo: vs(r),
    liga: LIGA[r.lg] ?? null,
    inicio_jogo: r.utc ? isoBR(new Date(r.utc)) : null,
    mercado: MERCADO[r.m] ?? r.m,
    jogador: r.k === 'p' ? r.n : null,
    linha: linhaTxt(r.s, r.l),
    odd_referencia: Number.isFinite(odd) && odd > 1 ? odd : null,
    confianca: r.nt != null ? Math.max(0, Math.min(100, Math.round(+r.nt))) : r.p != null ? Math.round(r.p * 100) : null,
    sequencia: seqDe(r),
    estatisticas: statsDe(r, Number.isFinite(odd) ? odd : null),
    texto_telegram: texto,
    ...(estrategia ? { estrategia } : {}),
  };
}
// top do dia = o que vai no envio diário (Top 10 Chutes e Top 10 Faltas e desarmes), um por jogador, pela Nota BH
export function topFut({ date, linhas, textos = {}, agora = new Date(), max = 20 }) {
  const seen = new Set(), ent = [];
  for (const r of [...(linhas ?? [])].sort((a, b) => (b.nt - a.nt) || ((b.e ?? -1) - (a.e ?? -1)))) {
    if (seen.has(r.id)) continue; seen.add(r.id);
    ent.push(analiseFut({ r, date, texto: textos[idFut(date, r)] ?? null, agora }));
    if (ent.length >= max) break;
  }
  return { tipo: 'top_do_dia', id: `top-fut-${date}`, gerado_em: isoBR(agora), esporte: 'Futebol', data: date, entradas: ent };
}
// análise de exemplo (teste da integração): id sempre novo, marcado como teste
export function exemploFut(agora = new Date()) {
  const r = { id: 'p0', n: 'Jogador Exemplo', t: 'Flamengo', o: 'Palmeiras', home: true, lg: 71, utc: new Date(agora.getTime() + 3 * 36e5).toISOString(), k: 'p',
    m: 'SH', s: 'o', l: 1.5, p: .68, d: 1.72, b: 'Betano', e: .07, pj: 2.4, hit: [8, 10], h5: [4, 5], sq: [3, 2, 1, 4, 2, 2, 0, 3, 2, 2], nt: 74, ms: 85, st: 'xi', cx: 1.08 };
  const a = analiseFut({ r, date: isoBR(agora).slice(0, 10), agora, estrategia: 'Teste',
    texto: '🚨 NOVA ENTRADA · TESTE\nJogador Exemplo (Flamengo) · Flamengo x Palmeiras\n⬆️ Mais de 1,5 chutes · @1,72\n🔞 18+ · Aposte com responsabilidade.' });
  return { ...a, id: `teste-fut-${agora.getTime()}`, teste: true };
}
