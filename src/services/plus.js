'use strict';

// Plan Plus: suscripción mensual o anual cobrada con Polar (vendedor registrado: cobra,
// factura y liquida los impuestos de cada país). Incluye: sin anuncios, 10 Crípticos Plus por día,
// la comparación con la comunidad, la insignia Plus y avatares exclusivos. Nunca da ventajas en
// torneos ni duelos. Flujo de pago sin scripts de terceros:
//  1) POST /api/billing/plus/checkout crea un checkout de Polar con el id de la cuenta
//     (external_customer_id y metadata.user_id) y devuelve su enlace.
//  2) Polar vuelve a /es/plus?plus=ok; la página espera a que llegue el webhook.
//  3) El webhook (firma Standard Webhooks con el secreto del webhook) da y mantiene el beneficio:
//     altas, renovaciones, cancelaciones, vencimientos.
// El beneficio se guarda en users.plus_until, que viaja con la sesión: ver si una
// página lleva anuncios no suma lecturas a la base. Ver docs/PLUS.md.

const crypto = require('node:crypto');
const { now, HttpError } = require('./util');
const { audit } = require('./audit');
const { getSetting } = require('./settings');
const UI = require('./uievents');

// Precios que se muestran (el cobro real lo define cada producto en Polar).
const PLANS = {
  monthly: { price: 'USD 1,50', per: 'mes', months: 1 },
  yearly: { price: 'USD 12', per: 'año', months: 12, note: 'equivale a USD 1 por mes' },
};
const GRACE_MS = 3 * 86400000;          // margen si el cobro de la renovación se demora
const SIGNATURE_TOLERANCE_S = 5 * 60;   // avisos con más de 5 minutos de diferencia se rechazan
const SETTING = 'billing.polar';
const TRIAL_SETTING = 'growth.plus_trial_days';
// Plus fundador: pago único, Plus para siempre (hasta esta fecha lejana).
const LIFETIME_UNTIL = '2999-12-31T00:00:00.000Z';

const cfgOf = (config) => config.polar || {};
const apiBase = (config) => (cfgOf(config).server === 'sandbox' ? 'https://sandbox-api.polar.sh/v1' : 'https://api.polar.sh/v1');
function configured(config) {
  const c = cfgOf(config);
  return !!(c.accessToken && c.webhookSecret && (c.productMonthly || c.productYearly));
}
// Qué planes se pueden contratar: en Polar cada plan es un producto con su propio id.
function productIds(config) {
  const c = cfgOf(config);
  return Object.fromEntries([['monthly', c.productMonthly], ['yearly', c.productYearly]].filter(([, id]) => id));
}
const isFounderProduct = (config, productId) => !!(cfgOf(config).productFounder && String(cfgOf(config).productFounder) === String(productId || ''));
const planOf = (config, productId) => Object.entries(productIds(config)).find(([, id]) => String(id) === String(productId))?.[0] || null;

// El pago se habilita con las claves y los términos del plan (con Polar) publicados.
async function available(db, config) {
  if (!configured(config)) return false;
  try { return (await getSetting(db, SETTING)) === true; } catch { return false; }
}

function isPlus(user) {
  return !!(user && user.plus_until && Date.parse(user.plus_until) > Date.now());
}

// ── Plus fundador (pago único) ──
// Se ofrece mientras haya producto en Polar, la fecha límite no pasó y quedan lugares.
async function founderOffer(db, config, user = null) {
  const until = String((await getSetting(db, 'growth.founder_until')) || '');
  const slots = Math.max(0, Math.floor(Number(await getSetting(db, 'growth.founder_slots')) || 0));
  const price = String((await getSetting(db, 'growth.founder_price')) || '');
  const open = /^\d{4}-\d{2}-\d{2}$/.test(until) && Date.now() < Date.parse(until + 'T00:00:00Z') + 86400000;
  const product = !!cfgOf(config).productFounder;
  let sold = 0; let owned = false;
  if (product && open) sold = Number((await db.get("SELECT COUNT(*) AS n FROM plus_purchases WHERE product = 'founder' AND status = 'paid'")).n || 0);
  if (user) owned = !!(await db.get("SELECT 1 FROM plus_purchases WHERE user_id = ? AND product = 'founder' AND status = 'paid' LIMIT 1", [user.id]));
  const left = Math.max(0, slots - sold);
  return { available: !!(product && open && left > 0 && (await available(db, config))), price, until: open ? until : null, slots, left, owned };
}
const isFounder = async (db, userId) => !!(userId && await db.get("SELECT 1 FROM plus_purchases WHERE user_id = ? AND product = 'founder' AND status = 'paid' LIMIT 1", [userId]));

