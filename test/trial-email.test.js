'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeEnv, client } = require('./helpers');
const TE = require('../src/services/trial-email');
const { runJob } = require('../src/services/jobs');
const { setSetting } = require('../src/services/settings');
const { mailConfig, configured } = require('../src/services/mailer');

let env; const outbox = [];
const days = (n) => new Date(Date.now() + n * 86400000).toISOString();

test.before(async () => { env = await makeEnv({ spanishOnly: true }); });
test.after(async () => { await env.close(); });

async function account(name, { email = `${name}@example.com`, trialEnded = -1 } = {}) {
  const c = client(env.base);
  const r = await c.post('/api/auth/register', { username: name, password: 'Contraseña-segura-123', email, accept: true });
  assert.equal(r.status, 201, r.text);
  if (trialEnded != null) await env.db.run('UPDATE users SET plus_trial_at = ?, plus_until = ? WHERE id = ?', [days(trialEnded - 7), days(trialEnded), r.json.user.id]);
  return r.json.user;
}

test('mailConfig: Gmail SMTP por defecto, Resend si hay clave, nada sin claves', () => {
  assert.equal(configured(mailConfig({})), false);
  const g = mailConfig({ SMTP_USER: 'playcripticos@gmail.com', SMTP_PASS: 'abcd efgh ijkl mnop' });
  assert.equal(g.provider, 'smtp'); assert.equal(g.smtp.host, 'smtp.gmail.com'); assert.equal(g.smtp.port, 465);
  assert.equal(g.smtp.pass, 'abcdefghijklmnop'); assert.equal(g.from, 'Play Crípticos <playcripticos@gmail.com>');
  const rs = mailConfig({ RESEND_API_KEY: 're_x', MAIL_FROM: 'Play Crípticos <hola@playcripticos.com>' });
  assert.equal(rs.provider, 'resend'); assert.ok(configured(rs));
});

test('sin proveedor de correo la tarea no hace nada', async () => {
  env.config.mail = mailConfig({});
  const r = await runJob(env.db, 'trial_end_email', { config: env.config });
  assert.equal(r.status, 'success'); assert.deepEqual(r.output, { skipped: 'no_mail_provider' });
});

test('manda un solo correo por prueba vencida, con oferta, UTM y baja', async () => {
  env.config.mail = { provider: 'smtp', from: 'Play Crípticos <playcripticos@gmail.com>', transport: async (m) => { outbox.push(m); return { id: 'x' }; } };
  const ended = await account('vencida');
  await account('sincorreo', { email: null });
  await account('activa', { trialEnded: 3 });            // la prueba sigue
  await account('vieja', { trialEnded: -30 });           // venció hace mucho
  await account('nuncaprobo', { trialEnded: null });
  const paid = await account('pago');
  await env.db.run("INSERT INTO plus_purchases(id, user_id, provider, product, status) VALUES ('polar:1', ?, 'polar', 'founder', 'paid')", [paid.id]);
  const optout = await account('baja');
  await env.db.run('UPDATE users SET email_optout_at = ? WHERE id = ?', [days(-1), optout.id]);
  // Las cuentas nuevas reciben la prueba al registrarse: se limpian para que solo cuenten las de arriba.
  await env.db.run("UPDATE users SET plus_trial_at = NULL, plus_until = NULL WHERE username IN ('sincorreo','nuncaprobo')");

  const r = await TE.sendDue(env.db, env.config);
  assert.deepEqual(r, { sent: 1, failed: 0 });
  assert.equal(outbox.length, 1);
  const m = outbox[0];
  assert.equal(m.to, 'vencida@example.com');
  assert.match(m.subject, /Tu prueba de Plus terminó/);
  assert.match(m.text, /utm_campaign=trial_end/);
  assert.match(m.html, /\/es\/plus\?utm_source=email/);
  assert.match(m.headers['List-Unsubscribe'], /\/es\/correos\/baja\?u=/);
  assert.doesNotMatch(m.text + m.html, /Argentin|rioplatense/i);
  assert.ok((await env.db.get('SELECT trial_end_email_at FROM users WHERE id = ?', [ended.id])).trial_end_email_at);

  // Segunda vuelta: nada nuevo.
  assert.deepEqual(await TE.sendDue(env.db, env.config), { sent: 0 });
  assert.equal(outbox.length, 1);
  const n = await env.db.get("SELECT n FROM ui_events_daily WHERE kind = 'plus_trial_email_sent'");
  assert.equal(n.n, 1);
});

test('si el envío falla se reintenta en la próxima vuelta', async () => {
  const u = await account('reintento');
  env.config.mail = { provider: 'smtp', from: 'x <a@b.c>', transport: async () => { throw new Error('smtp caído'); } };
  const r = await runJob(env.db, 'trial_end_email', { config: env.config });
  assert.equal(r.status, 'failed');
  assert.equal((await env.db.get('SELECT trial_end_email_at FROM users WHERE id = ?', [u.id])).trial_end_email_at, null);
  env.config.mail = { provider: 'smtp', from: 'x <a@b.c>', transport: async (m) => { outbox.push(m); } };
  await env.db.run("UPDATE jobs SET lease_until = NULL WHERE name = 'trial_end_email'");
  assert.equal((await TE.sendDue(env.db, env.config)).sent, 1);
});

test('el interruptor growth.trial_end_email lo apaga', async () => {
  await account('apagado');
  await setSetting(env.db, 'growth.trial_end_email', false);
  assert.deepEqual(await TE.sendDue(env.db, env.config), { skipped: 'off' });
  await setSetting(env.db, 'growth.trial_end_email', true);
});

test('el enlace de baja firmado deja de mandar correos; uno falso no', async () => {
  const u = await account('desuscribe');
  const c = client(env.base);
  const bad = await c.get(`/es/correos/baja?u=${u.id}&t=falso`);
  assert.equal(bad.status, 400);
  const url = new URL(TE.unsubscribeUrl(env.config, u.id));
  const ok = await c.get(url.pathname + url.search);
  assert.equal(ok.status, 200); assert.match(ok.text, /no te escribimos más/);
  assert.ok((await env.db.get('SELECT email_optout_at FROM users WHERE id = ?', [u.id])).email_optout_at);
  const before = outbox.length;
  await TE.sendDue(env.db, env.config);
  assert.ok(!outbox.slice(before).some((m) => m.to === 'desuscribe@example.com'));
});
