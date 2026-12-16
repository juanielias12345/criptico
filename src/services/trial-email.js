'use strict';

// Correo «Tu prueba de Plus terminó» (docs/EMAIL.md). Lo manda la tarea programada trial_end_email
// a cada cuenta con correo cuya prueba gratis de Plus venció sin pagar, una sola vez por cuenta.
// Cada correo trae un enlace de baja (users.email_optout_at): con baja no se manda nada más.

const crypto = require('node:crypto');
const { now } = require('./util');
const { getSetting } = require('./settings');
const { logError } = require('./audit');
const mailer = require('./mailer');
const UI = require('./uievents');

const WINDOW_DAYS = 14;   // pruebas que vencieron hace más tiempo no reciben el correo
const BATCH = 40;         // correos por vuelta (Gmail permite ~500 por día)

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDay = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'long', timeZone: 'UTC' });

function secretOf(config) {
  return String((config && (config.ipHashSalt || config.cronSecret)) || 'criptico-dev-secret');
}
function unsubscribeToken(config, userId) {
  return crypto.createHmac('sha256', secretOf(config)).update('unsub:' + userId).digest('base64url').slice(0, 32);
}
function validToken(config, userId, token) {
  const want = Buffer.from(unsubscribeToken(config, userId));
  const got = Buffer.from(String(token || ''));
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
function unsubscribeUrl(config, userId) {
  return `${config.siteUrl}/es/correos/baja?u=${encodeURIComponent(userId)}&t=${unsubscribeToken(config, userId)}`;
}

async function unsubscribe(db, config, userId, token) {
  if (!userId || !validToken(config, userId, token)) return false;
  await db.run('UPDATE users SET email_optout_at = COALESCE(email_optout_at, ?) WHERE id = ?', [now(), String(userId)]);
  return true;
}

// Texto del correo. `offer` = { founder: founderOffer(...), limit, monthly, yearly }.
function compose(config, user, offer) {
  const name = user.display_name || user.username;
  const utm = 'utm_source=email&utm_medium=email&utm_campaign=trial_end';
  const link = `${config.siteUrl}/es/plus?${utm}#plus-plans`;
  const unsub = unsubscribeUrl(config, user.id);
  const f = offer.founder;
  const founder = !!(f && f.available);
  const lost = offer.limit > 0
    ? `Desde hoy volvés al plan gratis: ${offer.limit} crípticos por día en juego libre y sin los 10 crípticos Plus diarios.`
    : 'Desde hoy volvés al plan gratis, sin los 10 crípticos Plus diarios.';
  const subject = founder ? 'Tu prueba de Plus terminó: quedate con Plus para siempre' : 'Tu prueba de Plus terminó';
  const pitch = founder
    ? `Si querés seguir como estabas, la oferta Fundador te deja Plus para siempre con un solo pago de ${f.price}, sin renovaciones ni cobros futuros. ${f.left < f.slots ? `Quedan ${f.left} de ${f.slots} lugares` : `Son solo ${f.slots} lugares`}, hasta el ${fmtDay(f.until)}.`
    : `Si querés seguir como estabas, Plus cuesta ${offer.monthly} por mes o ${offer.yearly} por año.`;
  const cta = founder ? 'Quedarme con Plus para siempre' : 'Volver a Plus';
  const alt = founder ? `¿Preferís pagar de a poco? También está Plus por ${offer.monthly} por mes o ${offer.yearly} por año.` : '';
  const text = [
    `Hola, ${name}:`, '',
    'Tus días de Plus gratis terminaron. Gracias por probarlo.', lost, '',
    pitch, '', `${cta}: ${link}`, ...(alt ? ['', alt] : []), '',
    'Nos vemos en el próximo críptico.', 'Play Crípticos', '', '—',
    `Te escribimos porque probaste Plus con tu cuenta «${user.username}». Para no recibir más correos: ${unsub}`,
  ].join('\n');
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f6f1e7;font-family:Arial,Helvetica,sans-serif;color:#1d1a16">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fffdf8;border-radius:12px;padding:28px">
<tr><td style="font-size:14px;color:#d1432b;font-weight:bold;letter-spacing:.04em">PLAY CRÍPTICOS · PLUS</td></tr>
<tr><td style="padding-top:12px;font-size:22px;font-weight:bold;line-height:1.3">${esc(subject)}</td></tr>
<tr><td style="padding-top:16px;font-size:16px;line-height:1.55">
<p style="margin:0 0 12px">Hola, ${esc(name)}:</p>
<p style="margin:0 0 12px">Tus días de Plus gratis terminaron. Gracias por probarlo. ${esc(lost)}</p>
<p style="margin:0 0 20px">${esc(pitch)}</p>
<p style="margin:0 0 20px"><a href="${esc(link)}" style="display:inline-block;background:#d1432b;color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">${esc(cta)} →</a></p>
${alt ? `<p style="margin:0 0 12px;font-size:14px;color:#5b544b">${esc(alt)}</p>` : ''}
<p style="margin:0">Nos vemos en el próximo críptico.<br>Play Crípticos</p>
</td></tr>
<tr><td style="padding-top:24px;font-size:12px;color:#8a8279;line-height:1.5">Te escribimos porque probaste Plus con tu cuenta «${esc(user.username)}». <a href="${esc(unsub)}" style="color:#8a8279">No quiero recibir más correos</a>.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html, headers: { 'List-Unsubscribe': `<${unsub}>` } };
}

