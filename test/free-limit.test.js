'use strict';

// Límite diario del juego libre gratis (growth.free_daily_limit, src/services/freelimit.js, docs/PLUS.md).

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeEnv, client, staff } = require('./helpers');
const { setSetting, validateSetting, getSetting } = require('../src/services/settings');
const FREE = require('../src/services/freelimit');
const game = require('../src/services/game');

let env;
test.before(async () => { env = await makeEnv({ spanishOnly: true }); });
test.after(async () => { await env.close(); });

const start = (c, body = {}) => c.post('/api/game/start', { choice: 'es', mode: 'infinite', ...body });
async function playN(c, n, body) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = await start(c, body);
    assert.equal(s.status, 200, `partida ${i + 1}: ${s.text}`);
    out.push(s.json);
  }
  return out;
}
async function player(name) {
  const c = client(env.base);
  const r = await c.post('/api/auth/register', { username: name, password: 'Contraseña-segura-123', accept: true });
  assert.equal(r.status, 201, r.text);
  return { c, user: r.json.user };
}

test('por defecto son 8 por día, se valida como número y el panel lo puede cambiar', async () => {
  assert.equal(await getSetting(env.db, 'growth.free_daily_limit'), 8);
  assert.equal(validateSetting('growth.free_daily_limit', 12), null);
  assert.equal(validateSetting('growth.free_daily_limit', '12'), 'invalid_type');
  assert.equal(validateSetting('growth.free_daily_limit', -1), 'invalid_range');
  const { c } = await staff(env, 'owner');
  const all = await c.get('/api/admin/settings');
  assert.equal(all.status, 200);
  assert.equal(all.json.settings['growth.free_daily_limit'], 8, 'aparece en Ajustes del panel');
});

test('sin cuenta: 8 gratis, avisa cuántos quedan y el noveno invita a crear cuenta con la prueba de Plus', async () => {
  const c = client(env.base);
  const games = await playN(c, 8);
  assert.deepEqual(games.map((g) => g.free.left), [7, 6, 5, 4, 3, 2, 1, 0]);
  assert.equal(games[0].free.limit, 8);
  const ninth = await start(c);
  assert.equal(ninth.status, 402);
  assert.equal(ninth.json.error, 'free_limit');
  assert.match(ninth.json.message, /8 crípticos gratis de hoy/);
  const d = ninth.json.details;
  assert.equal(d.limit, 8); assert.equal(d.used, 8); assert.equal(d.left, 0);
  assert.equal(d.account, false);
  assert.equal(d.trial_days, 7, 'crear cuenta desde ahí trae la prueba');
  assert.match(d.resets_at, /T00:00:00\.000Z$/);
  // Otros modos libres también cuentan y también se frenan.
  assert.equal((await start(c, { mode: 'expert' })).status, 402);
  // «Reiniciar» repite el mismo críptico: se puede y no suma.
  const r = await c.post(`/api/game/${games[7].game_id}/restart`, {});
  assert.equal(r.status, 200);
  assert.equal(await FREE.usedToday(env.db, { playerId: c.jar.pid }), 8);
});

test('el diario, los Plus del día, duelos, torneos y los enlaces a un críptico no cuentan ni se frenan', async () => {
  const c = client(env.base);
  await playN(c, 8);
  assert.equal((await start(c)).status, 402);
  const daily = await c.post('/api/daily/start', { choice: 'es' });
  assert.equal(daily.status, 200, daily.text);
  const slug = (await env.db.get("SELECT slug FROM clues WHERE status = 'published' AND language_code = 'es' LIMIT 1")).slug;
  const shared = await start(c, { mode: 'shared', slug });
  assert.equal(shared.status, 200, 'un críptico abierto desde su enlace se juega igual');
  assert.equal(shared.json.free, undefined);
  const clue = (await env.db.get("SELECT id FROM clues WHERE status = 'published' AND language_code = 'es' ORDER BY id DESC LIMIT 1")).id;
  for (const mode of ['duel', 'tournament', 'plus_daily']) await game.insertGame(env.db, { playerId: c.jar.pid, clueId: clue, mode, variant: 'es' });
  assert.equal(await FREE.usedToday(env.db, { playerId: c.jar.pid }), 8, 'solo cuentan los del juego libre');
});

test('los de ayer no cuentan: el cupo vuelve a las 00:00 UTC', async () => {
  const c = client(env.base);
  await playN(c, 8);
  assert.equal((await start(c)).status, 402);
  const yesterday = new Date(Date.now() - 86400000).toISOString();
  await env.db.run('UPDATE games SET started_at = ? WHERE player_id = ?', [yesterday, c.jar.pid]);
  const s = await start(c);
  assert.equal(s.status, 200);
  assert.equal(s.json.free.left, 7);
});

test('con cuenta: el límite suma todos sus navegadores; activar la prueba de Plus lo quita', async () => {
  const { c, user } = await player('ana_limite');
  await playN(c, 5);
  // Otro navegador con la misma cuenta comparte el cupo.
  const c2 = client(env.base);
  assert.equal((await c2.post('/api/auth/login', { username: 'ana_limite', password: 'Contraseña-segura-123' })).status, 200);
  const more = await playN(c2, 3);
  assert.equal(more[2].free.left, 0);
  const stop = await start(c);
  assert.equal(stop.status, 402);
  assert.equal(stop.json.details.account, true);
  assert.equal(stop.json.details.trial_days, 7, 'puede activar la prueba ahí mismo');
  const trial = await c.post('/api/billing/plus/trial', {});
  assert.equal(trial.status, 200, trial.text);
  const after = await playN(c, 3);
  assert.equal(after[0].free, undefined, 'con Plus (prueba incluida) no hay límite ni aviso');
  // Prueba terminada: vuelve el límite y ya no ofrece la prueba, sino Plus.
  await env.db.run('UPDATE users SET plus_until = ? WHERE id = ?', [new Date(Date.now() - 1000).toISOString(), user.id]);
  const again = await start(c);
  assert.equal(again.status, 402);
  assert.equal(again.json.details.trial_days, 0);
});

test('Plus pago y cuentas del equipo no tienen límite', async () => {
  const { c, user } = await player('beto_plus');
  await env.db.run('UPDATE users SET plus_until = ? WHERE id = ?', [new Date(Date.now() + 30 * 86400000).toISOString(), user.id]);
  const g = await playN(c, 10);
  assert.ok(g.every((x) => x.free === undefined));
  const { c: mod } = await staff(env, 'moderator');
  await playN(mod, 10);
});

test('el panel lo cambia al instante y 0 lo apaga', async () => {
  const c = client(env.base);
  await setSetting(env.db, 'growth.free_daily_limit', 3, null);
  const g = await playN(c, 3);
  assert.equal(g[0].free.limit, 3);
  const stop = await start(c);
  assert.equal(stop.status, 402);
  assert.equal(stop.json.details.limit, 3);
  await setSetting(env.db, 'growth.free_daily_limit', 0, null);
  const free = await start(c);
  assert.equal(free.status, 200);
  assert.equal(free.json.free, undefined);
  await setSetting(env.db, 'growth.free_daily_limit', 8, null);
});

test('la página de Plus lo cuenta como beneficio con el número configurado', async () => {
  const html = (await client(env.base).get('/es/plus')).text;
  assert.match(html, /Jugá sin límite/);
  assert.match(html, /Sin Plus son 8 gratis por día/);
});
