#!/usr/bin/env node
// Última etapa da coleta: linhas das casas + modelo → bot.json e strategies.json.
// Também roda sozinho (node collector/bot.js) para refazer a lista com fotos novas das casas sem gastar a API-Football.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fetchHouses, mergeLines } from './lines.js';
import { buildBotData } from './botdata.js';
import { pickStrategies } from './strategies.js';
import { logPrices } from './precos.js';

const OUT = new URL('../public/data/', import.meta.url);
export async function finishBot(slate, { out = OUT, amanha = false } = {}) {
  let houses = [], lines = new Map(), miss = [];
  try {
    houses = await fetchHouses();
    ({ lines, miss } = mergeLines(houses, slate));
    console.log(`casas: ${houses.map(h => `${h.house} (${h.payload.lines.length})`).join(', ') || 'nenhuma foto recente'} · ${lines.size} linhas encaixadas · ${miss.length} sem par`);
  } catch (e) { console.log('casas: falhou (' + e.message + ')'); }
  const bot = buildBotData(slate, lines, { houses: houses.map(h => ({ house: h.house, at: h.taken_at, n: h.payload.lines.length })) });
  if (amanha) bot.amanha = true;
  bot.miss = miss.slice(0, 50).map(m => ({ house: m.house, why: m.why, x: m.x }));
  const { hunt, ...rest } = bot;
  writeFileSync(new URL('bot.json', out), JSON.stringify(rest));
  writeFileSync(new URL('hunt.json', out), JSON.stringify(hunt));
  try { const n = logPrices(bot, new URL('../data/precos/', import.meta.url)); if (n) console.log(`preços: ${n} leituras novas`); } catch (e) { console.log('preços: ' + e.message); }
  if (amanha) { console.log(`amanhã · bot.json: ${bot.rows.length} linhas (${bot.rows.filter(r => r.d).length} com odd de casa)`); return { bot }; }
  const st = pickStrategies(bot);
  writeFileSync(new URL('strategies.json', OUT), JSON.stringify(st));
  console.log(`bot.json: ${bot.rows.length} linhas (${bot.rows.filter(r => r.d).length} com odd de casa) · estratégias: ${st.picks.length} entradas`);
  return { bot, st };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const slate = JSON.parse(readFileSync(new URL('slate.json', OUT), 'utf8'));
  const A = new URL('amanha/', OUT), sa = existsSync(new URL('slate.json', A)) ? JSON.parse(readFileSync(new URL('slate.json', A), 'utf8')) : null;
  finishBot(slate).then(() => sa && sa.date > slate.date ? finishBot(sa, { out: A, amanha: true }) : null).catch(e => { console.error(e); process.exit(1); });
}
