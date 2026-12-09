'use strict';

// Carga de paquetes de crípticos editoriales (ver docs/PAQUETES.md).
//
// Un paquete es una carpeta de data/packs/<nombre>/ con archivos .txt en la
// notación de src/lib/pack/compile.js. La carga:
//   1. compila cada línea al árbol del juego de palabras;
//   2. la pasa por el mismo validador que el banco (letras, enumeración,
//      indicadores, abreviaturas, definición en un extremo, palabras sin función);
//   3. descarta duplicados con las mismas reglas del banco (juego de palabras,
//      huella, pista parecida, topes por respuesta y por mecanismo);
//   4. guarda cada dificultad en un lote atómico y lo verifica releyendo la base;
//   5. separa una muestra para la auditoría humana.
// Es idempotente: volver a cargar el mismo paquete no duplica nada.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const N = require('../lib/normalize');
const { compileText } = require('../lib/pack/compile');
const { buildClue, CLUE_COLUMNS, slugBase, variantPhonetics } = require('./clues');
const { jaccard } = require('./dedupe');
const { getSetting } = require('./settings');
const { uuid, now, parseJson } = require('./util');
const bank = require('./bank');

const ROOT = path.join(__dirname, '..', '..', 'data', 'packs');
const STOP = new Set(['EL', 'LA', 'LOS', 'LAS', 'UN', 'UNA', 'DE', 'DEL', 'EN', 'Y', 'QUE', 'CON', 'POR', 'PARA', 'A', 'AL', 'ES', 'SE', 'LO']);
const contentWords = (text) => new Set(N.words(N.stripEnumeration(text), 'es').filter((w) => !STOP.has(w)));
const chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };

function listPacks() {
  if (!fs.existsSync(ROOT)) return [];
  return fs.readdirSync(ROOT).filter((d) => fs.statSync(path.join(ROOT, d)).isDirectory());
}

function readPack(name) {
  const dir = path.join(ROOT, name);
  if (!/^[a-z0-9-]+$/.test(name) || !fs.existsSync(dir)) throw new Error(`No existe el paquete ${name}`);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.txt')).sort();
  const items = [];
  for (const f of files) items.push(...compileText(fs.readFileSync(path.join(dir, f), 'utf8'), { file: f }));
  return items;
}

// Valida sin base de datos: sirve para revisar el paquete antes de subirlo.
function checkPack(name, { phonetics } = {}) {
  const { validateClue } = require('../lib/validator');
  const items = readPack(name);
  const out = { total: items.length, ok: [], warn: [], error: [] };
  const seen = new Set();
  for (const c of items) {
    if (c.error) { out.error.push({ where: c.where, line: c.line, msgs: [c.error] }); continue; }
    const rep = validateClue(c, { phonetics });
    const errs = rep.checks.filter((x) => x.level === 'error').map((x) => x.msg);
    const warns = rep.checks.filter((x) => x.level === 'warning').map((x) => x.msg);
    if (seen.has(c.dedup_key)) errs.push('Repetido dentro del paquete.');
    seen.add(c.dedup_key);
    if (errs.length) out.error.push({ where: c.where, clue: c.clue_text, answer: c.answer, msgs: errs });
    else if (warns.length) out.warn.push({ where: c.where, clue: c.clue_text, answer: c.answer, msgs: warns });
    else out.ok.push(c);
  }
  return out;
}

