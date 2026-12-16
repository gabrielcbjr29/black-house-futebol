// Webhook externo das análises (15/12)
import test from 'node:test';
import assert from 'node:assert/strict';
import { postWebhook, cabecalhos, criarEnvio, isoBR, htmlParaTexto, seqTxt, linhaTxt, WH } from '../bot/_shared/webhook-core.js';
import { listasFut, exemplosFut, CATEGORIAS_FUT } from '../bot/_shared/webhook-fut.js';
import { mudouMuito, enviarLista } from '../bot/_shared/webhook-core.js';

const resp = status => ({ ok: status >= 200 && status < 300, status, text: async () => '' });
const semEspera = () => { const w = []; return { w, sleep: async ms => { w.push(ms); } }; };
const CAMPOS = ['id', 'gerado_em', 'esporte', 'jogo', 'liga', 'inicio_jogo', 'mercado', 'jogador', 'linha', 'odd_referencia', 'confianca', 'sequencia', 'estatisticas', 'texto_telegram'];

test('isoBR: hora de Brasília com o fuso', () => {
  assert.equal(isoBR(new Date('2026-12-15T23:21:07Z')), '2026-12-15T20:21:07-03:00');
  assert.equal(isoBR('lixo'), null);
});
test('textos: linha, sequência e HTML', () => {
  assert.equal(linhaTxt('o', 24.5), 'Over 24.5');
  assert.equal(linhaTxt('u', 2.5), 'Under 2.5');
  assert.equal(seqTxt([30, 20, 25, 26], 24.5, 'o'), 'bateu em 3 dos últimos 4 jogos');
  assert.equal(seqTxt([1, 3, 2], 2.5, 'u'), 'bateu em 2 dos últimos 3 jogos');
  assert.equal(htmlParaTexto('<b>Mais</b> de 24,5 &amp; <i>@1,87</i>'), 'Mais de 24,5 & @1,87');
});

test('postWebhook: cabeçalhos, corpo e sucesso na 1ª', async () => {
  let req; const { sleep, w } = semEspera();
  const r = await postWebhook({ url: 'https://x.test/h', secret: 's3', body: { id: 'a' }, sleep, fetchFn: async (u, init) => { req = { u, init }; return resp(200); } });
  assert.deepEqual([r.ok, r.tentativas], [true, 1]);
  assert.equal(req.init.method, 'POST');
  assert.equal(req.init.headers['Content-Type'], 'application/json');
  assert.equal(req.init.headers['X-BH-Secret'], 's3');
  assert.equal(req.init.headers.Authorization, 'Bearer s3');
  assert.deepEqual(JSON.parse(req.init.body), { id: 'a' });
  assert.deepEqual(w, []);
});
test('cabecalhos: sem segredo não manda Authorization', () => {
  assert.deepEqual(cabecalhos(''), { 'Content-Type': 'application/json', 'X-BH-Secret': '' });
  assert.equal(cabecalhos(' abc ').Authorization, 'Bearer abc');
});
test('postWebhook: 5xx e erro de rede repetem com 5, 15 e 30 s', async () => {
  const { sleep, w } = semEspera(); let n = 0;
  const r = await postWebhook({ url: 'https://x.test', body: {}, sleep, fetchFn: async () => { n++; if (n === 1) throw new Error('rede'); return resp(n < 4 ? 503 : 200); } });
  assert.deepEqual([r.ok, r.tentativas, n], [true, 4, 4]);
  assert.deepEqual(w, WH.waits);
});
test('postWebhook: desiste depois de todas as tentativas; 4xx não repete', async () => {
  const a = semEspera();
  const r = await postWebhook({ url: 'https://x.test', body: {}, sleep: a.sleep, fetchFn: async () => resp(500) });
  assert.deepEqual([r.ok, r.tentativas, r.erro], [false, 4, 'HTTP 500']);
  const b = semEspera();
  const r2 = await postWebhook({ url: 'https://x.test', body: {}, sleep: b.sleep, fetchFn: async () => resp(401) });
  assert.deepEqual([r2.ok, r2.tentativas, b.w.length], [false, 1, 0]);
});
test('postWebhook: timeout corta a tentativa', async () => {
  const { sleep } = semEspera();
  const r = await postWebhook({ url: 'https://x.test', body: {}, sleep, timeoutMs: 20, waits: [], fetchFn: (u, init) => new Promise((_, no) => init.signal.addEventListener('abort', () => no(new Error('abort')))) });
  assert.equal(r.ok, false); assert.match(r.erro, /timeout/);
});

