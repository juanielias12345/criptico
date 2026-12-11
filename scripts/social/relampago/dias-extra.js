'use strict';

// Crípticos diarios del 22/12 al 31/12/2026 (días 60–69 del calendario). El plan de
// 60 días (scripts/social/plan.js) se quedó sin pistas del catálogo semilla, así que
// estos se escribieron a mano en dias-extra.json, con las mismas plantillas de marca.
// Los horarios van sin hora local: «00:00 UTC» (ver docs/REDES-METRICAS.md).
//
//   node scripts/social/relampago/dias-extra.js                                  # escribe public/social/d60…d69
//   node scripts/social/relampago/dias-extra.js dias-extra-2.json --sin-video     # d70…d83, solo imágenes

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { T, videoFrames } = require('../render');
const DATA = require(path.resolve(__dirname, process.argv[2] || 'dias-extra.json'));
const NO_VIDEO = process.argv.includes('--sin-video');   // enero 2027: el video diario es el de 8 s (render.js)

const ROOT = path.join(__dirname, '..', '..', '..');
const OUT = path.join(ROOT, 'public', 'social');
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const human = (iso) => { const d = new Date(iso + 'T12:00:00Z'); return `${DIA[d.getUTCDay()]} ${d.getUTCDate()} de ${MES[d.getUTCMonth()]}`; };
const steps = (c) => JSON.parse(c.explanation);
const utc = (html) => html.replace('La solución sale a las 21 h.', 'La solución sale a las 00:00 UTC.')
  .replace('Mañana a las 9, uno nuevo.', 'Mañana, uno nuevo.').replace('Soluciones: domingo 12 h', 'Soluciones: el domingo');

async function main() {
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dias-'));
  const shot = async (html, file, w, h) => {
    const p = await browser.newPage({ viewport: { width: w, height: h } });
    await p.setContent(utc(html)); await p.evaluate(() => document.fonts.ready);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await p.screenshot({ path: file }); await p.close();
  };
  for (const d of DATA.days) {
    const dir = path.join(OUT, `d${d.n}`); const c = d.clue;
    await shot(T.clue({ clue: c, label: `Críptico del día · ${human(d.date)}` }), path.join(dir, 'criptico.png'), 1080, 1350);
    await shot(T.solution({ clue: c, label: `Solución · ${human(d.date)}`, steps: steps(c) }), path.join(dir, 'solucion.png'), 1080, 1920);
    if (!NO_VIDEO) {
    const frames = videoFrames({ clue: c, steps: steps(c), title: d.video_title }); const v = fs.mkdtempSync(path.join(tmp, 'v-')); const list = [];
    for (let i = 0; i < frames.length; i++) { const f = path.join(v, `f${i}.png`); await shot(frames[i][0], f, 1080, 1920); list.push(`file '${f}'\nduration ${frames[i][1]}`); }
    list.push(`file '${path.join(v, `f${frames.length - 1}.png`)}'`);
    fs.writeFileSync(path.join(v, 'list.txt'), list.join('\n'));
    fs.writeFileSync(path.join(v, 'sfx.wav'), require('../sfx').soundtrack(frames.map((f) => f[1])));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(v, 'list.txt'), '-i', path.join(v, 'sfx.wav'),
      '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '26', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart',
      path.join(dir, 'video.mp4')]);
    }
    if (d.weekend) await shot(T.weekend({ label: 'Dos para el finde', pair: d.weekend }), path.join(dir, 'finde.png'), 1080, 1350);
    if (d.weekend_solutions) await shot(T.weekend_solutions({ label: 'Soluciones del finde', pair: d.weekend_solutions }), path.join(dir, 'finde-soluciones.png'), 1080, 1350);
    console.log(d.n, d.date, c.answer);
  }
  await browser.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