const PORTAL_PATH = '/api/billing/plus/portal';
async function status(db, config, user) {
  const sub = user ? await db.get('SELECT plan, status, renews_at, ends_at, portal_url FROM subscriptions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1', [user.id]) : null;
  const ok = await available(db, config);
  const ids = ok ? productIds(config) : {};
  const days = await trialDays(db);
  const founder = await founderOffer(db, config, user);
  const paying = !!((sub && ['active', 'on_trial', 'past_due'].includes(sub.status)) || founder.owned);
  return {
    founder,
    available: ok,
    trial: { days, can_start: !!(user && days > 0 && canTrial(user, sub)), active: !!(user && isPlus(user) && user.plus_trial_at && !paying),
      used: !!(user && user.plus_trial_at), ends: user && user.plus_trial_at && !paying ? user.plus_until || null : null }, plans: { ...Object.fromEntries(Object.entries(PLANS).map(([k, p]) => [k, { ...p, available: ok && !!ids[k] }])),
      founder: { price: founder.price, per: 'pago único', available: founder.available, left: founder.left, slots: founder.slots, until: founder.until } },
    active: isPlus(user), until: user ? user.plus_until || null : null,
    subscription: sub ? { plan: sub.plan, status: sub.status, renews_at: sub.renews_at, ends_at: sub.ends_at } : null,
    manage_url: PORTAL_PATH,
  };
}

// ── Prueba gratis sin tarjeta (growth.plus_trial_days) ──
// Un toque y la cuenta queda Plus N días. Una vez por cuenta y nunca a quien ya pagó Plus. Al terminar
// vuelve sola al plan gratis: no hay nada que cancelar. Ver docs/PLUS.md.
async function trialDays(db) {
  const n = Number(await getSetting(db, TRIAL_SETTING));
  return Number.isInteger(n) && n > 0 ? Math.min(n, 60) : 0;
}
const canTrial = (user, sub) => !!(user && !user.plus_trial_at && !isPlus(user) && !sub);
async function startTrial(db, user) {
  if (!user) throw new HttpError(401, 'login_required', 'Entrá o creá una cuenta gratis para probar Plus.');
  const days = await trialDays(db);
  if (!days) throw new HttpError(404, 'trial_off', 'La prueba gratis no está disponible ahora.');
  if (isPlus(user)) throw new HttpError(409, 'already_active', 'Ya tenés Plus.');
  if (user.plus_trial_at) throw new HttpError(409, 'trial_used', 'Ya usaste tu prueba gratis de Plus.');
  if (await db.get('SELECT 1 FROM subscriptions WHERE user_id = ? LIMIT 1', [user.id])) throw new HttpError(409, 'trial_used', 'Ya usaste tu prueba gratis de Plus.');
  const at = now();
  const until = new Date(Date.parse(at) + days * 86400000).toISOString();
  // Una sola vez aunque lleguen dos toques juntos.
  const r = await db.run('UPDATE users SET plus_trial_at = ?, plus_until = ? WHERE id = ? AND plus_trial_at IS NULL AND (plus_until IS NULL OR plus_until < ?)',
    [at, until, user.id, at]);
  if (!r.changes) throw new HttpError(409, 'trial_used', 'Ya usaste tu prueba gratis de Plus.');
  await UI.bump(db, 'plus_trial_started').catch(() => {});
  await audit(db, { actorId: user.id, action: 'billing.trial', targetKind: 'user', targetId: user.id, details: { days, until } });
  return { ok: true, days, until };
}

