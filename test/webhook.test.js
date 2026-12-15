// Webhook externo das análises (15/12)
import test from 'node:test';
import assert from 'node:assert/strict';
import { postWebhook, cabecalhos, criarEnvio, isoBR, htmlParaTexto, seqTxt, linhaTxt, WH } from '../bot/_shared/webhook-core.js';
import { analiseFut, topFut, exemploFut, idFut } from '../bot/_shared/webhook-fut.js';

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


const R = { id: 'p123', n: 'Pedro', t: 'Flamengo', o: 'Palmeiras', home: false, lg: 71, utc: '2026-12-16T00:30:00Z', k: 'p', m: 'SOT', s: 'o', l: 0.5,
  p: .66, d: 1.75, b: 'Betano', e: .061, pj: 1.3, hit: [8, 10], h5: [4, 5], sq: [1, 2, 0, 1, 1, 3, 1, 0, 2, 1], nt: 72, ms: 80, st: 'xi' };
test('analiseFut: alerta no formato combinado', () => {
  const a = analiseFut({ r: R, x: { open_odd: 1.8, odd: 1.7 }, date: '2026-12-15', texto: 'texto do alerta', estrategia: 'Top 10 forte', agora: new Date('2026-12-15T23:00:00Z') });
  for (const k of CAMPOS) assert.ok(k in a, k);
  assert.equal(a.id, 'fut-2026-12-15-p123-SOT-0.5-o');
  assert.deepEqual([a.esporte, a.jogo, a.liga, a.mercado, a.jogador, a.linha, a.odd_referencia, a.confianca], ['Futebol', 'Palmeiras x Flamengo', 'Brasileirão', 'Chutes ao gol', 'Pedro', 'Over 0.5', 1.8, 72]);
  assert.equal(a.inicio_jogo, '2026-12-15T21:30:00-03:00');
  assert.equal(a.sequencia, 'bateu em 8 dos últimos 10 jogos como titular');
  assert.match(a.estatisticas, /Modelo BH 1,3 · chance 66% · EV \+6,1%/);
  assert.equal(a.texto_telegram, 'texto do alerta');
  assert.equal(a.estrategia, 'Top 10 forte');
});
test('analiseFut: mercado de time/jogo sem jogador; under', () => {
  const a = analiseFut({ r: { ...R, id: 't9', k: 't', n: 'Flamengo', m: 'TFC', s: 'u', l: 12.5, home: true }, date: '2026-12-15' });
  assert.deepEqual([a.jogador, a.linha, a.jogo, a.mercado], [null, 'Under 12.5', 'Flamengo x Palmeiras', 'Faltas do time']);
  assert.equal(a.sequencia, 'bateu em 8 dos últimos 10 jogos');
});
test('topFut: um por jogador, da maior nota para a menor, mesmo id do alerta', () => {
  const t = topFut({ date: '2026-12-15', linhas: [{ ...R, nt: 60 }, { ...R, id: 'p2', nt: 80 }, { ...R, m: 'SH', l: 1.5, nt: 90 }], textos: { [idFut('2026-12-15', { ...R, m: 'SH', l: 1.5 })]: 'bloco' } });
  assert.equal(t.tipo, 'top_do_dia'); assert.equal(t.id, 'top-fut-2026-12-15');
  assert.deepEqual(t.entradas.map(e => e.id), ['fut-2026-12-15-p123-SH-1.5-o', 'fut-2026-12-15-p2-SOT-0.5-o']);
  assert.equal(t.entradas[0].texto_telegram, 'bloco');
});
test('exemploFut: id de teste sempre novo', () => {
  const e = exemploFut(new Date('2026-12-15T23:00:00Z'));
  assert.match(e.id, /^teste-fut-/); assert.equal(e.teste, true);
  for (const k of CAMPOS) assert.ok(k in e, k);
});

// PostgREST de mentira (só o que o armazém usa) para conferir a trava de repetição
import { armazemBotConfig } from '../bot/_shared/webhook-core.js';
function fakeRest() {
  const db = new Map();
  const q = path => { const u = new URL('http://x/' + path); return { tabela: u.pathname.slice(1), key: u.searchParams.get('key')?.replace(/^eq\./, ''), value: u.searchParams.get('value')?.replace(/^eq\./, '') }; };
  const rest = async (path, init = {}) => {
    const { key, value } = q(path), m = init.method ?? 'GET';
    if (m === 'POST') { const b = JSON.parse(init.body); if (!db.has(b.key)) db.set(b.key, { value: b.value, updated_at: b.updated_at }); return null; }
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
