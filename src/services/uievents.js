'use strict';

// Contadores diarios de la interfaz para medir invitaciones y siguientes pasos
// (docs/CRECIMIENTO-PRODUCTO.md). Solo día, tipo y cantidad: sin identificadores.

const { now } = require('./util');

// Tipos que acepta el navegador. Los del servidor (signup_*) los suma la ruta de registro.
const CLIENT_KINDS = new Set([
  'prefs_auto',              // «Jugar» empezó con la sugerencia del navegador, sin diálogo
  'signup_prompt_shown', 'signup_prompt_click', 'signup_prompt_dismiss',
  'daily_nudge_shown', 'daily_nudge_click',
  'daily_next_shown',        // al terminar el diario: cuándo llega el próximo
  'next_after_solve',        // «Otro críptico» después de resolver o revelar
  // Compartir el resultado al terminar (bloque destacado y botón de WhatsApp)
  'share_daily', 'share_clue', 'share_whatsapp', 'share_duel_click',
  // Plus (docs/PLUS.md): invitación al resolver, prueba gratis del día y botones de pago
  'plus_upsell_shown', 'plus_upsell_click', 'plus_upsell_dismiss',
  'plus_taste_start', 'plus_taste_done', 'plus_taste_click',
  'plus_page_view', 'plus_checkout_monthly', 'plus_checkout_yearly',
  // Plus a la vista: franja del inicio y recuadro de /jugar
  'plus_band_click', 'plus_rail_click',
  // Prueba gratis de 7 días: aviso de que termina o terminó (barra superior)
  'plus_trial_banner_shown', 'plus_trial_banner_click',
  // Regalo para cuentas que nunca probaron Plus, invitación sin cuenta al terminar el diario
  // y recordatorio durante la prueba de que hay 10 crípticos Plus esperando.
  'plus_gift_shown', 'plus_gift_click', 'plus_gift_dismiss',
  'plus_anon_shown', 'plus_anon_click',
  'plus_trial_nudge_shown', 'plus_trial_nudge_click',
  // Plus fundador (pago único) y aviso de racha perdida (protección de racha de Plus)
  'plus_checkout_founder', 'plus_streak_lost_shown', 'plus_streak_lost_click',
  // Límite diario del juego gratis (growth.free_daily_limit): aviso «Con Plus jugás ilimitado» y su botón
  'plus_limit_shown', 'plus_limit_click', 'plus_limit_founder_click', 'plus_trial_offer_shown', 'plus_trial_offer_click', 'plus_trial_offer_dismiss',
]);
const SERVER_KINDS = /^(signup_(completed|completed_post_solve|error_[a-z_]{2,30})|plus_checkout_created|plus_subscribed|plus_trial_started|plus_trial_signup|plus_trial_subscribed|plus_founder_paid|plus_streak_shield_used|plus_trial_email_sent)$/;

async function bump(db, kind, at = now()) {
  if (!CLIENT_KINDS.has(kind) && !SERVER_KINDS.test(kind)) return false;
  await db.run(`INSERT INTO ui_events_daily(day, kind, n) VALUES (?,?,1)
    ON CONFLICT(day, kind) DO UPDATE SET n = n + 1`, [at.slice(0, 10), kind]);
  return true;
}

async function totals(db, from, to) {
  const rows = await db.all('SELECT kind, SUM(n) AS n FROM ui_events_daily WHERE day >= ? AND day < ? GROUP BY kind', [from.slice(0, 10), to.slice(0, 10)]);
  return Object.fromEntries(rows.map((r) => [r.kind, Number(r.n || 0)]));
}

module.exports = { bump, totals, CLIENT_KINDS };
