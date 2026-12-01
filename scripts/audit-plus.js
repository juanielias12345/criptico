'use strict';

// Auditoría liviana y de solo lectura del plan Plus (docs/PLUS.md): contadores diarios agregados,
// tráfico por país, cuentas y suscripciones. Imprime SOLO totales: ningún identificador ni dato
// personal. Lee tablas chicas (no recorre partidas). Uso: DATABASE_URL=… DATABASE_AUTH_TOKEN=…
// node scripts/audit-plus.js. AUDIT_FROM (AAAA-MM-DD) opcional, por defecto el 2026-11-11 (salida de Plus).

const { loadConfig } = require('../src/config');
const { openDb } = require('../src/db');

(async () => {
  const config = loadConfig();
  const db = openDb({ url: config.databaseUrl, authToken: config.databaseAuthToken });
  const FROM = (process.env.AUDIT_FROM || '2026-11-11').slice(0, 10);
  const nowIso = new Date().toISOString();
  console.log(`Auditoría de Plus · desde ${FROM} · ahora ${nowIso}`);

  const ev = await db.all('SELECT kind, SUM(n) AS n FROM ui_events_daily WHERE day >= ? GROUP BY kind ORDER BY kind', [FROM]);
  console.log('\n## Contadores de interfaz (total del período)');
  for (const r of ev) console.log(`  ${r.kind} | ${r.n}`);

  const byDay = await db.all(`SELECT day, kind, n FROM ui_events_daily WHERE day >= ? AND kind LIKE 'plus_%' ORDER BY day`, [FROM]);
  const days = {};
  for (const r of byDay) (days[r.day] = days[r.day] || {})[r.kind] = r.n;
  console.log('\n## Plus por día');
  for (const [d, k] of Object.entries(days)) console.log(`  ${d} | ${Object.entries(k).map(([a, b]) => a.replace('plus_', '') + '=' + b).join(' ')}`);

  const tr = await db.all('SELECT kind, SUM(n) AS n FROM traffic_daily WHERE day >= ? GROUP BY kind', [FROM]);
  console.log('\n## Tráfico del período');
  for (const r of tr) console.log(`  ${r.kind} | ${r.n}`);
  const ctry = await db.all(`SELECT country, SUM(n) AS n FROM traffic_daily WHERE day >= ? AND kind = 'new_visitor' GROUP BY country ORDER BY n DESC LIMIT 15`, [FROM]);
  console.log('\n## Navegadores nuevos por país (top 15)');
  for (const r of ctry) console.log(`  ${r.country || '?'} | ${r.n}`);
  const src = await db.all(`SELECT source, SUM(CASE WHEN kind = 'entry' THEN n ELSE 0 END) AS entries FROM traffic_sources_daily WHERE day >= ? GROUP BY source ORDER BY entries DESC LIMIT 12`, [FROM]).catch(() => []);
  console.log('\n## Entradas por origen (top 12)');
  for (const r of src) console.log(`  ${r.source || '(directo)'} | ${r.entries}`);

  const u = await db.get(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS nuevas,
      SUM(CASE WHEN last_active_at >= ? THEN 1 ELSE 0 END) AS activas7,
      SUM(CASE WHEN last_active_at >= ? THEN 1 ELSE 0 END) AS activas30,
      SUM(CASE WHEN plus_until > ? THEN 1 ELSE 0 END) AS plus
    FROM users WHERE role = 'player' AND deleted_at IS NULL`,
  [FROM, new Date(Date.now() - 7 * 864e5).toISOString(), new Date(Date.now() - 30 * 864e5).toISOString(), nowIso]);
  console.log('\n## Cuentas de jugadores');
  console.log(`  total ${u.total} | nuevas desde ${FROM}: ${u.nuevas} | activas 7 días: ${u.activas7} | activas 30 días: ${u.activas30} | Plus vigente: ${u.plus}`);

  const subs = await db.all('SELECT provider, plan, status, COUNT(*) AS n FROM subscriptions GROUP BY provider, plan, status');
  console.log('\n## Suscripciones (todas)');
  for (const r of subs) console.log(`  ${r.provider} | ${r.plan} | ${r.status} | ${r.n}`);

  const sets = await db.all(`SELECT key, value FROM settings WHERE key LIKE 'growth.%' OR key LIKE 'ads.%' OR key LIKE 'billing.%'`).catch(() => []);
  console.log('\n## Ajustes');
  for (const r of sets) console.log(`  ${r.key} = ${r.value}`);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
