'use strict';

// Paquetes de crípticos escritos por el equipo editorial (ver docs/PAQUETES.md).
//
// Cada línea de un archivo .txt de un paquete es un críptico:
//
//   RESPUESTA | Pista completa (n) | definición | desglose | dificultad (opcional)
//
// El desglose usa una notación corta que se traduce al árbol del validador:
//   "texto"              lit: texto tomado tal cual de la pista
//   palabra=VAL          syn: sinónimo («palabra» está en la pista, aporta VAL)
//   [dos palabras]=VAL   lo mismo, con varias palabras
//   palabra~VAL          abbr: abreviatura de la tabla del idioma
//   palabra^VAL          letter: nombre de letra («ele»^L)
//   cat(a, b, …; "ind")  charada (el indicador es opcional)
//   ana(a, …; "ind")     anagrama
//   rev(a; "ind")        inversión
//   ins(fuera, dentro; "ind")  inserción
//   del(a, first|last|middle|"LETRAS"; "ind")  eliminación
//   hid("tramo"; "ind")  palabra oculta
//   ini("tramo"; "ind")  iniciales
//   hom(a; "ind")        homófono
//   dbl("def 1", "def 2")  doble definición (la columna de definición queda vacía)
//
// Las líneas vacías y las que empiezan con # se ignoran.

const N = require('../normalize');
const { walk } = require('../validator/wordplay');
const { estimateDifficulty } = require('../validator');

const LANG = 'es';

function tokenize(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '"' || ch === '«') {
      const close = ch === '"' ? '"' : '»';
      const j = s.indexOf(close, i + 1);
      if (j < 0) throw new Error('comillas sin cerrar');
      out.push({ t: 'str', v: s.slice(i + 1, j) }); i = j + 1; continue;
    }
    if (ch === '[') {
      const j = s.indexOf(']', i + 1);
      if (j < 0) throw new Error('corchete sin cerrar');
      out.push({ t: 'word', v: s.slice(i + 1, j).trim() }); i = j + 1; continue;
    }
    if ('(),;=~^'.includes(ch)) { out.push({ t: ch }); i++; continue; }
    const m = /^[\p{L}\p{N}'’-]+/u.exec(s.slice(i));
    if (!m) throw new Error(`carácter inesperado «${ch}»`);
    out.push({ t: 'word', v: m[0] }); i += m[0].length;
  }
  return out;
}

const FUNCS = new Set(['cat', 'ana', 'rev', 'ins', 'del', 'hid', 'ini', 'hom', 'dbl']);

function parse(src) {
  const toks = tokenize(src); let p = 0;
  const peek = () => toks[p];
  const eat = (t) => { const x = toks[p]; if (!x || x.t !== t) throw new Error(`se esperaba «${t}»`); p++; return x; };

  function args() {
    eat('(');
    const items = []; let ind = null;
    if (peek() && peek().t !== ')' && peek().t !== ';') {
      items.push(node());
      while (peek() && peek().t === ',') { p++; items.push(node()); }
    }
    if (peek() && peek().t === ';') { p++; ind = eat('str').v; }
    eat(')');
    return { items, ind };
  }

  function node() {
    const x = peek();
    if (!x) throw new Error('desglose incompleto');
    if (x.t === 'str') { p++; return { op: 'lit', text: x.v }; }
    if (x.t !== 'word') throw new Error('desglose mal formado');
    p++;
    const nx = peek();
    if (FUNCS.has(x.v) && nx && nx.t === '(') {
      const { items, ind } = args();
      const I = ind ? { indicator: ind } : {};
      const need = (n) => { if (items.length !== n) throw new Error(`${x.v} lleva ${n} elementos`); };
      switch (x.v) {
        case 'cat': if (items.length < 2) throw new Error('cat lleva 2 o más piezas'); return { op: 'concat', parts: items, ...I };
        case 'ana': if (!ind) throw new Error('ana necesita indicador'); return { op: 'anagram', of: items, ...I };
        case 'rev': need(1); return { op: 'reverse', of: items[0], ...I };
        case 'ins': need(2); return { op: 'insert', outer: items[0], inner: items[1], ...I };
        case 'del': {
          need(2);
          const r = items[1];
          const remove = r.op === 'lit' ? r.text.toUpperCase() : r.op === 'syn' || r.op === 'abbr' ? null : null;
          const word = r.op === 'lit' ? null : r.from;
          const named = ['first', 'last', 'middle'].includes(word) ? word : remove;
          if (!named) throw new Error('del: qué se quita (first, last, middle o "LETRAS")');
          return { op: 'delete', of: items[0], remove: named, ...I };
        }
        case 'hid': need(1); return { op: 'hidden', in: items[0].text, ...I };
        case 'ini': need(1); return { op: 'initials', in: items[0].text, ...I };
        case 'hom': need(1); return { op: 'homophone', of: items[0], ...I };
        case 'dbl': return { op: 'double', definitions: items.map((d) => d.text) };
        default: throw new Error('función desconocida');
      }
    }
    if (nx && (nx.t === '=' || nx.t === '~' || nx.t === '^')) {
      p++;
      const v = eat('word').v;
      const op = nx.t === '=' ? 'syn' : nx.t === '~' ? 'abbr' : 'letter';
      return { op, from: x.v, text: v.toLowerCase() };
    }
    // palabra suelta (first, last, middle)
    return { op: 'word', from: x.v };
  }

  const tree = node();
  if (p !== toks.length) throw new Error('sobra texto al final del desglose');
  return tree;
}

