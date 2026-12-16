'use strict';

// Límite diario del juego gratis (growth.free_daily_limit): quien no tiene Plus juega N crípticos
// distintos por día en el modo libre; al llegar, en lugar del críptico recibe la invitación a Plus.

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeEnv, client } = require('./helpers');
const { setSetting } = require('../src/services/settings');

let env;
test.before(async () => {
  env = await makeEnv({ spanishOnly: true });
  await setSetting(env.db, 'growth.free_daily_limit', 3);
});
test.after(async () => { await env.close(); });

const start = (c, body = {}) => c.post('/api/game/start', { choice: 'es', mode: 'infinite', ...body });
async function playUpTo(c, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = await start(c);
    assert.equal(s.status, 200, s.text);
    assert.ok(s.json.clue, `partida ${i + 1} tiene pista`);
    out.push(s.json);
    await c.post(`/api/game/${s.json.game_id}/skip`, {});
  }
  return out;
}
async function register(c, name, { trial = false } = {}) {
  const r = await c.post('/api/auth/register', { username: name, password: 'Contraseña-segura-123', accept: true, ...(trial ? { plus_trial: true } : {}) });
  assert.equal(r.status, 201, r.text);
  return r.json.user;
}

test('sin cuenta: juega el límite, avisa cuántos quedan y después muestra el muro de Plus con la prueba gratis', async () => {
  const c = client(env.base);
  const games = await playUpTo(c, 3);
  assert.deepEqual(games.map((g) => g.free), [{ limit: 3, left: 2 }, { limit: 3, left: 1 }, { limit: 3, left: 0 }]);
  const wall = await start(c);
  assert.equal(wall.status, 200);
  assert.equal(wall.json.clue, null);
  assert.equal(wall.json.game_id, undefined, 'no se crea partida');
  assert.equal(wall.json.notice.kind, 'free_limit');
  assert.equal(wall.json.notice.limit, 3);
  assert.equal(wall.json.notice.logged_in, false);
  assert.equal(wall.json.notice.trial_days, 7, 'sin cuenta se ofrece crear cuenta con la prueba de 7 días');
  assert.match(wall.json.notice.price, /USD 1,50\/mes/);
  assert.match(wall.json.notice.resets_at, /T00:00:00\.000Z$/);
  // Otro modo libre o un críptico elegido también cuentan.
  assert.equal((await start(c, { mode: 'expert' })).json.notice.kind, 'free_limit');
  const slug = (await env.db.get("SELECT slug FROM clues WHERE status = 'published' AND language_code = 'es' AND id NOT IN (SELECT clue_id FROM games) LIMIT 1")).slug;
  assert.equal((await start(c, { mode: 'shared', slug })).json.notice.kind, 'free_limit');
});

test('el críptico del día no cuenta y sigue disponible al llegar al límite; reiniciar no suma', async () => {
  const c = client(env.base);
  const d = await c.post('/api/daily/start', { choice: 'es' });
  assert.ok(d.json.clue, 'el diario se juega');
  const [first] = await playUpTo(c, 1);
  const r = await c.post(`/api/game/${first.game_id}/restart`, {});
  assert.equal(r.status, 200, r.text);
  const more = await playUpTo(c, 2);
  assert.equal(more[1].free.left, 0, 'el diario y el reinicio no restaron');
  assert.equal((await start(c)).json.notice.kind, 'free_limit');
  const again = await c.post('/api/daily/start', { choice: 'es' });
  assert.ok(again.json.clue, 'el diario sigue abierto después del límite');
});

test('el críptico que ya empezó hoy se puede volver a abrir aunque haya llegado al límite', async () => {
  const c = client(env.base);
  const games = await playUpTo(c, 3);
  const slug = (await env.db.get('SELECT slug FROM clues WHERE id = ?', [games[0].clue.id])).slug;
  const s = await start(c, { mode: 'shared', slug });
  assert.ok(s.json.clue, 'recargar la página del críptico no lo bloquea');
});

test('los partidos de duelos y torneos no cuentan contra el límite', async () => {
  const c = client(env.base);
  const [g] = await playUpTo(c, 1);
  // Partidas de arena del mismo jugador, hoy.
  const pid = (await env.db.get('SELECT player_id FROM games WHERE id = ?', [g.game_id])).player_id;
  const clues = await env.db.all("SELECT id FROM clues WHERE status = 'published' AND language_code = 'es' LIMIT 4");
  const game = require('../src/services/game');
  for (const [i, cl] of clues.entries()) await game.insertGame(env.db, { playerId: pid, clueId: cl.id, mode: i % 2 ? 'duel' : 'tournament' });
  const more = await playUpTo(c, 2);
  assert.equal(more[1].free.left, 0);
});

test('cuenta que no usó la prueba: el muro la ofrece y al activarla juega sin límite', async () => {
  const c = client(env.base);
  await register(c, 'sinprueba1');
  const u = await env.db.get("SELECT plus_trial_at, plus_until FROM users WHERE username = 'sinprueba1'");
  assert.equal(u.plus_trial_at, null, 'se registró sin la prueba');
  await playUpTo(c, 3);
  const wall = await start(c);
  assert.equal(wall.json.notice.kind, 'free_limit');
  assert.equal(wall.json.notice.logged_in, true);
  assert.equal(wall.json.notice.trial_days, 7);
  const t = await c.post('/api/billing/plus/trial', {});
  assert.equal(t.status, 200, t.text);
  const after = await playUpTo(c, 3);
  assert.ok(after.every((g) => g.free === null), 'con Plus (prueba) no hay límite ni contador');
});