const authHeaders = (config) => ({ Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${cfgOf(config).accessToken}` });

// Crea el checkout en Polar y devuelve su enlace.
async function checkout(db, config, user, plan = 'monthly', fetchImpl = fetch) {
  if (!user) throw new HttpError(401, 'login_required', 'Entrá o creá una cuenta gratis para hacerte Plus.');
  if (!(await available(db, config))) throw new HttpError(503, 'not_configured', 'El pago todavía no está disponible.');
  let product = productIds(config)[plan];
  if (plan === 'founder') {
    const offer = await founderOffer(db, config, user);
    if (offer.owned) throw new HttpError(409, 'already_active', 'Ya sos Plus fundador.');
    if (!offer.available) throw new HttpError(410, 'founder_closed', 'La oferta de fundador ya cerró. Podés seguir con el plan anual.');
    product = cfgOf(config).productFounder;
  }
  if (!product) throw new HttpError(400, 'invalid_plan');
  // Durante la prueba gratis se puede pasar a pago; con una suscripción vigente o siendo fundador, no.
  if (isPlus(user) && await db.get(`SELECT 1 FROM subscriptions WHERE user_id = ? AND status IN ('active','on_trial','past_due') LIMIT 1`, [user.id])) {
    throw new HttpError(409, 'already_active', 'Ya sos Plus.');
  }
  if (plan !== 'founder' && await isFounder(db, user.id)) throw new HttpError(409, 'already_active', 'Ya sos Plus fundador: tenés Plus para siempre.');
  const res = await fetchImpl(`${apiBase(config)}/checkouts/`, {
    method: 'POST', headers: authHeaders(config),
    body: JSON.stringify({ products: [product], external_customer_id: user.id, metadata: { user_id: user.id, plan },
      success_url: `${config.siteUrl}/es/plus?plus=ok` }),
  }).catch(() => null);
  const body = res ? await res.json().catch(() => ({})) : {};
  const url = res && res.ok && body.url;
  if (!url || !/^https:\/\//.test(url)) throw new HttpError(502, 'checkout_failed', 'No se pudo abrir el pago. Probá de nuevo en un rato.');
  await UI.bump(db, 'plus_checkout_created').catch(() => {});
  return { url };
}

// Portal de cliente de Polar (administrar o cancelar): se abre con una sesión de un solo uso.
async function portal(config, user, fetchImpl = fetch) {
  if (!user) throw new HttpError(401, 'login_required');
  if (!configured(config)) throw new HttpError(503, 'not_configured');
  const res = await fetchImpl(`${apiBase(config)}/customer-sessions/`, {
    method: 'POST', headers: authHeaders(config), body: JSON.stringify({ external_customer_id: user.id }),
  }).catch(() => null);
  const body = res ? await res.json().catch(() => ({})) : {};
  const url = res && res.ok && body.customer_portal_url;
  if (!url || !/^https:\/\//.test(url)) throw new HttpError(502, 'portal_failed', 'No se pudo abrir la administración del plan. Probá de nuevo en un rato.');
  return { url };
}

// Estado de Polar → el que guarda y muestra el sitio (active, on_trial, past_due, cancelled, expired).
function statusOf(sub) {
  const st = String(sub.status || '').toLowerCase();
  if (['active', 'trialing', 'past_due'].includes(st)) {
    if (sub.cancel_at_period_end || sub.ends_at) return 'cancelled';
    return st === 'trialing' ? 'on_trial' : st;
  }
  if (st === 'canceled') return 'cancelled';
  return st === 'incomplete' ? 'incomplete' : 'expired';   // incomplete_expired, unpaid
}

// Hasta cuándo queda Plus según la suscripción de Polar.
function untilFor(sub) {
  const st = statusOf(sub);
  const fut = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) && t > Date.now() ? t : null; };
  if (['active', 'on_trial', 'past_due'].includes(st)) {
    const base = Date.parse((st === 'on_trial' && sub.trial_end) || sub.current_period_end || '');
    return Number.isFinite(base) ? new Date(base + GRACE_MS).toISOString() : null;
  }
  // Cancelada: se respeta lo ya pagado, hasta el final del período (si ya terminó, se quita).
  if (st === 'cancelled') {
    if (sub.ended_at && !fut(sub.ended_at)) return null;
    const end = fut(sub.ends_at) || fut(sub.current_period_end);
    return end ? new Date(end).toISOString() : null;
  }
  return null;
}

// Claves posibles del secreto (Standard Webhooks): el «whsec_…» decodificado de base64, o sus bytes
// tal cual (secretos de Polar anteriores a septiembre de 2026).
function secretKeys(secret) {
  const s = String(secret || '');
  const keys = [Buffer.from(s, 'utf8')];
  const b64 = s.replace(/^whsec_/, '');
  if (/^[A-Za-z0-9+/]+=*$/.test(b64)) { const k = Buffer.from(b64, 'base64'); if (k.length >= 16) keys.unshift(k); }
  return keys;
}
function validSignature(secret, id, ts, buf, header) {
  const sigs = String(header || '').split(' ').map((p) => p.split(',')).filter(([v, s]) => v === 'v1' && s).map(([, s]) => Buffer.from(s, 'base64'));
  if (!sigs.length) return false;
  const signed = Buffer.concat([Buffer.from(`${id}.${ts}.`, 'utf8'), buf]);
  for (const key of secretKeys(secret)) {
    const expected = crypto.createHmac('sha256', key).update(signed).digest();
    if (sigs.some((s) => s.length === expected.length && crypto.timingSafeEqual(s, expected))) return true;
  }
  return false;
}

// Webhook de Polar (Standard Webhooks): firma HMAC-SHA256 de «id.timestamp.cuerpo».
async function handleWebhook(db, config, raw, headers) {
  const c = cfgOf(config);
  if (!configured(config)) throw new HttpError(503, 'not_configured');
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw || ''), 'utf8');
  const id = String(headers['webhook-id'] || '');
  const ts = String(headers['webhook-timestamp'] || '');
  if (!id || !/^\d{1,12}$/.test(ts) || Math.abs(Date.now() / 1000 - Number(ts)) > SIGNATURE_TOLERANCE_S) throw new HttpError(401, 'bad_signature');
  if (!validSignature(c.webhookSecret, id, ts, buf, headers['webhook-signature'])) throw new HttpError(401, 'bad_signature');
  let ev;
  try { ev = JSON.parse(buf.toString('utf8')); } catch { throw new HttpError(400, 'invalid_json'); }
  const kind = String(ev.type || '');
  const data = ev.data || {};
  if (/^order\.(paid|refunded)$/.test(kind) && data.id && isFounderProduct(config, data.product_id)) return founderOrder(db, id, kind, data);
  if (!/^subscription\./.test(kind) || !data.id) return { ok: true, ignored: kind || null };
  const plan = planOf(config, data.product_id);
  if (!plan) return { ok: true, ignored: 'other_product' };
  // Un mismo aviso (mismo id de entrega) se aplica una vez.
  const eventId = `polar:${id}`;
  if (await db.get('SELECT id FROM payment_events WHERE id = ?', [eventId])) return { ok: true, duplicate: true };
  const subId = `polar:${data.id}`;
  const prev = await db.get('SELECT user_id FROM subscriptions WHERE id = ?', [subId]);
  const claimed = (data.metadata || {}).user_id || (data.customer || {}).external_id;
  const owner = prev && prev.user_id ? prev.user_id : claimed;
  const user = owner ? await db.get('SELECT id FROM users WHERE id = ?', [String(owner)]) : null;
  const until = untilFor(data);
  const st = statusOf(data);
  const renews = ['active', 'on_trial', 'past_due'].includes(st) ? data.current_period_end || null : null;
  const ends = st === 'cancelled' ? data.ends_at || data.ended_at || data.current_period_end || null : null;
  await db.tx(async (t) => {
    await t.run(`INSERT INTO subscriptions (id, user_id, provider, plan, status, renews_at, ends_at, portal_url, updated_at) VALUES (?, ?, 'polar', ?, ?, ?, ?, NULL, ?)
      ON CONFLICT(id) DO UPDATE SET user_id = COALESCE(subscriptions.user_id, excluded.user_id), plan = excluded.plan, status = excluded.status,
        renews_at = excluded.renews_at, ends_at = excluded.ends_at, updated_at = excluded.updated_at`,
    [subId, user ? user.id : null, plan, st, renews, ends, now()]);
    // A quien es fundador ninguna suscripción vieja le quita el Plus para siempre.
    if (user) await t.run(`UPDATE users SET plus_until = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM plus_purchases p
      WHERE p.user_id = users.id AND p.product = 'founder' AND p.status = 'paid')`, [until, user.id]);
    await t.run('INSERT OR IGNORE INTO payment_events (id, provider, kind) VALUES (?, ?, ?)', [eventId, 'polar', kind]);
  });
  if (kind === 'subscription.created') {
    await UI.bump(db, 'plus_subscribed').catch(() => {});
    if (user && (await db.get('SELECT plus_trial_at FROM users WHERE id = ?', [user.id]))?.plus_trial_at) await UI.bump(db, 'plus_trial_subscribed').catch(() => {});
  }
  await audit(db, { actorId: null, action: 'billing.subscription', targetKind: 'user', targetId: user ? user.id : null,
    details: { source: kind, plan, status: st, until } });
  return { ok: true, user: !!user, until };
}

// Orden de pago único del producto fundador: pagada → Plus para siempre; reembolsada → se quita.
async function founderOrder(db, deliveryId, kind, data) {
  const eventId = `polar:${deliveryId}`;
  if (await db.get('SELECT id FROM payment_events WHERE id = ?', [eventId])) return { ok: true, duplicate: true };
  const orderId = `polar:order:${data.id}`;
  const prev = await db.get('SELECT user_id FROM plus_purchases WHERE id = ?', [orderId]);
  const claimed = (data.metadata || {}).user_id || (data.customer || {}).external_id;
  const owner = prev && prev.user_id ? prev.user_id : claimed;
  const user = owner ? await db.get('SELECT id FROM users WHERE id = ?', [String(owner)]) : null;
  const paid = kind === 'order.paid';
  const at = now();
  let fresh = false;
  await db.tx(async (t) => {
    const r = await t.run(`INSERT INTO plus_purchases (id, user_id, provider, product, status, created_at, updated_at) VALUES (?, ?, 'polar', 'founder', ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET user_id = COALESCE(plus_purchases.user_id, excluded.user_id), status = excluded.status, updated_at = excluded.updated_at`,
    [orderId, user ? user.id : null, paid ? 'paid' : 'refunded', at, at]);
    fresh = paid && !prev && r.changes > 0;
    if (user && paid) await t.run('UPDATE users SET plus_until = ? WHERE id = ?', [LIFETIME_UNTIL, user.id]);
    // Reembolso: vuelve al plan gratis salvo que tenga una suscripción vigente (sus avisos vuelven a fijar la fecha).
    if (user && !paid) await t.run(`UPDATE users SET plus_until = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM subscriptions s
      WHERE s.user_id = users.id AND s.status IN ('active','on_trial','past_due'))`, [at, user.id]);
    await t.run('INSERT OR IGNORE INTO payment_events (id, provider, kind) VALUES (?, ?, ?)', [eventId, 'polar', kind]);
  });
  if (fresh) await UI.bump(db, 'plus_founder_paid').catch(() => {});
  await audit(db, { actorId: null, action: 'billing.founder', targetKind: 'user', targetId: user ? user.id : null, details: { source: kind, order: data.id } });
  return { ok: true, user: !!user, founder: paid };
}

// ── Panel: suscriptores, compras y embudo de Plus (ver docs/PLUS.md) ──
// Lee tablas chicas (subscriptions, ui_events_daily) y cuenta usuarios Plus con un índice simple:
// unas pocas lecturas por apertura del panel.
const FUNNEL_KINDS = ['plus_page_view', 'plus_upsell_shown', 'plus_upsell_click', 'plus_upsell_dismiss', 'plus_taste_start', 'plus_taste_done',
  'plus_taste_click', 'plus_checkout_monthly', 'plus_checkout_yearly', 'plus_checkout_created', 'plus_subscribed',
  'plus_trial_started', 'plus_trial_signup', 'plus_trial_banner_shown', 'plus_trial_banner_click', 'plus_trial_subscribed',
  'plus_gift_shown', 'plus_gift_click', 'plus_gift_dismiss', 'plus_anon_shown', 'plus_anon_click', 'plus_trial_nudge_shown', 'plus_trial_nudge_click',
  'plus_checkout_founder', 'plus_founder_paid', 'plus_streak_lost_shown', 'plus_streak_lost_click', 'plus_streak_shield_used', 'plus_limit_shown', 'plus_limit_click', 'plus_limit_founder_click', 'plus_trial_offer_shown', 'plus_trial_offer_click', 'plus_trial_offer_dismiss',
  'plus_band_click', 'plus_rail_click'];
const MONTHLY_USD = { monthly: 1.5, yearly: 1 };   // ingreso mensual equivalente por plan (USD 12 / 12)
async function adminSummary(db, { from, to }) {
  const at = now();
  const active = await db.all(`SELECT s.plan, COUNT(DISTINCT s.user_id) AS n FROM subscriptions s JOIN users u ON u.id = s.user_id
    WHERE u.plus_until > ? AND s.status IN ('active','on_trial','past_due') GROUP BY s.plan`, [at]);
  const byPlan = { monthly: 0, yearly: 0 };
  for (const r of active) byPlan[r.plan] = Number(r.n || 0);
  const plusUsers = Number((await db.get('SELECT COUNT(*) AS n FROM users WHERE plus_until > ?', [at])).n || 0);
  const trials = await db.get(`SELECT SUM(CASE WHEN plus_until > ? THEN 1 ELSE 0 END) AS active, COUNT(*) AS total FROM users u
    WHERE plus_trial_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id)`, [at]);
  const founders = Number((await db.get("SELECT COUNT(*) AS n FROM plus_purchases WHERE product = 'founder' AND status = 'paid'")).n || 0);
  const cancelling = Number((await db.get(`SELECT COUNT(DISTINCT s.user_id) AS n FROM subscriptions s JOIN users u ON u.id = s.user_id
    WHERE u.plus_until > ? AND s.status = 'cancelled'`, [at])).n || 0);
  const subs = await db.all(`SELECT s.id, s.plan, s.status, s.renews_at, s.ends_at, s.created_at, s.updated_at, s.provider, u.id AS user_id, u.username, u.display_name, u.plus_until
    FROM subscriptions s LEFT JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC LIMIT 100`);
  const inPeriod = (t) => t && t >= from && t < to;
  const rows = await db.all(`SELECT day, kind, n FROM ui_events_daily WHERE day >= ? AND day < ? AND kind IN (${FUNNEL_KINDS.map(() => '?').join(',')}) ORDER BY day`,
    [from.slice(0, 10), to.slice(0, 10), ...FUNNEL_KINDS]);
  const totals = Object.fromEntries(FUNNEL_KINDS.map((k) => [k, 0]));
  const days = {};
  for (const r of rows) { totals[r.kind] += Number(r.n || 0); (days[r.day] = days[r.day] || {})[r.kind] = Number(r.n || 0); }
  return {
    subscribers: { total: byPlan.monthly + byPlan.yearly, monthly: byPlan.monthly, yearly: byPlan.yearly, founders, cancelling, plus_users: plusUsers,
      trial_active: Number(trials.active || 0), trial_total: Number(trials.total || 0),
      mrr_usd: Math.round((byPlan.monthly * MONTHLY_USD.monthly + byPlan.yearly * MONTHLY_USD.yearly) * 100) / 100 },
    period: { new_subscriptions: subs.filter((x) => inPeriod(x.created_at)).length,
      cancellations: subs.filter((x) => ['cancelled', 'expired'].includes(x.status) && inPeriod(x.updated_at)).length },
    purchases: subs.map((x) => ({ id: x.id, provider: x.provider, plan: x.plan, status: x.status, bought_at: x.created_at, updated_at: x.updated_at,
      renews_at: x.renews_at, ends_at: x.ends_at, user_id: x.user_id || null, username: x.username || null, name: x.display_name || null,
      plus_active: !!(x.plus_until && x.plus_until > at) })),
    funnel: totals,
    days: Object.entries(days).map(([day, k]) => ({ day, ...k })),
  };
}

// ── Comparación con la comunidad (Plus) ──
// alguien Plus las pide): leen las partidas de los últimos 30 días una vez, no en cada visita.
const BENCH_TTL = 24 * 3600000;
const BENCH_DAYS = 30;
const BENCH_WHERE = "g.finished_at IS NOT NULL AND g.mode NOT IN ('practice','duel','tournament') AND c.language_code = ?";

async function benchmarks(db, lang) {
  const rows = await db.all('SELECT * FROM community_benchmarks WHERE language_code = ? ORDER BY difficulty', [lang]);
  if (rows.length && Date.now() - Date.parse(rows[0].computed_at) < BENCH_TTL) return rows;
  const since = new Date(Date.now() - BENCH_DAYS * 86400000).toISOString();
  const agg = await db.all(`SELECT c.difficulty AS d, COUNT(*) AS n, SUM(CASE WHEN g.status = 'solved' THEN 1 ELSE 0 END) AS solved, AVG(g.hints_used) AS hints
    FROM games g JOIN clues c ON c.id = g.clue_id WHERE ${BENCH_WHERE} AND g.finished_at >= ? GROUP BY c.difficulty`, [lang, since]);
  const at = now();
  const out = [];
  for (const r of agg) {
    const sql = `SELECT g.duration_ms AS v FROM games g JOIN clues c ON c.id = g.clue_id WHERE ${BENCH_WHERE} AND g.finished_at >= ? AND c.difficulty = ? AND g.status = 'solved' AND g.duration_ms IS NOT NULL`;
    const n = (await db.get(`SELECT COUNT(*) AS n FROM (${sql})`, [lang, since, r.d])).n;
    const mid = n ? await db.all(`${sql} ORDER BY v LIMIT ? OFFSET ?`, [lang, since, r.d, n % 2 ? 1 : 2, Math.floor((n - 1) / 2)]) : [];
    const median = mid.length ? Math.round(mid.reduce((x, m) => x + Number(m.v), 0) / mid.length) : null;
    out.push({ language_code: lang, difficulty: r.d, games: r.n, solve_rate: r.n ? Math.round((r.solved / r.n) * 1000) / 10 : null,
      median_ms: median, avg_hints: r.hints === null ? null : Math.round(r.hints * 10) / 10, computed_at: at });
  }
  await db.tx(async (t) => {
    await t.run('DELETE FROM community_benchmarks WHERE language_code = ?', [lang]);
    for (const b of out) {
      await t.run('INSERT INTO community_benchmarks (language_code, difficulty, games, solve_rate, median_ms, avg_hints, computed_at) VALUES (?,?,?,?,?,?,?)',
        [b.language_code, b.difficulty, b.games, b.solve_rate, b.median_ms, b.avg_hints, b.computed_at]);
    }
  });
  return out;
}

// Tus números por dificultad (últimos 30 días) al lado de los de la comunidad.
async function comparison(db, user, lang = 'es') {
  const ids = (await db.all('SELECT id FROM players WHERE user_id = ?', [user.id])).map((r) => r.id);
  const community = await benchmarks(db, lang);
  const since = new Date(Date.now() - BENCH_DAYS * 86400000).toISOString();
  const mine = ids.length ? await db.all(`SELECT c.difficulty AS d, g.status, g.duration_ms, g.hints_used FROM games g JOIN clues c ON c.id = g.clue_id
    WHERE g.player_id IN (${ids.map(() => '?').join(',')}) AND ${BENCH_WHERE} AND g.finished_at >= ?`, [...ids, lang, since]) : [];
  const med = (a) => { if (!a.length) return null; const x = [...a].sort((p, q) => p - q); const m = Math.floor(x.length / 2); return Math.round(x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2); };
  const rows = [1, 2, 3, 4, 5].map((d) => {
    const list = mine.filter((r) => r.d === d);
    const solved = list.filter((r) => r.status === 'solved');
    const c = community.find((b) => b.difficulty === d) || null;
    return {
      difficulty: d,
      you: { games: list.length, solve_rate: list.length ? Math.round((solved.length / list.length) * 1000) / 10 : null,
        median_ms: med(solved.map((r) => r.duration_ms).filter((v) => v !== null)), avg_hints: list.length ? Math.round((list.reduce((x, r) => x + r.hints_used, 0) / list.length) * 10) / 10 : null },
      community: c ? { games: c.games, solve_rate: c.solve_rate, median_ms: c.median_ms, avg_hints: c.avg_hints } : null,
    };
  });
  return { days: BENCH_DAYS, computed_at: community.length ? community[0].computed_at : null, rows };
}

module.exports = { founderOffer, isFounder, LIFETIME_UNTIL, trialDays, startTrial, benchmarks, comparison, PLANS, configured, available, isPlus, status, checkout, portal, handleWebhook, untilFor, statusOf, SETTING, adminSummary, FUNNEL_KINDS };