const LEAF = new Set(['lit', 'syn', 'abbr', 'letter']);
const TOP = { anagram: 'anagram', hidden: 'hidden', reverse: 'reversal', insert: 'container', delete: 'deletion', concat: 'charade',
  homophone: 'homophone', double: 'double_definition', initials: 'initials' };

// Mecanismo principal: el del nodo raíz; combinación si hay otra operación debajo.
function mechanismOf(tree) {
  if (LEAF.has(tree.op)) return 'charade';
  let inner = false;
  walk(tree, (n) => { if (n !== tree && !LEAF.has(n.op)) inner = true; });
  return inner ? 'combination' : TOP[tree.op];
}

// Dificultad con las mismas ideas que el banco (docs/BANCO.md), ajustada a mano si el autor la indica.
function difficultyOf(tree, answerKey) {
  const mech = mechanismOf(tree);
  let leaves = 0; let syn = 0; let abbr = 0;
  walk(tree, (n) => { if (LEAF.has(n.op)) leaves++; if (n.op === 'syn') syn++; if (n.op === 'abbr' || n.op === 'letter') abbr++; });
  const base = { hidden: 1.5, anagram: 2, reversal: 2, deletion: 2, double_definition: 3, charade: 2.5, container: 3.5, homophone: 3,
    initials: 2, combination: 4.5 }[mech];
  let s = base + 0.5 * Math.max(0, syn - 1) + 0.5 * abbr + (leaves >= 3 && mech === 'charade' ? 0.5 : 0);
  if (['reversal', 'deletion', 'homophone'].includes(mech) && syn) s += 1;
  if (answerKey.length > 9) s += 0.5;
  // nunca más de 2 niveles por encima de la estimación del validador (si no, el críptico queda con dudas)
  let assertions = 0;
  walk(tree, (n) => { if (n.op === 'syn' || n.op === 'double' || n.op === 'homophone') assertions++; });
  const est = estimateDifficulty(tree, answerKey, assertions);
  return Math.max(1, Math.min(5, est + 2, Math.round(s)));
}

function dedupKey(K, mechanism, wordplay) {
  const bits = [];
  walk(wordplay, (n) => {
    if (n.op === 'lit' || n.op === 'syn' || n.op === 'abbr' || n.op === 'letter') bits.push(N.letters(n.text, LANG));
    if (n.op === 'hidden' || n.op === 'initials') bits.push(N.letters(n.in, LANG));
    if (n.op === 'double') bits.push(...n.definitions.map((x) => N.letters(x, LANG)).sort());
    if (!LEAF.has(n.op)) bits.push('#' + n.op);
  });
  return `${LANG}|${K}|${mechanism}|${bits.join('.')}`;
}

function hintsFor(clue) {
  const out = [{ kind: 'mechanism', mechanism: clue.mechanism }];
  let indicator = null;
  walk(clue.wordplay, (n) => { if (!indicator && n.indicator) indicator = n.indicator; });
  if (indicator) out.push({ kind: 'indicator', text: indicator });
  out.push({ kind: 'definition', text: clue.definition || (clue.wordplay.definitions || [])[0] || null });
  const key = N.answerKey(clue.answer, LANG);
  out.push({ kind: 'first_letter', letter: key[0] });
  out.push({ kind: 'pattern', pattern: [...key].map((ch, k) => (k % 2 === 0 ? ch : '_')).join('') });
  return out;
}

// Una línea → críptico listo para validar, o { error }.
function compileLine(line, { file = '', lineNo = 0, version } = {}) {
  const where = `${file}:${lineNo}`;
  const cols = line.split('|').map((s) => s.trim());
  if (cols.length < 4 || cols.length > 5) return { error: 'se esperaban 4 o 5 columnas', where, line };
  const [answerRaw, clue, definition, expr, diff] = cols;
  let wordplay;
  try { wordplay = parse(expr); } catch (e) { return { error: `desglose: ${e.message}`, where, line }; }
  let bad = null;
  walk(wordplay, (n) => { if (n.op === 'word') bad = n.from; });
  if (bad) return { error: `«${bad}» suelto en el desglose`, where, line };
  const answer = answerRaw.toUpperCase();
  const K = N.answerKey(answer, LANG);
  const mechanism = mechanismOf(wordplay);
  const difficulty = diff ? Math.max(1, Math.min(5, Number(diff))) : difficultyOf(wordplay, K);
  const secondary = new Set();
  walk(wordplay, (n) => {
    if (n.op === 'abbr' || n.op === 'letter') secondary.add('abbreviation');
    if (n.op === 'syn') secondary.add('synonym');
    if (n !== wordplay && TOP[n.op] && TOP[n.op] !== mechanism) secondary.add(TOP[n.op]);
  });
  const c = {
    clue_text: clue, answer, definition: wordplay.op === 'double' ? null : (definition || null), wordplay, mechanism,
    mechanisms_secondary: [...secondary], difficulty, language_code: LANG, variant_code: null, category: 'general',
    dedup_key: dedupKey(K, mechanism, wordplay), where,
  };
  c.hints = hintsFor(c);
  return c;
}

function compileText(text, opts = {}) {
  const out = [];
  text.split(/\r?\n/).forEach((line, k) => {
    const t = line.trim();
    if (!t || t.startsWith('#')) return;
    out.push(compileLine(t, { ...opts, lineNo: k + 1 }));
  });
  return out;
}

module.exports = { parse, compileLine, compileText, mechanismOf, difficultyOf, dedupKey, tokenize };