test('cuenta que ya usó la prueba: el muro ofrece el pago desde USD 1,50/mes', async () => {
  const c = client(env.base);
  await register(c, 'yaprobo1');
  await env.db.run("UPDATE users SET plus_trial_at = ?, plus_until = ? WHERE username = 'yaprobo1'", ['2026-01-01T00:00:00.000Z', '2026-01-08T00:00:00.000Z']);
  await playUpTo(c, 3);
  const wall = await start(c);
  assert.equal(wall.json.notice.kind, 'free_limit');
  assert.equal(wall.json.notice.trial_days, 0);
  assert.match(wall.json.notice.price, /^USD 1,50\/mes$/);
});

test('el límite es por cuenta: otro navegador de la misma cuenta no lo reinicia', async () => {
  const a = client(env.base);
  await register(a, 'dosnavegadores');
  await env.db.run("UPDATE users SET plus_trial_at = ?, plus_until = NULL WHERE username = 'dosnavegadores'", ['2026-01-01T00:00:00.000Z']);
  await playUpTo(a, 3);
  const b = client(env.base);
  const l = await b.post('/api/auth/login', { username: 'dosnavegadores', password: 'Contraseña-segura-123' });
  assert.equal(l.status, 200, l.text);
  assert.equal((await start(b)).json.notice.kind, 'free_limit');
});

test('Plus pago juega sin límite; con growth.free_daily_limit = 0 no hay límite para nadie', async () => {
  const c = client(env.base);
  await register(c, 'pagaplus');
  await env.db.run("UPDATE users SET plus_until = ? WHERE username = 'pagaplus'", [new Date(Date.now() + 30 * 86400000).toISOString()]);
  const g = await playUpTo(c, 5);
  assert.ok(g.every((x) => x.free === null));
  await setSetting(env.db, 'growth.free_daily_limit', 0);
  const anon = client(env.base);
  const games = await playUpTo(anon, 5);
  assert.ok(games.every((x) => x.free === null));
  await setSetting(env.db, 'growth.free_daily_limit', 3);
});

test('el límite se edita desde el panel y la página de Plus lo anuncia', async () => {
  const { DEFAULT_SETTINGS } = require('../src/db/reference');
  assert.equal(DEFAULT_SETTINGS['growth.free_daily_limit'], 8, 'por defecto, 8 por día');
  const { validateSetting } = require('../src/services/settings');
  assert.equal(validateSetting('growth.free_daily_limit', 12), null);
  assert.equal(validateSetting('growth.free_daily_limit', 'ocho'), 'invalid_type');
  const page = await client(env.base).get('/es/plus');
  assert.match(page.text, /Jugá ilimitado/);
  assert.match(page.text, /3 crípticos gratis por día/);
});

test('los contadores del muro se aceptan desde el navegador', async () => {
  const c = client(env.base);
  for (const kind of ['plus_limit_shown', 'plus_limit_click']) assert.equal((await c.post('/api/ui-event', { kind })).status, 204);
  const rows = await env.db.all("SELECT kind, n FROM ui_events_daily WHERE kind LIKE 'plus_limit_%'");
  assert.equal(rows.length, 2);
});

test('el muro suma la oferta Fundador (pago único) mientras está abierta, y no la muestra cerrada', async () => {
  const saved = env.config.polar;
  env.config.polar = { accessToken: 'tok', productMonthly: 'pm', productYearly: 'py', productFounder: 'pf', webhookSecret: 'x'.repeat(24), server: 'production' };
  await setSetting(env.db, 'billing.polar', true, null);
  await setSetting(env.db, 'growth.founder_until', new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10), null);
  await setSetting(env.db, 'growth.founder_slots', 100, null);
  await setSetting(env.db, 'growth.founder_price', 'USD 19', null);
  try {
    const c = client(env.base);
    await playUpTo(c, 3);
    let wall = await start(c);
    assert.equal(wall.json.notice.kind, 'free_limit');
    assert.equal(wall.json.notice.played, 3);
    assert.deepEqual({ ...wall.json.notice.founder, until: undefined }, { price: 'USD 19', left: 100, slots: 100, until: undefined });
    assert.match(wall.json.notice.founder.until, /^\d{4}-\d{2}-\d{2}$/);
    await setSetting(env.db, 'growth.founder_until', '2020-01-01', null);
    wall = await start(c);
    assert.equal(wall.json.notice.kind, 'free_limit');
    assert.equal(wall.json.notice.founder, undefined, 'con la oferta cerrada el muro solo ofrece la prueba o el plan mensual');
    assert.equal((await c.post('/api/ui-event', { kind: 'plus_limit_founder_click' })).status, 204);
  } finally {
    env.config.polar = saved;
    await setSetting(env.db, 'billing.polar', false, null);
  }
});
