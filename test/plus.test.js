'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { makeEnv, client } = require('./helpers');
const PLUS = require('../src/services/plus');
const ADS = require('../src/services/ads');
const { setSetting } = require('../src/services/settings');

let env;
const realFetch = globalThis.fetch;
const PM = '11111111-1111-4111-8111-111111111111';   // producto mensual
const PY = '22222222-2222-4222-8222-222222222222';   // producto anual
const SECRET = 'whsec_' + Buffer.from('secreto-de-prueba-polar-123').toString('base64');
// Polar falso: guarda los checkouts creados y responde como la API real.
const polar = { checkouts: [], sessions: [] };
function fakePolar(url, init = {}) {
  const u = new URL(url);
  const json = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
  if (init.headers?.Authorization !== 'Bearer tok') return json(401, {});
  if (u.pathname === '/v1/checkouts/' && init.method === 'POST') {
    polar.checkouts.push(JSON.parse(init.body));
    return json(201, { id: 'co-1', url: 'https://buy.polar.sh/polar_c_abc' });
  }
  if (u.pathname === '/v1/customer-sessions/' && init.method === 'POST') {
    polar.sessions.push(JSON.parse(init.body));
    return json(201, { token: 't', customer_portal_url: 'https://polar.sh/play-cripticos/portal?customer_session_token=t' });
  }
  return json(404, {});
}

test.before(async () => {
  env = await makeEnv({ spanishOnly: true });
  globalThis.fetch = (url, init) => (/polar\.sh/.test(String(url)) ? fakePolar(String(url), init) : realFetch(url, init));
});
test.after(async () => { globalThis.fetch = realFetch; await env.close(); });

