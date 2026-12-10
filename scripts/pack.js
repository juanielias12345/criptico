'use strict';

// Paquetes de crípticos editoriales (data/packs/<nombre>/*.txt, ver docs/PAQUETES.md).
//
//   node scripts/pack.js check <nombre> [--show-ok]      valida sin base de datos
//   node scripts/pack.js run <nombre> [--review] [--dry-run]   carga en la base (DATABASE_URL)
//
// La GitHub Action «Cargar paquete de crípticos» corre `run` contra producción.

const pack = require('../src/services/pack');

const has = (f) => process.argv.includes('--' + f);

(async () => {
  const [cmd = 'check', name] = process.argv.slice(2);
  if (!name) { console.log('Paquetes:', pack.listPacks().join(', ') || 'ninguno'); return; }
  if (cmd === 'check') {
    const r = pack.checkPack(name);
    for (const e of r.error) console.log(`✗ ${e.where} ${e.answer || ''} «${e.clue || e.line}»\n    ${e.msgs.join('\n    ')}`);
    for (const w of r.warn) console.log(`? ${w.where} ${w.answer} «${w.clue}»\n    ${w.msgs.join('\n    ')}`);
    if (has('show-ok')) for (const c of r.ok) console.log(`✓ ${c.answer} D${c.difficulty} ${c.mechanism} «${c.clue_text}»`);
    const by = (k) => r.ok.reduce((m, c) => ((m[c[k]] = (m[c[k]] || 0) + 1), m), {});
    console.log(`\n${r.total} líneas: ${r.ok.length} sin dudas, ${r.warn.length} con dudas, ${r.error.length} con errores.`);
    console.log('Por dificultad:', JSON.stringify(by('difficulty')));
    console.log('Por mecanismo:', JSON.stringify(by('mechanism')));
    if (r.error.length || r.warn.length) process.exitCode = 1;
    return;
  }
  if (cmd === 'run') {
    const { loadConfig } = require('../src/config');
    const { openDb, migrate } = require('../src/db');
    const { seedReference } = require('../src/db/reference');
    const config = loadConfig();
    const db = openDb({ url: config.databaseUrl, authToken: config.databaseAuthToken });
    await migrate(db);
    await seedReference(db);
    const r = await pack.runPack(db, { name, publish: !has('review'), dryRun: has('dry-run'), log: (m) => console.log(m) });
    console.log(JSON.stringify(r, null, 2));
    return;
  }
  console.error('Comando desconocido:', cmd);
  process.exitCode = 2;
})().catch((e) => { console.error(e); process.exit(1); });