// Cuentas cuya prueba venció (sin pagar) en los últimos WINDOW_DAYS días y que todavía no recibieron el correo.
async function due(db, at = now(), limit = BATCH) {
  const from = new Date(Date.parse(at) - WINDOW_DAYS * 86400000).toISOString();
  return db.all(`SELECT u.id, u.username, u.display_name, u.email FROM users u
    WHERE u.plus_trial_at IS NOT NULL AND u.trial_end_email_at IS NULL AND u.email_optout_at IS NULL
      AND u.email IS NOT NULL AND u.email <> '' AND u.disabled = 0 AND u.deleted_at IS NULL
      AND u.plus_until IS NOT NULL AND u.plus_until <= ? AND u.plus_until > ?
      AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id AND s.status IN ('active','on_trial','past_due'))
      AND NOT EXISTS (SELECT 1 FROM plus_purchases p WHERE p.user_id = u.id AND p.status = 'paid')
    ORDER BY u.plus_until LIMIT ?`, [at, from, limit]);
}

async function sendDue(db, config) {
  if (!(await getSetting(db, 'growth.trial_end_email'))) return { skipped: 'off' };
  if (!mailer.configured(config.mail)) return { skipped: 'no_mail_provider' };
  const users = await due(db);
  if (!users.length) return { sent: 0 };
  const PLUS = require('./plus');
  const offer = {
    founder: await PLUS.founderOffer(db, config).catch(() => null),
    limit: Number(await getSetting(db, 'growth.free_daily_limit')) || 0,
    monthly: PLUS.PLANS.monthly.price, yearly: PLUS.PLANS.yearly.price,
  };
  let sent = 0; const failed = [];
  for (const u of users) {
    // Se marca antes de enviar: dos vueltas a la vez nunca mandan dos correos a la misma cuenta.
    const claim = await db.run('UPDATE users SET trial_end_email_at = ? WHERE id = ? AND trial_end_email_at IS NULL', [now(), u.id]);
    if (!claim.changes) continue;
    try {
      await mailer.send(config.mail, { to: u.email, ...compose(config, u, offer) });
      sent++;
      await UI.bump(db, 'plus_trial_email_sent').catch(() => {});
    } catch (e) {
      await db.run('UPDATE users SET trial_end_email_at = NULL WHERE id = ?', [u.id]);
      failed.push(String(e.message).slice(0, 120));
      await logError(db, 'mail:trial_end', e).catch(() => {});
      if (failed.length >= 3) break;   // proveedor caído o credenciales malas: se reintenta en la próxima vuelta
    }
  }
  if (failed.length && !sent) throw new Error('trial_end_email: ' + failed[0]);
  return { sent, failed: failed.length };
}

module.exports = { sendDue, due, compose, unsubscribe, unsubscribeToken, unsubscribeUrl };