async function player(name) {
  const c = client(env.base);
  const r = await c.post('/api/auth/register', { username: name, password: 'Contraseña-segura-123', accept: true });
  assert.equal(r.status, 201, r.text);
  return { c, user: r.json.user };
}
const configure = () => {
  env.config.polar = { accessToken: 'tok', productMonthly: PM, productYearly: PY, webhookSecret: SECRET, server: 'production' };
};
const days = (n) => new Date(Date.now() + n * 86400000).toISOString();
function event(type, userId, attrs = {}, subId = 'sub-9001') {
  return { type, timestamp: new Date().toISOString(), data: { id: subId, status: 'active', product_id: PM, recurring_interval: 'month',
    current_period_end: days(30), cancel_at_period_end: false, ends_at: null, ended_at: null,
    metadata: userId ? { user_id: userId } : {}, customer: { id: 'cus-1', external_id: userId || null }, ...attrs } };
}
let seq = 0;
function hook(ev, { secret = SECRET, id = `msg_${++seq}`, ts = Math.floor(Date.now() / 1000) } = {}) {
  const raw = JSON.stringify(ev);
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const sig = crypto.createHmac('sha256', key).update(`${id}.${ts}.${raw}`).digest('base64');
  return realFetch(`${env.base}/api/billing/webhook`, { method: 'POST',
    headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': `v1,${sig}` }, body: raw })
    .then(async (r) => ({ status: r.status, json: await r.json().catch(() => ({})) }));
}

test('sin claves de Polar o sin términos publicados, el pago no está disponible', async () => {
  const ana = await player('ana_plus');
  let st = await ana.c.get('/api/billing/plus');
  assert.equal(st.status, 200);
  assert.equal(st.json.available, false);
  assert.equal(st.json.plans.monthly.price, 'USD 1,50');
  assert.equal(st.json.plans.yearly.price, 'USD 12');
  assert.equal((await ana.c.post('/api/billing/plus/checkout', { plan: 'monthly' })).status, 503);
  configure();
  st = await ana.c.get('/api/billing/plus');
  assert.equal(st.json.available, false, 'faltan los términos del plan publicados');
  await setSetting(env.db, 'billing.lemonsqueezy', true, null);
  assert.equal((await ana.c.get('/api/billing/plus')).json.available, false, 'los términos con Lemon Squeezy no alcanzan');
  await setSetting(env.db, 'billing.polar', true, null);
  st = await ana.c.get('/api/billing/plus');
  assert.equal(st.json.available, true);
  assert.equal(st.json.plans.yearly.available, true);
});

test('suscripción: checkout con la cuenta, webhook da Plus y deja de ver anuncios', async () => {
  configure();
  await setSetting(env.db, 'billing.polar', true, null);
  assert.equal((await client(env.base).post('/api/billing/plus/checkout', { plan: 'monthly' })).status, 401, 'sin cuenta no se suscribe');
  const beto = await player('beto_plus');
  const co = await beto.c.post('/api/billing/plus/checkout', { plan: 'yearly' });
  assert.equal(co.status, 200, co.text);
  assert.match(co.json.url, /polar\.sh/);
  const sent = polar.checkouts.pop();
  assert.deepEqual(sent.products, [PY]);
  assert.equal(sent.external_customer_id, beto.user.id, 'la cuenta viaja como cliente externo');
  assert.equal(sent.metadata.user_id, beto.user.id);
  assert.match(sent.success_url, /\/es\/plus\?plus=ok$/);

  const r = await hook(event('subscription.created', beto.user.id, { product_id: PY, recurring_interval: 'year', current_period_end: days(365) }, 'sub-9100'));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.user, true);
  const st = await beto.c.get('/api/billing/plus');
  assert.equal(st.json.active, true);
  assert.equal(st.json.subscription.plan, 'yearly');
  assert.equal(st.json.manage_url, '/api/billing/plus/portal');
  const portal = await beto.c.get('/api/billing/plus/portal');
  assert.equal(portal.status, 303, portal.text);
  assert.match(portal.headers.get('location'), /polar\.sh\/.*portal/);
  assert.equal(polar.sessions.pop().external_customer_id, beto.user.id);
  assert.equal((await beto.c.post('/api/billing/plus/checkout', { plan: 'monthly' })).status, 409, 'no se suscribe dos veces');

  env.config.adsenseClient = 'ca-pub-1234567890123456';
  await setSetting(env.db, 'ads.enabled', true, null);
  ADS.clearCache();
  const anon = await client(env.base).get('/es');
  assert.match(anon.text, /\/js\/ads\.js/, 'sin Plus hay anuncios');
  assert.match(anon.text, /Jugá sin anuncios con Plus/);
  const mine = await beto.c.get('/es');
  assert.doesNotMatch(mine.text, /\/js\/ads\.js/, 'con Plus no se cargan anuncios');
  env.config.adsenseClient = '';
  ADS.clearCache();
});

test('webhook: firma Standard Webhooks, cancelación respeta lo pagado, la cuenta no se cambia y avisos repetidos se ignoran', async () => {
  configure();
  const caro = await player('caro_plus');
  const otro = await player('otro_plus');
  const otherSecret = 'whsec_' + Buffer.from('otro-secreto-distinto-456').toString('base64');
  assert.equal((await hook(event('subscription.created', caro.user.id, {}, 'sub-9200'), { secret: otherSecret })).status, 401, 'firma inválida');
  assert.equal((await hook(event('subscription.created', caro.user.id, {}, 'sub-9200'), { ts: Math.floor(Date.now() / 1000) - 3600 })).status, 401, 'aviso viejo');
  const created = event('subscription.created', caro.user.id, {}, 'sub-9200');
  let r = await hook(created, { id: 'msg_dup' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  let u = await env.db.get('SELECT plus_until FROM users WHERE id = ?', [caro.user.id]);
  assert.ok(Date.parse(u.plus_until) > Date.now() + 29 * 86400000, 'activa hasta el próximo cobro (más el margen)');
  assert.equal((await hook(created, { id: 'msg_dup' })).json.duplicate, true, 'el mismo aviso no se aplica dos veces');

  // Un aviso con otra cuenta en metadata no le pasa la suscripción a otra persona.
  await hook(event('subscription.updated', otro.user.id, {}, 'sub-9200'));
  assert.equal((await env.db.get('SELECT plus_until FROM users WHERE id = ?', [otro.user.id])).plus_until, null);

  r = await hook(event('subscription.canceled', caro.user.id, { cancel_at_period_end: true, current_period_end: days(20), ends_at: days(20) }, 'sub-9200'));
  assert.equal(r.status, 200);
  u = await env.db.get('SELECT plus_until FROM users WHERE id = ?', [caro.user.id]);
  assert.ok(Date.parse(u.plus_until) > Date.now() + 19 * 86400000, 'conserva el período pagado');
  assert.ok(Date.parse(u.plus_until) < Date.now() + 21 * 86400000, 'sin margen extra al cancelar');
  const st = await caro.c.get('/api/billing/plus');
  assert.equal(st.json.active, true);
  assert.equal(st.json.subscription.status, 'cancelled');

  await hook(event('subscription.revoked', caro.user.id, { status: 'canceled', ends_at: days(-1), ended_at: days(-1) }, 'sub-9200'));
  u = await env.db.get('SELECT plus_until FROM users WHERE id = ?', [caro.user.id]);
  assert.equal(u.plus_until, null);
  r = await hook({ type: 'order.created', data: { id: 'o1' } });
  assert.ok(r.json.ignored, 'otros avisos se ignoran');
  r = await hook(event('subscription.created', caro.user.id, { product_id: '99999999-9999-4999-8999-999999999999' }, 'sub-9300'));
  assert.equal(r.json.ignored, 'other_product', 'productos ajenos se ignoran');
});

test('webhook: secretos viejos de Polar (bytes del secreto tal cual) también se aceptan', async () => {
  const legacy = 'polar_whs_textoplano';
  env.config.polar = { accessToken: 'tok', productMonthly: PM, productYearly: PY, webhookSecret: legacy, server: 'production' };
  const fer = await player('fer_plus');
  const raw = JSON.stringify(event('subscription.active', fer.user.id, {}, 'sub-9500'));
  const id = 'msg_legacy'; const ts = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', Buffer.from(legacy, 'utf8')).update(`${id}.${ts}.${raw}`).digest('base64');
  const r = await realFetch(`${env.base}/api/billing/webhook`, { method: 'POST',
    headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': `v1,${sig}` }, body: raw });
  assert.equal(r.status, 200, await r.text());
  configure();
});

test('beneficios: Críptico Plus del día, comparación con la comunidad y avatares exclusivos', async () => {
  const dani = await player('dani_plus');
  // Sin Plus: prueba gratis del primero de la tanda (growth.plus_taste); apagada, nada.
  await setSetting(env.db, 'growth.plus_taste', false, null);
  assert.equal((await dani.c.post('/api/plus/daily/start', {})).status, 403, 'sin Plus ni prueba gratis no hay Críptico Plus del día');
  await setSetting(env.db, 'growth.plus_taste', true, null);
  assert.equal((await client(env.base).post('/api/plus/daily/start', {})).status, 401, 'la prueba gratis necesita cuenta');
  assert.equal((await dani.c.get('/api/plus/comparison')).status, 403);
  await env.db.run("UPDATE clues SET difficulty = 4 WHERE id IN (SELECT id FROM clues WHERE language_code = 'es' AND variant_code IS NULL AND difficulty = 3 LIMIT 4)");
  const t1 = await dani.c.post('/api/plus/daily/start', {});
  assert.equal(t1.status, 200, t1.text);
  assert.equal(t1.json.plus.taste, true);
  assert.equal(t1.json.plus.total, 1, 'la prueba gratis es uno solo');
  assert.equal(t1.json.plus.full, 10);
  await dani.c.post('/api/game/' + t1.json.game_id + '/skip', {});
  const t2 = await dani.c.post('/api/plus/daily/start', {});
  assert.equal(t2.json.clue.id, t1.json.clue.id, 'terminada la prueba no se abre otro');
  assert.ok(t2.json.finished, 'queda como terminada');
  const taste = await dani.c.get('/es/plus');
  assert.match(taste.text, /Probá gratis el Críptico Plus de hoy/);
  assert.match(taste.text, /id="game"/, 'con cuenta se juega en la página');
  assert.match(taste.text, /Garantía de 10 días/);
  assert.equal((await dani.c.put('/api/me/profile', { avatar: '★-2' })).status, 400, 'avatar Plus bloqueado');

  await env.db.run('UPDATE users SET plus_until = ? WHERE id = ?', [new Date(Date.now() + 86400000).toISOString(), dani.user.id]);
  await env.db.run("UPDATE clues SET difficulty = 4 WHERE id IN (SELECT id FROM clues WHERE language_code = 'es' AND variant_code IS NULL AND difficulty = 3 LIMIT 4)");
  const s1 = await dani.c.post('/api/plus/daily/start', {});
  assert.equal(s1.status, 200, s1.text);
  assert.ok(s1.json.clue && !('answer' in s1.json.clue));
  const diff = (await env.db.get('SELECT c.difficulty FROM games g JOIN clues c ON c.id = g.clue_id WHERE g.id = ?', [s1.json.game_id])).difficulty;
  assert.ok(diff >= 4, 'es de los difíciles');
  const s2 = await dani.c.post('/api/plus/daily/start', {});
  assert.equal(s2.json.game_id, s1.json.game_id, 'volver a entrar retoma la misma partida');
  assert.equal(s1.json.plus.number, 2, 'el de la prueba gratis ya cuenta como jugado');
  assert.equal(s1.json.plus.total, 10, 'una tanda de 10 por día');
  const set = await env.db.all('SELECT clue_id FROM plus_daily_set WHERE date = ?', [new Date().toISOString().slice(0, 10)]);
  assert.equal(new Set(set.map((x) => x.clue_id)).size, 10, 'sin repetidos');
  await dani.c.post('/api/game/' + s1.json.game_id + '/skip', {});
  const s3 = await dani.c.post('/api/plus/daily/start', {});
  assert.notEqual(s3.json.clue.id, s1.json.clue.id, 'al terminar uno sigue el próximo de la tanda');
  assert.equal(s3.json.plus.number, 3);
  const daily = await env.db.get('SELECT clue_id FROM daily_challenges WHERE date = ?', [new Date().toISOString().slice(0, 10)]);
  if (daily) assert.notEqual(daily.clue_id, s1.json.clue.id, 'distinto del diario común');
  const g = await env.db.get('SELECT mode, daily_date FROM games WHERE id = ?', [s1.json.game_id]);
  assert.equal(g.mode, 'plus_daily');
  assert.equal(g.daily_date, null, 'no cuenta para la racha del diario común');

  const cmp = await dani.c.get('/api/plus/comparison');
  assert.equal(cmp.status, 200, cmp.text);
  assert.equal(cmp.json.rows.length, 5);
  const again = await dani.c.get('/api/plus/comparison');
  assert.equal(again.json.computed_at, cmp.json.computed_at, 'las referencias de la comunidad se reutilizan (se calculan una vez por día)');

  assert.equal((await dani.c.put('/api/me/profile', { avatar: '★-2' })).status, 200, 'con Plus se puede elegir');
  const page = await dani.c.get('/es/plus');
  assert.equal(page.status, 200);
  assert.match(page.text, /Tu Plus/);
  const pub = (await client(env.base).get('/es/plus')).text;
  assert.match(pub, /USD 12/);
  assert.match(pub, /Creá tu cuenta gratis y probalo/, 'sin cuenta: invitación a crear una para probar');
  assert.doesNotMatch(page.text, /Garantía de 10 días/, 'a quien ya es Plus no se le vende');
  assert.doesNotMatch(pub, /PayPal Business|cuenta de PayPal/);
});

test('cuenta: untilFor según el estado de Polar', () => {
  const next = days(10);
  assert.ok(Date.parse(PLUS.untilFor({ status: 'active', current_period_end: next })) > Date.parse(next), 'activa: próximo cobro + margen');
  assert.ok(PLUS.untilFor({ status: 'past_due', current_period_end: next }), 'cobro demorado: se mantiene mientras reintenta');
  assert.equal(PLUS.untilFor({ status: 'active', cancel_at_period_end: true, current_period_end: next }), new Date(next).toISOString(), 'cancelada al final del período');
  assert.equal(PLUS.untilFor({ status: 'canceled', ends_at: next }), new Date(next).toISOString());
  assert.equal(PLUS.untilFor({ status: 'canceled', ended_at: days(-1) }), null);
  assert.equal(PLUS.untilFor({ status: 'unpaid' }), null);
  assert.equal(PLUS.untilFor({ status: 'incomplete_expired' }), null);
  assert.equal(PLUS.statusOf({ status: 'trialing' }), 'on_trial');
});

test('prueba gratis sin tarjeta: un toque da Plus N días, una sola vez, y se puede pasar a pago durante la prueba', async () => {
  configure();
  await setSetting(env.db, 'billing.polar', true, null);
  assert.equal((await client(env.base).post('/api/billing/plus/trial', {})).status, 401, 'sin cuenta no hay prueba');
  const caro = await player('caro_trial');
  let st = await caro.c.get('/api/billing/plus');
  assert.equal(st.json.trial.days, 7);
  assert.equal(st.json.trial.can_start, true);
  const page = await caro.c.get('/es/plus');
  assert.match(page.text, /id="plus-trial-start"/, 'la página ofrece la prueba');
  assert.match(page.text, /Probá Plus 7 días gratis/);

  const r = await caro.c.post('/api/billing/plus/trial', {});
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.days, 7);
  const left = (Date.parse(r.json.until) - Date.now()) / 86400000;
  assert.ok(left > 6.9 && left <= 7, 'dura 7 días');
  st = await caro.c.get('/api/billing/plus');
  assert.equal(st.json.active, true);
  assert.equal(st.json.trial.active, true);
  assert.equal(st.json.trial.can_start, false);
  assert.equal(st.json.trial.ends, r.json.until);
  assert.equal((await caro.c.get('/api/plus/comparison')).status, 200, 'con la prueba tiene los beneficios');
  const mine = await caro.c.get('/es/plus');
  assert.match(mine.text, /Tu prueba de Plus/);
  assert.doesNotMatch(mine.text, /id="plus-trial-start"/);
  assert.equal((await caro.c.post('/api/billing/plus/trial', {})).status, 409, 'una sola vez');

  // Durante la prueba puede pagar; después ya no le vuelve a tocar la prueba.
  const co = await caro.c.post('/api/billing/plus/checkout', { plan: 'monthly' });
  assert.equal(co.status, 200, co.text);
  polar.checkouts.pop();
  const h = await hook(event('subscription.created', caro.user.id, {}, 'sub-9300'));
  assert.equal(h.status, 200, JSON.stringify(h.json));
  st = await caro.c.get('/api/billing/plus');
  assert.equal(st.json.trial.active, false, 'pagando ya no está en prueba');
  assert.equal(st.json.subscription.status, 'active');
  assert.equal((await caro.c.post('/api/billing/plus/checkout', { plan: 'monthly' })).status, 409, 'con suscripción no paga dos veces');

  // Prueba vencida: vuelve sola al plan gratis y no se repite.
  const dani = await player('dani_trial');
  assert.equal((await dani.c.post('/api/billing/plus/trial', {})).status, 200);
  await env.db.run('UPDATE users SET plus_until = ? WHERE id = ?', [new Date(Date.now() - 1000).toISOString(), dani.user.id]);
  st = await dani.c.get('/api/billing/plus');
  assert.equal(st.json.active, false);
  assert.equal(st.json.trial.used, true);
  assert.equal(st.json.trial.can_start, false);
  assert.equal((await dani.c.post('/api/billing/plus/trial', {})).status, 409);
  assert.match((await dani.c.get('/es/plus')).text, /Tu prueba de Plus terminó/);

  // Apagada desde Ajustes: no se ofrece ni se puede activar.
  await setSetting(env.db, 'growth.plus_trial_days', 0, null);
  const eli = await player('eli_trial');
  assert.equal((await eli.c.post('/api/billing/plus/trial', {})).status, 404);
  assert.doesNotMatch((await eli.c.get('/es/plus')).text, /id="plus-trial-start"/);
  await setSetting(env.db, 'growth.plus_trial_days', 7, null);

  const sum = await PLUS.adminSummary(env.db, { from: new Date(Date.now() - 86400000).toISOString(), to: new Date(Date.now() + 86400000).toISOString() });
  assert.equal(sum.funnel.plus_trial_started >= 2, true);
  assert.equal(sum.funnel.plus_trial_subscribed >= 1, true);
  assert.equal(typeof sum.subscribers.trial_active, 'number');
  await env.db.run("DELETE FROM rate_limits WHERE bucket LIKE 'register:%'");   // las pruebas siguientes crean más cuentas
});

test('embudo de Plus: los contadores de la interfaz y del servidor se aceptan', async () => {
  const UI = require('../src/services/uievents');
  for (const k of ['plus_upsell_shown', 'plus_upsell_click', 'plus_upsell_dismiss', 'plus_taste_start', 'plus_taste_done', 'plus_taste_click', 'plus_page_view', 'plus_checkout_monthly', 'plus_checkout_yearly', 'plus_checkout_created', 'plus_subscribed', 'plus_trial_started', 'plus_trial_banner_shown', 'plus_trial_banner_click', 'plus_trial_subscribed']) {
    assert.equal(await UI.bump(env.db, k), true, k);
  }
  const r = await client(env.base).post('/api/ui-event', { kind: 'plus_subscribed' });
  assert.notEqual(r.status, 204, 'una suscripción no la puede anotar el navegador');
  const meta = await client(env.base).get('/api/meta');
  assert.equal(meta.json.growth.plus_taste, true);
  assert.equal(meta.json.growth.plus_upsell_after, 5);
  assert.equal(meta.json.growth.plus_trial_days, 7);
});

test('panel: suscriptores, compras (quién y cuándo) y embudo de Plus', async () => {
  configure();
  const jefa = await player('jefa_plus');
  await env.db.run("UPDATE users SET role = 'owner' WHERE id = ?", [jefa.user.id]);
  const buyer = await player('compra_panel');
  await hook(event('subscription.created', buyer.user.id, {}, 'sub-9600'));
  const r = await jefa.c.get('/api/admin/analytics/plus?period=30d');
  assert.equal(r.status, 200, r.text);
  assert.ok(r.json.subscribers.total >= 1);
  assert.ok(r.json.subscribers.monthly >= 1);
  assert.ok(r.json.subscribers.mrr_usd >= 1.5);
  assert.ok(r.json.period.new_subscriptions >= 1);
  const mine = r.json.purchases.find((x) => x.id === 'polar:sub-9600');
  assert.ok(mine, 'la compra aparece en la lista');
  assert.equal(mine.username, 'compra_panel', 'se ve quién compró');
  assert.equal(mine.plan, 'monthly');
  assert.equal(mine.plus_active, true);
  assert.ok(mine.bought_at, 'y cuándo');
  assert.ok(r.json.funnel.plus_subscribed >= 1, 'la compra suma al embudo');
  assert.ok(Array.isArray(r.json.days));
  assert.equal((await buyer.c.get('/api/admin/analytics/plus')).status, 403, 'un jugador no ve el panel');
});

test('cuenta nueva con la prueba de Plus incluida (growth.plus_trial_on_signup)', async () => {
  const c = client(env.base);
  const r = await c.post('/api/auth/register', { username: 'nueva_con_plus', password: 'Contraseña-segura-123', accept: true, plus_trial: true });
  assert.equal(r.status, 201);
  assert.equal(r.json.plus_trial.days, 7);
  assert.ok(Date.parse(r.json.user.plus_until) > Date.now(), 'la sesión ya viene con Plus');
  const st = await c.get('/api/billing/plus');
  assert.equal(st.json.trial.active, true);
  assert.equal(st.json.trial.can_start, false);
  // Sin pedirla (API, otros clientes) no se activa.
  const sin = await client(env.base).post('/api/auth/register', { username: 'nueva_sin_plus', password: 'Contraseña-segura-123', accept: true });
  assert.equal(sin.json.plus_trial, null);
  // Con el ajuste apagado solo la activa quien llega desde «Creá tu cuenta y probá Plus».
  await setSetting(env.db, 'growth.plus_trial_on_signup', false, null);
  const off = await client(env.base).post('/api/auth/register', { username: 'nueva_ajuste_off', password: 'Contraseña-segura-123', accept: true, plus_trial: true });
  assert.equal(off.json.plus_trial, null);
  const via = await client(env.base).post('/api/auth/register', { username: 'nueva_via_plus', password: 'Contraseña-segura-123', accept: true, plus_trial: true, via: 'plus_trial' });
  assert.equal(via.json.plus_trial.days, 7);
  await setSetting(env.db, 'growth.plus_trial_on_signup', true, null);
  const n = await env.db.get("SELECT SUM(n) AS n FROM ui_events_daily WHERE kind = 'plus_trial_signup'");
  assert.equal(Number(n.n), 2);
  for (const k of ['plus_gift_shown', 'plus_gift_click', 'plus_anon_click', 'plus_trial_nudge_shown']) {
    assert.equal((await client(env.base).post('/api/ui-event', { kind: k })).status, 204, k);
  }
});

const PF = '33333333-3333-4333-8333-333333333333';   // producto fundador (pago único)
function order(type, userId, orderId, attrs = {}) {
  return { type, timestamp: new Date().toISOString(), data: { id: orderId, status: type === 'order.refunded' ? 'refunded' : 'paid', product_id: PF,
    metadata: userId ? { user_id: userId, plan: 'founder' } : {}, customer: { id: 'cus-f', external_id: userId || null }, ...attrs } };
}

test('Plus fundador: pago único da Plus para siempre, con lugares y fecha límite; el reembolso lo quita', async () => {
  configure();
  await setSetting(env.db, 'billing.polar', true, null);
  const fede = await player('fede_fundador');
  let st = await fede.c.get('/api/billing/plus');
  assert.equal(st.json.plans.founder.available, false, 'sin producto fundador en Polar no se ofrece');
  assert.equal((await fede.c.post('/api/billing/plus/checkout', { plan: 'founder' })).status, 410);
  env.config.polar.productFounder = PF;
  await setSetting(env.db, 'growth.founder_until', new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10), null);
  await setSetting(env.db, 'growth.founder_slots', 2, null);
  st = await fede.c.get('/api/billing/plus');
  assert.equal(st.json.plans.founder.available, true);
  assert.equal(st.json.plans.founder.left, 2);
  const page = await fede.c.get('/es/plus');
  assert.match(page.text, /data-plan="founder"/);
  assert.match(page.text, /quedan 2 de 2 lugares/);
  assert.match(page.text, /Tu racha, protegida/);

  const co = await fede.c.post('/api/billing/plus/checkout', { plan: 'founder' });
  assert.equal(co.status, 200, co.text);
  const sent = polar.checkouts.pop();
  assert.deepEqual(sent.products, [PF]);
  assert.equal(sent.metadata.plan, 'founder');

  assert.equal((await hook(order('order.created', fede.user.id, 'ord-1'))).json.ignored, 'order.created', 'solo cuenta la orden pagada');
  const r = await hook(order('order.paid', fede.user.id, 'ord-1'));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.founder, true);
  st = await fede.c.get('/api/billing/plus');
  assert.equal(st.json.active, true);
  assert.equal(st.json.founder.owned, true);
  assert.equal(st.json.plans.founder.left, 1, 'un lugar menos');
  assert.ok(Date.parse(st.json.until) > Date.now() + 500 * 365 * 86400000, 'Plus para siempre');
  assert.equal((await fede.c.post('/api/billing/plus/checkout', { plan: 'founder' })).status, 409);
  assert.equal((await fede.c.post('/api/billing/plus/checkout', { plan: 'monthly' })).status, 409, 'el fundador no se suscribe');

  // Un aviso viejo de suscripción no le quita el Plus para siempre.
  await hook(event('subscription.revoked', fede.user.id, { status: 'canceled', ended_at: days(-1), current_period_end: days(-1) }, 'sub-vieja-fede'));
  assert.equal((await fede.c.get('/api/billing/plus')).json.active, true);

  // Fecha límite vencida: se cierra la oferta.
  await setSetting(env.db, 'growth.founder_until', '2020-01-01', null);
  assert.equal((await (await player('gala_tarde')).c.get('/api/billing/plus')).json.plans.founder.available, false);
  await setSetting(env.db, 'growth.founder_until', new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10), null);

  assert.equal((await PLUS.adminSummary(env.db, { from: '2020-01-01T00:00:00Z', to: '2100-01-01T00:00:00Z' })).subscribers.founders, 1);

  const ref = await hook(order('order.refunded', null, 'ord-1'));
  assert.equal(ref.status, 200);
  st = await fede.c.get('/api/billing/plus');
  assert.equal(st.json.active, false, 'reembolso: vuelve al plan gratis');
  assert.equal(st.json.plans.founder.left, 2);
  env.config.polar.productFounder = '';
});

test('protección de racha: Plus cubre los días sin jugar (tope por mes); sin Plus, invitación a recuperarla', async () => {
  const PROFILE = require('../src/services/profile');
  const ivo = await player('ivo_racha');
  const pid = 'pl-ivo-racha';
  await env.db.run('INSERT INTO players(id, user_id) VALUES (?, ?)', [pid, ivo.user.id]);
  const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  await env.db.run('DELETE FROM player_days WHERE player_id = ?', [pid]);
  // Jugó 5 días seguidos y faltó ayer y anteayer.
  for (const n of [7, 6, 5, 4, 3]) await env.db.run('INSERT INTO player_days(player_id, day, games, solved) VALUES (?,?,1,1)', [pid, day(n)]);
  const ids = (await env.db.all('SELECT id FROM players WHERE user_id = ?', [ivo.user.id])).map((r) => r.id);
  const unit = { ids };
  let f = await PROFILE.facts(env.db, unit.ids, { userId: ivo.user.id, protect: true });
  assert.equal(f.day_streak, 0, 'sin Plus la racha se cortó');
  assert.equal(f.streak_shield.lost, 5, 'invitación: racha de 5 que Plus puede recuperar');
  await env.db.run('UPDATE users SET plus_until = ? WHERE id = ?', [days(7), ivo.user.id]);
  f = await PROFILE.facts(env.db, unit.ids, { userId: ivo.user.id });
  assert.equal(f.day_streak, 0, 'sin protect (perfil público) no se crean protecciones');
  f = await PROFILE.facts(env.db, unit.ids, { userId: ivo.user.id, protect: true });
  assert.equal(f.day_streak, 5, 'Plus cubrió los 2 días: la racha sigue (los días cubiertos no suman)');
  assert.equal(f.streak_shield.lost, 0);
  assert.equal((await env.db.get('SELECT COUNT(*) AS n FROM streak_shields WHERE user_id = ?', [ivo.user.id])).n, 2);
  // Juega hoy: la racha suma.
  await env.db.run('INSERT INTO player_days(player_id, day, games, solved) VALUES (?,?,1,1)', [pid, day(0)]);
  f = await PROFILE.facts(env.db, unit.ids, { userId: ivo.user.id, protect: true });
  assert.equal(f.day_streak, 6);
  // Las protecciones quedan aunque deje Plus.
  await env.db.run('UPDATE users SET plus_until = NULL WHERE id = ?', [ivo.user.id]);
  f = await PROFILE.facts(env.db, unit.ids, { userId: ivo.user.id });
  assert.equal(f.day_streak, 6);
  // Tope por mes: un hueco mayor que los días que quedan no se cubre.
  assert.deepEqual(PROFILE.dayStreaks([day(5), day(4)], [day(3)]), { current: 0, best: 2 });
  const prof = await ivo.c.get('/api/me/profile');
  assert.equal(prof.status, 200, prof.text);
  assert.equal(prof.json.stats.streak_shield.per_month, 2);
});
