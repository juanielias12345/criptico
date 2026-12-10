'use strict';

// Paquetes de crípticos editoriales (docs/PAQUETES.md): notación, validación,
// carga idempotente, duplicados y muestra de auditoría.

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeEnv } = require('./helpers');
const { compileLine, parse } = require('../src/lib/pack/compile');
const pack = require('../src/services/pack');
const { validateClue } = require('../src/lib/validator');

let env;
test.before(async () => { env = await makeEnv({ spanishOnly: true }); });
test.after(async () => { await env.close(); });

test('la notación corta se traduce al árbol del validador', () => {
  assert.deepEqual(parse('ins(manto=CAPA, rey~R; "abraza")'), {
    op: 'insert', outer: { op: 'syn', from: 'manto', text: 'capa' }, inner: { op: 'abbr', from: 'rey', text: 'r' }, indicator: 'abraza',
  });
  assert.deepEqual(parse('cat(rev("arena"; "de vuelta"), [dios del vino]=BACO)').parts[1], { op: 'syn', from: 'dios del vino', text: 'baco' });
  assert.equal(parse('del("sapo", first; "sin cabeza")').remove, 'first');
  assert.deepEqual(parse('dbl("asiento", "entidad financiera")'), { op: 'double', definitions: ['asiento', 'entidad financiera'] });
  assert.throws(() => parse('cat(a=B'));
});

test('cada línea lleva mecanismo, dificultad y pistas; los errores se informan', () => {
  const c = compileLine('CARPA | Pez: el manto abraza al rey (5) | pez | ins(manto=CAPA, rey~R; "abraza")');
  assert.equal(c.mechanism, 'container');
  assert.ok(c.difficulty >= 3);
  assert.equal(validateClue(c).errors, 0);
  assert.equal(validateClue(c).warnings, 0);
  const combo = compileLine('MANERA | Modo de metro con arena de vuelta (6) | modo | cat(metro~M, rev("arena"; "de vuelta"))');
  assert.equal(combo.mechanism, 'combination');
  assert.equal(validateClue(combo).warnings, 0, 'la dificultad no se aleja de la estimación del validador');
  const wrong = compileLine('PALOMA | Ave: madero que guarda la nota (6) | ave | ins(madero=PALO, nota~MA; "guarda")');
  assert.ok(validateClue(wrong).errors > 0, 'una inserción pegada al borde no es inserción');
  assert.ok(compileLine('X | y').error);
});

test('el paquete dificiles-1 valida entero sin errores ni dudas', () => {
  const r = pack.checkPack('dificiles-1');
  assert.equal(r.error.length, 0, JSON.stringify(r.error.slice(0, 3)));
  assert.equal(r.warn.length, 0, JSON.stringify(r.warn.slice(0, 3)));
  const anagrams = r.ok.filter((c) => c.mechanism === 'anagram').length;
  assert.ok(anagrams / r.ok.length < 0.1, 'casi sin anagramas');
  const hard = r.ok.filter((c) => c.difficulty >= 4).length;
  assert.ok(hard / r.ok.length >= 0.5, 'la mayoría son difíciles');
});

test('la carga publica, separa una muestra de auditoría y es idempotente', async () => {
  const first = await pack.runPack(env.db, { name: 'dificiles-1' });
  assert.equal(first.rejected, 0);
  assert.ok(first.published > 100);
  const row = await env.db.get("SELECT * FROM clues WHERE generator_version = 'pack-dificiles-1' LIMIT 1");
  assert.equal(row.status, 'published');
  assert.equal(row.rights_status, 'original');
  const audits = (await env.db.get("SELECT COUNT(*) AS n FROM clue_audits a JOIN clues c ON c.id = a.clue_id WHERE c.generator_version = 'pack-dificiles-1'")).n;
  assert.ok(audits >= Math.floor(first.published * 0.1), 'muestra de al menos 10 %');
  const batches = await env.db.all("SELECT status FROM generation_batches WHERE generator_version = 'pack-dificiles-1'");
  assert.ok(batches.length >= 1 && batches.every((b) => b.status === 'verified'));
  const again = await pack.runPack(env.db, { name: 'dificiles-1' });
  assert.equal(again.published + again.pending, 0, 'la segunda carga no duplica nada');
});