function loja() {
  const m = new Map();
  return { m, claim: async id => { if (m.has(id)) return false; m.set(id, 'env'); return true; }, done: async id => { m.set(id, 'ok'); }, release: async id => { m.delete(id); } };
}
const quieto = { error: () => {} };
test('criarEnvio: sem URL não envia nada', async () => {
  let chamou = false;
  const E = criarEnvio({ config: async () => ({ url: '' }), fetchFn: async () => { chamou = true; return resp(200); }, log: quieto });
  assert.equal((await E.enviar({ id: 'a' })).pulado, 'sem BH_WEBHOOK_URL');
  assert.equal(chamou, false);
});
test('criarEnvio: só https', async () => {
  const E = criarEnvio({ config: async () => ({ url: 'http://x.test' }), fetchFn: async () => resp(200), log: quieto });
  assert.equal((await E.enviar({ id: 'a' })).ok, false);
});
test('criarEnvio: não duplica o que já foi enviado; falha libera para tentar de novo', async () => {
  const L = loja(); let n = 0, falha = true;
  const E = criarEnvio({ config: async () => ({ url: 'https://x.test', secret: 's' }), store: L, sleep: async () => {}, log: quieto, fetchFn: async () => { n++; return resp(falha ? 500 : 200); } });
  assert.equal((await E.enviar({ id: 'a' })).ok, false);
  assert.equal(L.m.has('a'), false);
  falha = false;
  assert.equal((await E.enviar({ id: 'a' })).ok, true);
  assert.equal(L.m.get('a'), 'ok');
  const antes = n;
  assert.equal((await E.enviar({ id: 'a' })).pulado, 'já enviado');
  assert.equal(n, antes);
});
test('criarEnvio.fundo: devolve na hora, entrega ao waitUntil e nunca lança', async () => {
  let segurou = null;
  const E = criarEnvio({ config: async () => { throw new Error('banco fora'); }, waitUntil: p => { segurou = p; }, log: quieto });
  const p = E.fundo({ id: 'a' });
  assert.ok(segurou instanceof Promise);
  assert.equal((await p).ok, false);
});


const CAMPOS_LISTA = ['id', 'esporte', 'jogo', 'liga', 'inicio_jogo', 'mercado', 'jogador', 'linha', 'odd_referencia', 'confianca', 'sequencia', 'estatisticas', 'status'];
test('exemplosFut: um corpo por categoria, no formato de lista', () => {
  const ex = exemplosFut(new Date('2026-12-16T12:00:00Z'));
  assert.deepEqual(ex.map(b => b.categoria), CATEGORIAS_FUT);
  for (const b of ex) {
    assert.equal(b.tipo, 'top_do_dia'); assert.equal(b.teste, true); assert.match(b.id, /^teste-/); assert.equal(b.esporte, 'Futebol');
    assert.equal(b.entradas.length, 1);
    for (const e of b.entradas) for (const k of CAMPOS_LISTA) assert.ok(k in e, `${b.categoria}.${k}`);
  }
  const j = ex[0].entradas[0], t = ex[1].entradas[0];
  assert.deepEqual([j.jogador, j.linha, j.odd_referencia, j.confianca, j.liga], ['Jogador Exemplo', 'Over 1.5', 1.72, 74, 'Brasileirão']);
  assert.equal(j.sequencia, 'bateu em 8 dos últimos 10 como titular · over em 4 jogos seguidos · 4/5 nos últimos 5');
  assert.match(j.estatisticas, /média 2,1 e mediana 2/);
  assert.match(j.estatisticas, /em casa 2,6 \(7 j\) e fora 2 \(7 j\); hoje em casa/);
  assert.match(j.estatisticas, /Palmeiras cede 13,1 chutes por jogo/);
  assert.match(j.status, /titular confirmado/); assert.match(j.status, /Palmeiras sem Desfalque Exemplo/);
  assert.deepEqual([t.jogador, t.time, t.mercado, t.odd_referencia], [null, 'Flamengo', 'Faltas cometidas do time', null]);
  assert.match(t.estatisticas, /árbitro Árbitro Exemplo: 27,1 faltas/);
});
test('listasFut: odd 1,60+ nos jogadores, 4 mercados de time, L10 70%+, jogo começado fora, ordem', () => {
  const date = '2026-12-16', utc = '2026-12-16T20:00:00Z', velho = '2026-12-16T10:00:00Z';
  const p = (id, o) => ({ id, n: 'J' + id, t: 'A', o: 'B', home: true, g: 1, lg: 39, utc, k: 'p', m: 'SH', s: 'o', l: 1.5, d: 1.8, hit: [8, 10], h5: [4, 5], nt: 60, st: 'xi', ...o });
  const t = (id, o) => ({ ...p(id, o), k: 't', n: 'A', ...o });
  const bot = { date, inj: [], rows: [p('a', { hit: [10, 10] }), p('a', { m: 'SOT', l: .5, hit: [9, 10] }), p('b'), p('c', { d: 1.5 }), p('d', { d: null }), p('e', { hit: [6, 10] }),
    p('f', { utc: velho }), p('g', { st: 'banco' }), p('h', { xp: 1 }), p('i', { hit: [6, 6] }),
    t('t1', { m: 'TFC', hit: [9, 10] }), t('t1', { m: 'TSH', hit: [8, 10] }), t('t2', { m: 'TCOR', hit: [10, 10] }), t('t3', { m: 'TTK', hit: [7, 10], d: null })],
    rowsU: [t('t4', { m: 'TSOT', s: 'u', hit: [10, 10] })] };
  const L = listasFut({ bot, now: Date.parse('2026-12-16T12:00:00Z') });
  assert.deepEqual(L.fut_sequencias_jogadores.map(e => e.jogador), ['Ja', 'Jb']);
  assert.deepEqual(L.fut_sequencias_times.map(e => `${e.time} ${e.mercado} ${e.linha}`), ['A Chutes ao gol do time Under 1.5', 'A Faltas cometidas do time Over 1.5', 'A Chutes do time Over 1.5', 'A Desarmes do time Over 1.5']);
});
test('mudouMuito: 1/3 fora ou uma das 3 primeiras', () => {
  const a = ['1', '2', '3', '4', '5', '6'];
  assert.equal(mudouMuito(a, a), false);
  assert.equal(mudouMuito(a, ['1', '2', '3', '4', '8', '9']), true);
  assert.equal(mudouMuito(a, ['1', '9', '3', '4', '5', '6']), true);
});
test('enviarLista: 1ª vez envia, depois só reenvia uma vez se mudar muito antes do jogo', async () => {
  const { rest } = fakeRest(), corpos = [];
  const envio = { enviar: async b => { corpos.push(b); return { ok: true }; } };
  const o = (ids, now) => enviarLista({ envio, rest, base: 'top-x-d', ids, inicio: Date.parse('2026-12-16T20:00:00Z'), now: Date.parse(now), corpo: at => ({ at }) });
  assert.equal((await o(['a', 'b', 'c'], '2026-12-16T12:00:00Z')).fase, 'primeira');
  assert.equal((await o(['a', 'b', 'c'], '2026-12-16T12:30:00Z')).pulado, 'sem mudança grande');
  assert.equal((await o(['x', 'b', 'c'], '2026-12-16T15:00:00Z')).fase, 'atualizacao');
  assert.equal((await o(['y', 'z', 'c'], '2026-12-16T15:30:00Z')).pulado, 'já enviada e atualizada hoje');
  assert.deepEqual(corpos, [{ at: false }, { at: true }]);
});

