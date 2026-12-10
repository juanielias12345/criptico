'use strict';

// Límite diario del juego libre gratis (growth.free_daily_limit, docs/PLUS.md).
// Cuenta los crípticos distintos que el jugador (o todos los jugadores de su cuenta) empezó hoy
// en el modo libre, por día UTC. No cuentan el críptico del día, los Crípticos Plus del día,
// duelos, torneos ni un críptico abierto desde su enlace (modo «shared»). Reiniciar o volver a
// abrir un críptico ya contado tampoco suma. Plus (incluida la prueba gratis) y el equipo no
// tienen límite. 0 = sin límite.

const { getSetting } = require('./settings');
const { isPlus } = require('./plus');
const { HttpError } = require('./util');

const SETTING = 'growth.free_daily_limit';
// Modos que nunca cuentan (y que el límite nunca frena).
const EXEMPT_MODES = ['daily', 'plus_daily', 'duel', 'tournament', 'shared'];

async function limitOf(db) {
  const n = Number(await getSetting(db, SETTING));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

const exemptUser = (user) => !!(user && (isPlus(user) || user.role !== 'player'));
const dayStart = (at = new Date()) => at.toISOString().slice(0, 10) + 'T00:00:00.000Z';
const resetsAt = (at = new Date()) => new Date(Date.parse(dayStart(at)) + 86400000).toISOString();

// Una sola lectura acotada por el índice (player_id, started_at): solo las partidas de hoy.
async function usedToday(db, { playerId, userId }) {
  const since = dayStart();
  const marks = EXEMPT_MODES.map(() => '?').join(',');
  if (userId) {
    const r = await db.get(`SELECT COUNT(DISTINCT g.clue_id) AS n FROM games g
      WHERE g.player_id IN (SELECT id FROM players WHERE user_id = ?${playerId ? ' UNION SELECT ?' : ''})
        AND g.started_at >= ? AND g.daily_date IS NULL AND g.mode NOT IN (${marks})`,
    [userId, ...(playerId ? [playerId] : []), since, ...EXEMPT_MODES]);
    return Number(r.n || 0);
  }
  if (!playerId) return 0;
  const r = await db.get(`SELECT COUNT(DISTINCT clue_id) AS n FROM games
    WHERE player_id = ? AND started_at >= ? AND daily_date IS NULL AND mode NOT IN (${marks})`, [playerId, since, ...EXEMPT_MODES]);
  return Number(r.n || 0);
}

// Estado para quien está por empezar una partida libre. null = sin límite para esta persona o este modo.
async function state(db, { user, playerId, mode }) {
  if (EXEMPT_MODES.includes(mode) || exemptUser(user)) return null;
  const limit = await limitOf(db);
  if (!limit) return null;
  const used = await usedToday(db, { playerId, userId: user ? user.id : null });
  return { limit, used, left: Math.max(0, limit - used), resets_at: resetsAt() };
}

// Freno antes de empezar: al llegar al límite responde 402 free_limit con lo que necesita la pantalla.
// «Reiniciar» no pasa por acá: repite el mismo críptico y no suma.
async function guard(db, { user, playerId, mode }) {
  const st = await state(db, { user, playerId, mode });
  if (!st || st.left > 0) return st;
  const trialDays = await require('./plus').trialDays(db);
  const canTrial = !!(user && trialDays > 0 && !user.plus_trial_at
    && !(await db.get("SELECT 1 FROM subscriptions WHERE user_id = ? LIMIT 1", [user.id])));
  throw new HttpError(402, 'free_limit', `Jugaste tus ${st.limit} crípticos gratis de hoy.`, {
    ...st, account: !!user, trial_days: (!user || canTrial) ? trialDays : 0,
  });
}

module.exports = { SETTING, EXEMPT_MODES, limitOf, usedToday, state, guard, resetsAt };
