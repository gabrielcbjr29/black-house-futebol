#!/usr/bin/env node
// Impedimentos (10/12/2026): o histórico só guardava 6 números por time (sem impedimentos). Este passo reconsulta a
// estatística dos jogos já guardados, do mais novo para o mais antigo, e completa o 7º número. Pouco por execução
// (BACKFILL_MAX, padrão 80) e só com folga na cota diária (BACKFILL_FOLGA, padrão 2500): termina em poucos dias e para sozinho.
import { LEAGUES, HIST_SEASONS } from '../config/leagues.js';
import { client } from './apifootball.js';
import { loadFile, saveFile, teamVec, T } from './history.js';

const MAX = +(process.env.BACKFILL_MAX || 80), FOLGA = +(process.env.BACKFILL_FOLGA || 2500);
const falta = r => [r.h, r.a].some(t => r.t?.[t] && r.t[t].length <= T.off);

async function main() {
  const files = [], todo = [];
  for (const s of HIST_SEASONS) for (const lg of LEAGUES) {
    const f = loadFile(lg, s); files.push([lg, s, f]);
    for (const r of Object.values(f.fixtures)) if (falta(r)) todo.push([r, f]);
  }
  if (!todo.length) { console.log('impedimentos: histórico completo'); return; }
  todo.sort((a, b) => b[0].d.localeCompare(a[0].d));
  const api = client({ max: MAX });
  const sujos = new Set(); let ok = 0;
  for (const [r, f] of todo.slice(0, MAX)) {
    if (api.st.remaining != null && api.st.remaining < FOLGA) { console.log(`parando: cota restante ${api.st.remaining} (folga ${FOLGA})`); break; }
    let st; try { st = await api.fixtureStats(r.id, false); } catch (e) { console.log(`  ${r.id}: ${e.message}`); if (e.quota) break; continue; }
    let mud = 0;
    for (const s of st || []) {
      const id = s.team?.id; if (!id || !r.t?.[id]) continue;
      const v = teamVec(s.statistics); if (v.length > T.off) { r.t[id] = [...r.t[id].slice(0, T.off), v[T.off]]; mud++; }
    }
    // sem estatística na API: marca com -1 para não tentar de novo (o perfil ignora valores negativos)
    if (!mud) for (const id of [r.h, r.a]) if (r.t?.[id] && r.t[id].length <= T.off) r.t[id] = [...r.t[id].slice(0, T.off), -1];
    sujos.add(f); ok++;
  }
  for (const [lg, s, f] of files) if (sujos.has(f)) saveFile(lg, s, f);
  console.log(`impedimentos: ${ok} jogos completados, faltam ${Math.max(0, todo.length - ok)} (pedidos ${api.st.used}, cota restante ${api.st.remaining ?? '?'})`);
}
main().catch(e => { console.error(e.message); process.exit(0); });