// PostgREST de mentira (só o que o armazém usa) para conferir a trava de repetição
import { armazemBotConfig } from '../bot/_shared/webhook-core.js';
function fakeRest() {
  const db = new Map();
  const q = path => { const u = new URL('http://x/' + path); return { tabela: u.pathname.slice(1), key: u.searchParams.get('key')?.replace(/^eq\./, ''), value: u.searchParams.get('value')?.replace(/^eq\./, '') }; };
  const rest = async (path, init = {}) => {
    const { key, value } = q(path), m = init.method ?? 'GET';
    if (m === 'POST') { const b = JSON.parse(init.body), merge = /merge-duplicates/.test(init.headers?.Prefer ?? ''); if (merge || !db.has(b.key)) db.set(b.key, { value: b.value, updated_at: b.updated_at }); return null; }
    if (m === 'GET') return db.has(key) ? [db.get(key)] : [];
    if (m === 'PATCH') { const cur = db.get(key); if (cur && (value == null || cur.value === value)) db.set(key, { ...cur, ...JSON.parse(init.body) }); return null; }
    if (m === 'DELETE') { db.delete(key); return null; }
  };
  return { db, rest };
}
test('armazemBotConfig: um dono por id, enviado não sai de novo, envio morto é retomado', async () => {
  const { db, rest } = fakeRest(), S = armazemBotConfig(rest, { staleMs: 1000 });
  assert.equal(await S.claim('a'), true);
  assert.equal(await S.claim('a'), false); // em andamento
  await S.done('a');
  assert.match(db.get('whk:a').value, /^ok:/);
  assert.equal(await S.claim('a'), false); // já enviado
  assert.equal(await S.claim('b'), true);
  db.set('whk:b', { ...db.get('whk:b'), updated_at: new Date(Date.now() - 5000).toISOString() }); // morreu no meio
  assert.equal(await S.claim('b'), true);
  await S.release('b');
  assert.equal(db.has('whk:b'), false);
});