function insertStatement(row) {
  const cols = CLUE_COLUMNS.filter((c) => row[c] !== undefined);
  return { sql: `INSERT INTO clues(${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, args: cols.map((c) => row[c]) };
}

// Carga un paquete. `publish`: lo que pasa todos los controles se publica; si no, queda en revisión.
async function runPack(db, { name, publish = true, dryRun = false, log = () => {} }) {
  const version = `pack-${name}`;
  const items = readPack(name);
  const phonetics = await variantPhonetics(db, 'es');
  const perAnswer = await getSetting(db, 'bank.max_clues_per_answer');
  const perMechanism = await getSetting(db, 'bank.max_per_answer_mechanism');
  const threshold = await getSetting(db, 'publishing.semantic_duplicate_threshold');
  const auditRate = Math.max(0.1, Number(await getSetting(db, 'bank.audit_rate')) || 0);
  const auditMin = await getSetting(db, 'bank.audit_min');
  const reasons = {}; const bump = (k) => { reasons[k] = (reasons[k] || 0) + 1; };
  const counts = { lines: items.length, rejected: 0, duplicates: 0, published: 0, pending: 0 };

  // validar
  const built = [];
  for (const c of items) {
    if (c.error) { counts.rejected++; bump('compile'); continue; }
    const { row, report } = await buildClue(db, c, { phonetics });
    if (row.validation_errors) {
      counts.rejected++;
      for (const ch of report.checks.filter((x) => x.level === 'error')) bump(ch.code);
      continue;
    }
    built.push({ c, row, report });
  }

  // duplicados contra la base y dentro del paquete
  const keys = [...new Set(built.map((b) => b.row.answer_key))];
  const byAnswer = new Map();
  for (const part of chunk(keys, 150)) {
    const found = await db.all(`SELECT answer_key, mechanism, clue_text, dedup_key, fingerprint FROM clues
      WHERE language_code = 'es' AND answer_key IN (${part.map(() => '?').join(',')})`, part);
    for (const f of found) { if (!byAnswer.has(f.answer_key)) byAnswer.set(f.answer_key, []); byAnswer.get(f.answer_key).push(f); }
  }
  const accepted = []; const seenDk = new Set(); const seenFp = new Set();
  for (const b of built) {
    const { c, row, report } = b;
    const prior = byAnswer.get(row.answer_key) || [];
    const all = [...prior, ...accepted.filter((a) => a.row.answer_key === row.answer_key).map((a) => a.row)];
    const words = contentWords(row.clue_text);
    let dup = null;
    if (seenDk.has(c.dedup_key) || all.some((p) => p.dedup_key === c.dedup_key)) dup = 'dup_wordplay';
    else if (seenFp.has(row.fingerprint) || all.some((p) => p.fingerprint === row.fingerprint)) dup = 'dup_exact';
    else if (all.some((p) => jaccard(words, contentWords(p.clue_text)) >= threshold)) dup = 'dup_semantic';
    else if (all.length >= perAnswer) dup = 'answer_overused';
    else if (all.filter((p) => p.mechanism === row.mechanism).length >= perMechanism) dup = 'mechanism_overused';
    if (dup) { counts.duplicates++; bump(dup); continue; }
    seenDk.add(c.dedup_key); seenFp.add(row.fingerprint);
    const strict = report.warnings === 0;
    if (!strict) for (const w of report.checks.filter((x) => x.level === 'warning')) bump('warn:' + w.code);
    const status = strict && publish ? 'published' : 'review';
    const checks = parseJson(row.validation, { checks: [] });
    checks.checks.push({ level: 'ok', code: 'editorial_pack', msg: `Escrito y revisado por el equipo editorial (paquete ${name}).` });
    accepted.push({
      c,
      row: {
        ...row, validation: JSON.stringify(checks), origin: 'generated', status, author_name: null, attribution: null, rights_status: 'original',
        mechanisms_secondary: JSON.stringify(c.mechanisms_secondary || []), hints: JSON.stringify(c.hints || []), answer_length: row.answer_key.length,
        dedup_key: c.dedup_key, generator_version: version, evidence: JSON.stringify([]), difficulty: c.difficulty,
        published_at: status === 'published' ? now() : null,
      },
    });
  }
  counts.published = accepted.filter((a) => a.row.status === 'published').length;
  counts.pending = accepted.length - counts.published;
  const byDifficulty = {};
  for (const a of accepted) byDifficulty[a.row.difficulty] = (byDifficulty[a.row.difficulty] || 0) + 1;
  const byMechanism = {};
  for (const a of accepted) byMechanism[a.row.mechanism] = (byMechanism[a.row.mechanism] || 0) + 1;
  if (dryRun) return { ...counts, reasons, byDifficulty, byMechanism, dryRun: true };

  // un lote por dificultad, escrito de forma atómica en tramos
  const runId = uuid();
  const batches = [];
  for (const d of [1, 2, 3, 4, 5]) {
    const mine = accepted.filter((a) => a.row.difficulty === d);
    if (!mine.length) continue;
    const seq = ((await db.get('SELECT MAX(seq) AS m FROM generation_batches WHERE language_code = ? AND difficulty = ? AND generator_version = ?', ['es', d, version])).m || 0) + 1;
    const batchId = uuid();
    await db.run(`INSERT INTO generation_batches(id, run_id, language_code, difficulty, seq, generator_version, cursor_start, requested)
      VALUES (?,?,?,?,?,?,?,?)`, [batchId, runId, 'es', d, seq, version, 0, mine.length]);
    for (const part of chunk(mine, 200)) {
      const stmts = [];
      for (const a of part) {
        a.id = uuid();
        const slug = `${slugBase(a.row)}-${crypto.createHash('sha1').update(a.row.dedup_key).digest('hex').slice(0, 7)}`;
        stmts.push(insertStatement({ ...a.row, id: a.id, slug, batch_id: batchId, shuffle: crypto.randomInt(0, 1e9) }));
        stmts.push({ sql: "INSERT INTO clue_events(clue_id, actor_kind, action, to_status) VALUES (?, 'generator', 'create', ?)", args: [a.id, a.row.status] });
      }
      await db.client.batch(stmts, 'write');
    }
    const pub = mine.filter((a) => a.row.status === 'published');
    await db.run(`UPDATE generation_batches SET status = 'committed', cursor_end = ?, candidates = ?, validated = ?, published = ?, pending = ?,
      rejected = 0, duplicates = 0, details = ?, rows_written = ?, finished_at = ? WHERE id = ?`,
    [mine.length, mine.length, pub.length, pub.length, mine.length - pub.length, JSON.stringify({ pack: name }), mine.length * 2, now(), batchId]);
    const v = await bank.verifyBatch(db, batchId);
    if (!v.ok) throw new Error(`verificación fallida en D${d}: esperados ${mine.length}, en base ${v.found}`);
    // muestra para auditoría humana (al menos 10 % en los paquetes)
    const ids = pub.map((a) => a.id);
    const n = Math.min(ids.length, Math.max(auditMin, Math.ceil(ids.length * auditRate)));
    const pick = [...ids].sort(() => Math.random() - 0.5).slice(0, n);
    for (const p of chunk(pick, 200)) {
      const stmts = [];
      for (const id of p) {
        stmts.push({ sql: 'INSERT OR IGNORE INTO clue_audits(clue_id, batch_id) VALUES (?,?)', args: [id, batchId] });
        stmts.push({ sql: "UPDATE clues SET audit_status = 'pending' WHERE id = ?", args: [id] });
      }
      if (stmts.length) await db.client.batch(stmts, 'write');
    }
    batches.push({ difficulty: d, batch_id: batchId, published: pub.length, pending: mine.length - pub.length, audit: n });
    log(`D${d}: ${pub.length} publicados, ${mine.length - pub.length} en revisión, ${n} en la muestra de auditoría`);
  }
  return { ...counts, reasons, byDifficulty, byMechanism, batches };
}

module.exports = { listPacks, readPack, checkPack, runPack };
