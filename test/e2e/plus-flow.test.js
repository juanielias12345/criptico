'use strict';

// Flujo de compra completo en un navegador real (PRs #41, #42 y #43 juntos):
// juega gratis → muro del límite diario con la oferta Fundador → «Quiero ser Fundador» sin cuenta →
// registro → pago de Polar sin otro clic → (sin pagar) prueba de Plus → la prueba vence → ventana con pago directo.
// Polar es falso: el servidor recibe un checkout y el navegador queda en una página de Polar simulada.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { chromium } = require('playwright-core');
const { makeEnv } = require('../helpers');
const { setSetting } = require('../../src/services/settings');

const PM = '11111111-1111-4111-8111-111111111111';
const PY = '22222222-2222-4222-8222-222222222222';
const PF = '33333333-3333-4333-8333-333333333333';
const CHECKOUT_URL = 'https://buy.polar.sh/polar_c_e2e';
const realFetch = globalThis.fetch;
const checkouts = [];

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  return ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']
    .find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
}

let env; let browser;
test.before(async () => {
  env = await makeEnv({ spanishOnly: true });
  env.config.polar = { accessToken: 'tok', productMonthly: PM, productYearly: PY, productFounder: PF, webhookSecret: 'whsec_' + Buffer.from('x'.repeat(24)).toString('base64'), server: 'production' };
  globalThis.fetch = (url, init = {}) => {
    if (!/polar\.sh/.test(String(url))) return realFetch(url, init);
    if (new URL(String(url)).pathname === '/v1/checkouts/') checkouts.push(JSON.parse(init.body));
    return Promise.resolve(new Response(JSON.stringify({ id: 'co', url: CHECKOUT_URL }), { status: 201, headers: { 'content-type': 'application/json' } }));
  };
  await setSetting(env.db, 'billing.polar', true, null);
  await setSetting(env.db, 'growth.free_daily_limit', 2, null);
  await setSetting(env.db, 'growth.founder_until', new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), null);
  await setSetting(env.db, 'growth.founder_slots', 100, null);
  const exe = findChromium();
  browser = await chromium.launch(exe ? { executablePath: exe } : {});
});
test.after(async () => { globalThis.fetch = realFetch; if (browser) await browser.close(); if (env) await env.close(); });

test('muro → Fundador sin cuenta → registro → pago; prueba vencida → ventana con pago directo', async () => {
  const ctx = await browser.newContext({ locale: 'es-AR' });
  await ctx.route('https://buy.polar.sh/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Polar</h1>' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // 1. Juega gratis hasta el límite (2) y en el tercero aparece el muro de venta.
  for (let i = 0; i < 3; i++) {
    await page.goto(env.base + '/es/jugar');
    await page.locator('#clue-text, #free-limit-count').first().waitFor();
  }
  await page.locator('#free-limit-count').waitFor();
  assert.match(await page.textContent('#free-limit-count'), /Usaste 2 de 2/);
  assert.match(await page.textContent('.free-limit-offer'), /solo 100 lugares/);
  assert.match(await page.textContent('#free-limit-cta'), /Creá tu cuenta y probalo 7 días gratis/);

  // 2. «Quiero ser Fundador» sin cuenta → registro con el texto del pago, sin el regalo de la prueba.
  await page.click('#free-limit-founder');
  await page.waitForURL(/\/es\/cuenta\?plan=founder/);
  assert.match(await page.textContent('#account-via'), /seguís directo al pago del plan Fundador/);
  assert.equal(await page.locator('.plus-signup-gift').count(), 0);

  // 3. Crear la cuenta abre el pago de Polar del plan Fundador sin otro clic.
  const form = page.locator('#register-form');
  await form.locator('input[name=username]').fill('fundadora_e2e');
  await form.locator('input[name=password]').fill('Contraseña-segura-123');
  await form.locator('input[name=accept]').check();
  await form.locator('button[type=submit]').click();
  await page.waitForURL(CHECKOUT_URL);
  assert.equal(checkouts.length, 1);
  assert.deepEqual(checkouts[0].products, [PF]);
  assert.equal(checkouts[0].metadata.plan, 'founder');

  // 4. No pagó, pero la cuenta nueva trae la prueba: se la da por vencida hace 1 día.
  const u = await env.db.get("SELECT id, plus_trial_at FROM users WHERE username = 'fundadora_e2e'");
  assert.ok(u.plus_trial_at, 'la cuenta nueva incluye la prueba de Plus');
  await env.db.run('UPDATE users SET plus_until = ? WHERE id = ?', [new Date(Date.now() - 86400000).toISOString(), u.id]);

  // 5. Al volver: ventana de fin de prueba con el mismo texto de lugares y pago directo.
  await page.goto(env.base + '/es/diario');
  await page.locator('#trial-offer').waitFor();
  assert.match(await page.textContent('#trial-offer-title'), /Tu prueba de Plus terminó/);
  assert.match(await page.textContent('#trial-offer'), /solo 100 lugares/);
  await page.click('#trial-offer-founder');
  await page.waitForURL(CHECKOUT_URL);
  assert.equal(checkouts.length, 2);
  assert.deepEqual(checkouts[1].products, [PF]);

  // 6. Una sola vez por día: al volver, la barra fina en lugar de la ventana.
  await page.goto(env.base + '/es/diario');
  await page.locator('#plus-trial-bar').waitFor();
  assert.equal(await page.locator('#trial-offer').count(), 0);

  // 7. Con sesión abierta, un enlace viejo a /es/cuenta?plan=founder va directo al pago.
  await page.goto(env.base + '/es/cuenta?plan=founder');
  await page.waitForURL(CHECKOUT_URL);
  assert.equal(checkouts.length, 3);

  assert.deepEqual(errors, []);
  await ctx.close();
});
