'use strict';

const express = require('express');
const { layout, esc, href, ICON } = require('../views/layout');
const CONTENT = require('../views/content');
const { t, ROUTES, UI_LANGS, pickUiLang } = require('../i18n');
const { publicClue, INDEXABLE_SQL, isIndexable } = require('../services/clues');
const { today } = require('../services/game');
const PROFILE = require('../services/profile');
const PTEXT = require('../views/profile-text');
const { cardText } = require('../views/share-card');
const GUIDE = require('../views/guide');
const FAQ = require('../views/faq');
const ARTICLES = require('../views/articles');
const ABOUT = require('../views/about');

// Artículo editorial relacionado a cada mecanismo (para enlazar desde la página de críptico).
const MECH_ARTICLE = {
  anagram: 'el-anagrama-en-cripticos',
  hidden: 'palabra-oculta-en-cripticos',
  charade: 'charada-y-combinaciones-en-cripticos',
  combination: 'charada-y-combinaciones-en-cripticos',
};
const { legalHtml, legalTitle } = require('../views/legal-md');
const LEGAL = require('../db/legal-global');
const { indicators: ES_INDICATORS } = require('../lib/lang/es');
const ADS = require('../services/ads');
const { isPlus, founderOffer } = require('../services/plus');
const STATS = require('../services/catalog-stats');
const { getSetting } = require('../services/settings');

// Oferta Fundador para el encabezado y el inicio: la misma para todos, así que se guarda un minuto.
let founderCache = { at: 0, value: null };
async function founderNow(db, config) {
  if (Date.now() - founderCache.at < 60000 && founderCache.value) return founderCache.value;
  let value = { available: false };
  try { value = await founderOffer(db, config); } catch (e) { /* sin oferta si falla */ }
  founderCache = { at: Date.now(), value };
  return value;
}
const fmtDayEs = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'long', timeZone: 'UTC' });
// Franja de Plus en el inicio (solo español): la oferta Fundador mientras esté abierta, si no, Plus en general.
function plusBand(lang, P, founder) {
  if (lang !== 'es') return '';
  if (founder && founder.available) {
    return `<section class="plus-band" id="plus-band" aria-label="Plus">
  <div><p class="eyebrow"><span class="plus-badge">Plus</span> Oferta Fundador · ${founder.left < founder.slots ? `quedan ${founder.left} de ${founder.slots} lugares` : `solo ${founder.slots} lugares`}</p>
    <h2>Plus para siempre con un solo pago de ${esc(founder.price)}</h2>
    <p>Crípticos ilimitados, 10 difíciles nuevos por día, sin anuncios y tu racha protegida. Sin renovaciones. Solo hasta el ${esc(fmtDayEs(founder.until))}.</p></div>
  <a class="btn primary" href="${P('plus')}#plus-plans" id="plus-band-cta">Quiero ser Fundador <span class="arrow" aria-hidden="true">→</span></a>
</section>`;
  }
  return `<section class="plus-band" id="plus-band" aria-label="Plus">
  <div><p class="eyebrow"><span class="plus-badge">Plus</span></p>
    <h2>Más crípticos difíciles, sin anuncios</h2>
    <p>Con Plus tenés 10 crípticos difíciles nuevos por día, tu racha protegida y tu nivel contra la comunidad. Desde USD 1 por mes en el plan anual.</p></div>
  <a class="btn primary" href="${P('plus')}" id="plus-band-cta">Conocer Plus <span class="arrow" aria-hidden="true">→</span></a>
</section>`;
}

const a = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const altFor = (route, rest = '') => Object.fromEntries(UI_LANGS.map((l) => [l, href(l, route, rest)]));
// Perfiles oficiales de la marca (para que Google los asocie al sitio).
const SAME_AS = ['https://www.instagram.com/playcripticos/', 'https://www.facebook.com/1372378769297971', 'https://www.youtube.com/channel/UCaaDK6fVoyY060TFhViw-8A'];
// Rastreadores de buscadores y asistentes de IA que el sitio permite explícitamente.
const AI_BOTS = ['Googlebot', 'Bingbot', 'Google-Extended', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Applebot', 'Applebot-Extended', 'DuckDuckBot', 'YandexBot'];
// Respuesta de las preguntas frecuentes con sus enlaces resueltos: link(route) devuelve el texto de cada {ruta}.
const faqText = (ans, link) => ans.replace(/\{(\w+)\}/g, (m, route) => link(route));
const MECHS = ['anagram', 'hidden', 'reversal', 'container', 'deletion', 'charade', 'homophone', 'double_definition', 'initials'];

function categoryName(cats, slug, lang) {
  const c = cats.find((x) => x.slug === slug);
  return c ? (lang === 'es' ? c.name_es : c.name_en) : slug;
}

const plural = (lang, n, one, many) => (n === 1 ? t(lang, one) : t(lang, many).replace('{n}', n));
const dots = (n) => `<span class="dots" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;

// Separa "texto (4)" en texto y longitud para componer la pista.
function clueWithEnum(text) {
  const m = String(text).match(/^(.*?)(\s*\([\d,\s-]+\))\s*$/);
  return m ? `${esc(m[1])}<span class="enum">${esc(m[2])}</span>` : esc(text);
}

// Pista descrita por partes (ejemplos editoriales).
function partsHtml(parts) {
  return parts.map(([txt, role]) => (role === 'enum' ? `<span class="enum">${esc(txt)}</span>` : role ? `<span data-r="${role}">${esc(txt)}</span>` : esc(txt))).join('');
}

// Ejemplo resoluble. Sin JavaScript funciona con <details>; con JavaScript suma el campo de respuesta.
function tryWidget(ex, lang, { label } = {}) {
  return `<div class="try" data-answer="${esc(ex.answer)}" data-ok="${esc(t(lang, 'try_ok'))}" data-bad="${esc(t(lang, 'try_bad'))}">
  <p class="clue-text" lang="${lang}">${partsHtml(ex.parts)}</p>
  <form class="try-row" hidden><label class="sr-only" for="${'t' + ex.answer}">${esc(label || t(lang, 'try_label'))}</label>
    <input id="${'t' + ex.answer}" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" maxlength="${ex.answer.length + 6}" placeholder="${esc(t(lang, 'answer_placeholder'))}">
    <button class="btn ink" type="submit">${esc(t(lang, 'check'))}</button></form>
  <p class="feedback" role="status"></p>
  <div class="try-actions">
    <details class="reveal"><summary>${esc(t(lang, 'lesson_hint'))}</summary><div class="small">${esc(ex.hint)}</div></details>
    <details class="reveal solution-details"><summary>${esc(t(lang, 'try_reveal'))}</summary><div class="try-out"><p class="answer">${esc(ex.answer)}</p>
      <ol class="explain">${ex.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div></details>
  </div>
</div>`;
}

// Texto editorial con **negrita** y [enlaces](ruta/resto) a páginas del sitio (ver views/articles.js).
function inlineHtml(text, lang, vars = {}) {
  return esc(text)
    .replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m))
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((\w+)((?:\/[\w-]+)*)\)/g, (m, label, route, rest) => (ROUTES[lang] && route in ROUTES[lang] ? `<a href="${href(lang, route, rest)}">${label}</a>` : label));
}
function blocksHtml(blocks, lang, vars) {
  return blocks.map(([kind, v]) => {
    if (kind === 'h2') return `<h2>${esc(v)}</h2>`;
    if (kind === 'p') return `<p>${inlineHtml(v, lang, vars)}</p>`;
    if (kind === 'ul' || kind === 'ol') return `<${kind}>${v.map((x) => `<li>${inlineHtml(x, lang, vars)}</li>`).join('')}</${kind}>`;
    if (kind === 'try') return tryWidget(v, lang);
    return '';
  }).join('\n');
}
// Texto plano de un artículo (para contar palabras y para llms.txt).
const blocksText = (blocks) => blocks.map(([k, v]) => (k === 'try' ? '' : Array.isArray(v) ? v.join(' ') : v)).join(' ').replace(/\*\*|\[|\]\([\w/-]+\)/g, '');

function clueRow(c, lang, cats, { solved, fresh, daily } = {}) {
  const pub = publicClue(c);
  const tags = [
    solved ? `<span class="tag solved">✓ ${esc(t(lang, 'tag_solved'))}</span>` : '',
    fresh ? `<span class="tag new">${esc(t(lang, 'tag_new'))}</span>` : '',
    daily ? `<span class="tag">${esc(t(lang, 'tag_daily'))} · <time datetime="${esc(daily)}">${esc(daily)}</time></span>` : '',
    c.origin === 'community' ? `<span class="tag">${esc(t(lang, 'tag_community'))}</span>` : '',
  ].join('');
  return `<li class="clue-row">
    <a href="${href(lang, 'clue', '/' + encodeURIComponent(pub.slug))}">
      <span class="clue-text" lang="${esc(pub.language)}">${clueWithEnum(pub.clue)}</span>
      <span class="meta-line"><span>${esc(t(lang, 'mech_' + pub.mechanism))}</span><span title="${esc(t(lang, 'diff_' + pub.difficulty))}">${dots(pub.difficulty)} <span class="sr-only">${esc(t(lang, 'diff_' + pub.difficulty))}</span></span><span>${esc(categoryName(cats, pub.category, lang))}</span>${pub.variant ? `<span>${esc(pub.variant)}</span>` : ''}${tags}</span>
      <span class="go">${ICON.arrow}</span>
    </a></li>`;
}

// Migas de pan en datos estructurados (schema.org BreadcrumbList).
const breadcrumbs = (siteUrl, items) => ({ '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: siteUrl + path })) });

// Página de un documento legal publicado, con su versión y fecha de vigencia.
function legalPage(lang, doc, v) {
  return `<nav class="crumbs" aria-label="Ruta"><a href="${href(lang, 'legal')}">Información legal</a></nav>
<article class="prose legal"><h1>${esc(legalTitle(v.body))}</h1>
<p class="small muted">Versión ${esc(String(v.version))}${v.effective_at ? ` · vigente desde el ${esc(String(v.effective_at).slice(0, 10).split('-').reverse().join('/'))}` : ''}</p>
${legalHtml(v.body)}</article>`;
}

const skeleton = '<div class="sheet"><div class="skeleton" aria-hidden="true"><i class="mid"></i><i class="big"></i><i class="big"></i><i class="tiles"></i></div></div>';

// Caché de la CDN de Vercel para visitantes sin cookies (buscadores, bots de IA y quien llega
// por primera vez): la CDN responde sin invocar la función ni leer Turso. Solo para páginas
// iguales para todos; nunca se guarda una respuesta pedida con sesión o con jugador, así que
// la copia guardada es siempre la anónima. A quien es Plus y recibe la copia con anuncios,
// public/js/ads.js no se los carga (cookie «cp», ver /api/auth/me).
const CDN_TTL = {
  clue: 86400, guide: 86400, help: 86400, faq: 86400, articles: 86400, article: 86400, legal: 86400,
  home: 600, daily: 600, play: 600,
};
function cachePublic(req, res, opts) {
  const ttl = CDN_TTL[opts.page];
  const c = req.cookies || {};
  if (!ttl || req.method !== 'GET' || req.session || c.sid || c.pid || opts.status) return;
  res.set('Cache-Control', `public, max-age=0, s-maxage=${ttl}, stale-while-revalidate=${ttl * 7}`);
}

module.exports = function pages() {
  const r = express.Router();

  // Enlaces cortos para las bios de cada red: llevan al sitio con la etiqueta de origen.
  const SHORT = { ig: 'instagram', fb: 'facebook', tt: 'tiktok', yt: 'youtube' };
  for (const [short, source] of Object.entries(SHORT)) {
    r.get('/' + short, (req, res) => {
      res.set('X-Robots-Tag', 'noindex');
      res.redirect(302, `/es?utm_source=${source}&utm_medium=social&utm_campaign=bio`);
    });
  }

  r.get('/', (req, res) => {
    // Con un solo idioma de interfaz la portada es siempre la misma: redirección permanente.
    if (UI_LANGS.length === 1) return res.redirect(301, `/${UI_LANGS[0]}`);
    res.set('Vary', 'Accept-Language');
    res.redirect(302, `/${pickUiLang(req.headers['accept-language'])}`);
  });

  // Anuncios: se decide una vez por pedido de página (el ajuste está en caché unos minutos).
  r.use(async (req, res, next) => {
    try {
      if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/admin') && !req.path.startsWith('/hq')) {
        // Las cuentas con el plan «Sin anuncios» no los ven (ver services/plus.js).
        res.locals.adsOn = !isPlus(req.user) && await ADS.adsEnabled(req.app.locals.db, req.app.locals.config);
      }
      next();
    } catch (e) { next(e); }
  });

  // Archivos iguales para todos (robots, llms, ads.txt, sitemaps): la CDN de Vercel los sirve
  // una hora sin invocar la función ni leer la base, aunque los bots los pidan seguido.
  r.use(/^\/(robots\.txt|llms\.txt|ads\.txt|sitemap[\w-]*\.xml)$/, (req, res, next) => {
    res.set('Cache-Control', /^\/sitemap/.test(req.originalUrl)
      ? 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
      : 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400');
    next();
  });

  r.get('/ads.txt', (req, res, next) => {
    const txt = ADS.adsTxt(req.app.locals.config);
    if (!txt) return next();
    res.type('text/plain').send(txt);
  });

  r.get('/robots.txt', (req, res) => {
    const { siteUrl } = req.app.locals.config;
    // Los buscadores y los asistentes de IA que citan fuentes se nombran a propósito: el dueño
    // decidió permitirlos (ver docs/SEO.md). Un grupo con nombre no hereda el de «*», así que repite las reglas.
    const rules = 'Disallow: /admin\nDisallow: /hq\nDisallow: /api/\nDisallow: /social/\nAllow: /\n';
    res.type('text/plain').send(`User-agent: *\n${rules}\n${AI_BOTS.map((b) => `User-agent: ${b}`).join('\n')}\n${rules}\nSitemap: ${siteUrl}/sitemap.xml\n`);
  });

  // llms.txt: resumen en Markdown para asistentes de IA (propuesta llmstxt.org; no garantiza nada, es barato y verificable).
  r.get('/llms.txt', (req, res) => {
    const { siteUrl, siteName } = req.app.locals.config;
    const u = (route, rest = '') => siteUrl + href('es', route, rest);
    const G = GUIDE.es;
    res.type('text/markdown; charset=utf-8').send(`# ${siteName}

> ${siteName} (${siteUrl}) es un sitio web para resolver crípticos en español: pistas de crucigrama críptico con una sola respuesta. Se juega gratis en el navegador, sin registro, con ayudas progresivas, la explicación de cada solución y un críptico del día.

${FAQ.es.items.slice(0, 5).map(([q, ans]) => `- **${q}** ${faqText(ans, (r) => `(${u(r)})`)}`).join('\n')}

## Jugar
- [Jugar crípticos](${u('play')}): crípticos al azar por dificultad (1 a 5), con pistas y explicación.
- [Críptico del día](${u('daily')}): uno nuevo cada día, el mismo para todos.
- [Archivo de crípticos](${u('archive')}): todos los publicados, con filtros por dificultad, tema y mecanismo.
- [Desafíos](${u('arena')}): duelos entre jugadores y torneo semanal.

## Aprender
- [Cómo se resuelve un críptico](${u('help')}): método paso a paso con ejemplos resolubles.
- [${G.title}](${u('guide')}): ${G.lead}
${Object.entries(G.mechs).map(([k, m]) => `- [${t('es', 'mech_' + k)}](${u('guide', '/' + m.slug)}): ${m.description}`).join('\n')}
- [Preguntas frecuentes](${u('faq')})

## Artículos
${ARTICLES.es.items.map((x) => `- [${x.title}](${u('articles', '/' + x.slug)}): ${x.summary}`).join('\n')}

## Optional
- [Play Crípticos Plus](${u('plus')}): plan opcional sin anuncios.
- [Proponer un críptico](${u('contribute')})
- [Créditos y licencias](${u('credits')})
- [Quiénes somos](${u('about')}) y [contacto](${u('contact')})
`);
  });

  // Sitemaps: un índice que apunta a las páginas fijas y a los crípticos en lotes,
  // para que Search Console muestre la indexación de cada grupo por separado.
  const SITEMAP_BATCH = 10000;
  const BUILD_DAY = new Date().toISOString().slice(0, 10);
  const xmlUrls = (siteUrl, rows) => `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows.map(([u, mod]) => `<url><loc>${esc(siteUrl + u)}</loc>${mod ? `<lastmod>${esc(mod)}</lastmod>` : ''}</url>`).join('')}</urlset>`;
  const PUBLISHED = `status = 'published' AND language_code IN (SELECT code FROM languages WHERE enabled = 1) AND ${INDEXABLE_SQL}`;

  r.get('/sitemap.xml', a(async (req, res) => {
    const { siteUrl } = req.app.locals.config;
    const { n, last } = await STATS.sitemapInfo(req.app.locals.db);
    const maps = [['/sitemap-paginas.xml', BUILD_DAY]];
    for (let i = 1; i <= Math.ceil(n / SITEMAP_BATCH); i++) maps.push([`/sitemap-cripticos-${i}.xml`, last ? String(last).slice(0, 10) : null]);
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${maps.map(([u, mod]) => `<sitemap><loc>${esc(siteUrl + u)}</loc>${mod ? `<lastmod>${esc(mod)}</lastmod>` : ''}</sitemap>`).join('')}</sitemapindex>`);
  }));

  r.get('/sitemap-paginas.xml', a(async (req, res) => {
    const { siteUrl } = req.app.locals.config;
    const db = req.app.locals.db;
    const urls = [];
    for (const l of UI_LANGS) for (const route of ['home', 'play', 'arena', 'plus', 'daily', 'archive', 'contribute', 'help', 'faq', 'privacy', 'terms', 'credits']) urls.push(href(l, route));
    for (const l of UI_LANGS.filter((x) => ABOUT[x])) urls.push(href(l, 'about'), href(l, 'contact'));
    for (const l of UI_LANGS.filter((x) => ARTICLES[x])) {
      urls.push(href(l, 'articles'));
      for (const x of ARTICLES[l].items) urls.push(href(l, 'articles', '/' + x.slug));
    }
    if (UI_LANGS.includes('es')) {
      const company = require('../services/company');
      for (const doc of LEGAL.PUBLIC.filter((d) => d !== 'terms' && d !== 'privacy')) if (await company.publicLegal(db, doc)) urls.push(href('es', 'legal', '/' + doc));
      urls.push(href('es', 'legal'));
    }
    for (const l of UI_LANGS.filter((x) => GUIDE[x])) {
      urls.push(href(l, 'guide'));
      for (const m of Object.values(GUIDE[l].mechs)) urls.push(href(l, 'guide', '/' + m.slug));
      if (GUIDE[l].abbr) urls.push(href(l, 'guide', '/' + GUIDE[l].abbr.slug));
    }
    // Las páginas fijas cambian con cada despliegue: la fecha es la del arranque del servidor.
    res.type('application/xml').send(xmlUrls(siteUrl, urls.map((u) => [u, BUILD_DAY])));
  }));

  // Solo páginas con contenido real: crípticos publicados, en el idioma de la interfaz que les corresponde.
  r.get(/^\/sitemap-cripticos-(\d+)\.xml$/, a(async (req, res, next) => {
    const page = Number(req.params[0]);
    if (!page) return next();
    const clues = await req.app.locals.db.all(`SELECT slug, language_code, updated_at FROM clues WHERE ${PUBLISHED} ORDER BY id LIMIT ? OFFSET ?`, [SITEMAP_BATCH, (page - 1) * SITEMAP_BATCH]);
    if (!clues.length) return next();
    res.type('application/xml').send(xmlUrls(req.app.locals.config.siteUrl, clues.map((c) => [href(UI_LANGS.includes(c.language_code) ? c.language_code : 'en', 'clue', '/' + c.slug), String(c.updated_at).slice(0, 10)])));
  }));

  // El panel se sirve con la versión del despliegue en los enlaces a sus archivos,
  // para que el navegador nunca se quede con un admin.js viejo.
  let adminHtml = null;
  r.get('/admin', (req, res) => {
    if (!adminHtml) {
      const { ASSET_V } = require('../views/layout');
      adminHtml = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'public', 'admin.html'), 'utf8')
        .replace(/\?v=[\w.-]+/g, '?v=' + ASSET_V);
    }
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(adminHtml);
  });

  // AI Company HQ: la página solo se entrega con una sesión de CEO (no basta con conocer la URL).
  // Cada apertura queda en la auditoría.
  let hqHtml = null;
  r.get('/hq', async (req, res, next) => {
    try {
      res.set('X-Robots-Tag', 'noindex, nofollow');
      res.set('Cache-Control', 'no-store');
      const { can } = require('../services/auth');
      if (!req.user || req.user.role === 'player') return res.redirect(302, '/admin#hq');
      if (!can(req.user, 'hq.read')) return res.status(403).type('text/plain').send('Acceso solo para los CEO.');
      await require('../services/audit').audit(req.app.locals.db, { actorId: req.user.id, action: 'hq.open', targetKind: 'hq', ipHash: req.ipHash });
      if (!hqHtml) {
        const { ASSET_V } = require('../views/layout');
        hqHtml = require('fs').readFileSync(require('path').join(__dirname, '..', 'views', 'hq.html'), 'utf8').replace(/\?v=[\w.-]+/g, '?v=' + ASSET_V);
      }
      res.type('html').send(hqHtml);
    } catch (e) { next(e); }
  });

  // Títulos y descripciones para buscadores: apuntan a «crípticos», «crucigrama críptico» y «críptico del día».
  const SEO = {
    es: {
      home: ['Críptico en español: juego gratis y críptico del día | Play Crípticos', 'Jugá al críptico en español: críptico del día y crípticos infinitos y gratis, con ayudas progresivas y explicación paso a paso de cada solución. Sin registro, para todo el mundo hispanohablante.'],
      play: ['Juego de crípticos infinito: jugar online gratis | Play Crípticos', 'Juego de crípticos infinitos en español para jugar online gratis y sin registro. Elegí la dificultad, pedí pistas y mirá la explicación de cada solución.'],
      daily: ['Críptico del día de hoy: crucigrama críptico diario gratis | Play Crípticos', 'El críptico del día: una pista de crucigrama críptico nueva cada día, gratis y la misma para todos. Resolvelo hoy, compartí tu resultado y jugá los crípticos diarios anteriores.'],
      archive: ['Archivo de crípticos en español | Play Crípticos', 'Todos los crípticos publicados, con filtros por dificultad, tema y mecanismo: anagramas, palabras ocultas, iniciales y más.'],
      help: ['Qué es un críptico y cómo resolverlo, con ejemplos | Play Crípticos', 'Guía paso a paso para aprender a resolver crípticos: la definición, el juego de letras y los mecanismos más comunes, con ejemplos para practicar.'],
    },
  };
  const seo = (lang, key) => (SEO[lang] && SEO[lang][key] ? { seoTitle: SEO[lang][key][0], description: SEO[lang][key][1] } : {});

  // Idiomas de interfaz retirados: cada ruta se redirige a su equivalente en español.
  for (const old of Object.keys(ROUTES).filter((l) => !UI_LANGS.includes(l))) {
    const back = Object.fromEntries(Object.entries(ROUTES[old]).filter(([, seg]) => seg).map(([k, seg]) => [seg, k]));
    r.get(new RegExp(`^/${old}(/.*)?$`), (req, res) => {
      const [, seg = '', ...rest] = (req.params[0] || '').split('/');
      const key = back[seg];
      const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
      const target = key ? `/es${ROUTES.es[key] ? '/' + ROUTES.es[key] : ''}${rest.length ? '/' + rest.join('/') : ''}` : '/es';
      res.redirect(301, target + qs);
    });
  }

  for (const lang of UI_LANGS) {
    const R = ROUTES[lang];
    const P = (route) => `/${lang}${R[route] ? '/' + R[route] : ''}`;
    // Las páginas con anuncios llevan su propia política de seguridad, con nonce (ver services/ads.js).
    const render = (req, res, opts) => {
      cachePublic(req, res, opts);
      let ads = null;
      // Nunca en páginas que se le ocultan a Google (noindex): AdSense las revisa igual y cuentan como poco contenido.
      if (res.locals.adsOn && ADS.AD_PAGES.has(opts.page) && !opts.noindex) {
        ads = { nonce: ADS.newNonce() };
        res.setHeader('Content-Security-Policy', ADS.adsCsp(ads.nonce));
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
      }
      // El encabezado usa el último valor guardado y lo refresca aparte, para no demorar ninguna página.
      if (lang === 'es') founderNow(req.app.locals.db, req.app.locals.config).catch(() => {});
      const founderOpen = lang === 'es' && !!(founderCache.value && founderCache.value.available);
      res.send(layout({ lang, config: req.app.locals.config, ...opts, ads, founderOpen }));
    };
    const ex = CONTENT.EXAMPLES[lang];

    // ── Inicio ──
    r.get(`/${lang}`, a(async (req, res) => {
      const db = req.app.locals.db;
      const totals = await STATS.totalsByLanguage(db);
      const total = totals.reduce((s, x) => s + x.n, 0);
      const variants = (await db.get('SELECT COUNT(*) AS n FROM language_variants v JOIN languages l ON l.code = v.language_code AND l.enabled = 1 WHERE v.enabled = 1')).n;
      const mechCounts = await STATS.mechanismCounts(db, lang);
      const founder = await founderNow(db, req.app.locals.config);
      const mechs = MECHS.filter((m) => mechCounts[m]);
      const sp = ex.specimen;
      const order = [...sp.to];
      const used = new Set();
      const tiles = [...sp.from].map((ch, i) => {
        let to = order.findIndex((c, k) => c === ch && !used.has(k)); used.add(to);
        return `<span data-from="${i}" data-to="${to}" data-n="${i + 1}">${esc(ch)}</span>`;
      });
      render(req, res, {
        page: 'home', path: P('home'), alternates: altFor('home'), ...seo(lang, 'home'),
        jsonLd: { '@context': 'https://schema.org', '@graph': [
          { '@type': 'WebSite', '@id': req.app.locals.config.siteUrl + '/#website', name: req.app.locals.config.siteName, url: req.app.locals.config.siteUrl, inLanguage: UI_LANGS, publisher: { '@id': req.app.locals.config.siteUrl + '/#org' } },
          { '@type': 'Organization', '@id': req.app.locals.config.siteUrl + '/#org', name: req.app.locals.config.siteName, url: req.app.locals.config.siteUrl, logo: req.app.locals.config.siteUrl + '/icon-512.png', sameAs: SAME_AS,
            description: 'Sitio web para resolver crípticos (pistas de crucigrama críptico) en español, gratis.' },
          { '@type': 'WebApplication', name: req.app.locals.config.siteName, url: req.app.locals.config.siteUrl + P('home'), applicationCategory: 'GameApplication', genre: ['Crucigrama críptico', 'Juego de palabras'],
            operatingSystem: 'Web', browserRequirements: 'Requiere un navegador moderno', inLanguage: 'es', isAccessibleForFree: true,
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, publisher: { '@id': req.app.locals.config.siteUrl + '/#org' } },
        ] },
        body: `
<section class="hero">
  <div>
    <p class="eyebrow">${esc(t(lang, 'home_eyebrow'))}</p>
    <h1>${esc(t(lang, 'home_title_a'))} <em>${esc(t(lang, 'home_title_b'))}</em></h1>
    <p class="lead">${esc(t(lang, 'home_lead'))}</p>
    <div class="hero-actions">
      <a class="btn primary big" href="${P('play')}" id="play-now">${esc(t(lang, 'home_cta'))} <span class="arrow" aria-hidden="true">→</span></a>
      <a class="link-btn" href="${P('archive')}">${esc(t(lang, 'home_explore'))}</a>
    </div>
    ${total ? `<ul class="hero-facts" aria-label="${lang === 'es' ? 'Catálogo' : 'Catalogue'}">
      <li><b>${total}</b><span>${esc(t(lang, 'fact_clues'))}</span></li>
      ${totals.length > 1 ? `<li><b>${totals.length}</b><span>${esc(t(lang, 'fact_langs'))}</span></li>` : ''}
      <li><b>${variants}</b><span>${esc(t(lang, 'fact_variants'))}</span></li>
    </ul>` : ''}
  </div>
  <figure class="specimen" data-label="${esc(t(lang, 'spec_label'))}">
    <p class="clue-text" lang="${lang}">${partsHtml(sp.parts).replace(/data-r="def"/, 'data-r="def" class="m-def"').replace(/data-r="ind"/, 'data-r="ind" class="m-ind"')}</p>
    <ul class="notes">
      <li><span class="key def" aria-hidden="true"></span><span><b>${esc(t(lang, 'spec_def'))}.</b> ${esc(t(lang, 'spec_def_txt'))}</span></li>
      <li><span class="key ind" aria-hidden="true"></span><span><b>${esc(t(lang, 'spec_ind'))}.</b> ${esc(t(lang, 'spec_ind_txt'))}</span></li>
    </ul>
    <div class="shuffle${sp.from.length > 5 ? ' long' : ''}" role="img" aria-label="${esc(sp.from)} → ${esc(sp.to)}">${tiles.join('')}</div>
  </figure>
</section>

${plusBand(lang, P, founder)}

<section class="section" aria-labelledby="how-t">
  <div class="section-head"><div><p class="eyebrow">01</p><h2 id="how-t">${esc(t(lang, 'home_how'))}</h2></div><p class="lead">${esc(t(lang, 'home_how_lead'))}</p></div>
  <ol class="steps">
    <li><h3>${esc(t(lang, 'step1_t'))}</h3><p>${esc(t(lang, 'step1'))}</p></li>
    <li><h3>${esc(t(lang, 'step2_t'))}</h3><p>${esc(t(lang, 'step2'))}</p></li>
    <li><h3>${esc(t(lang, 'step3_t'))}</h3><p>${esc(t(lang, 'step3'))}</p></li>
  </ol>
</section>

<section class="section" aria-labelledby="try-t">
  <div class="try-box">
    <div><p class="eyebrow">02</p><h2 id="try-t">${esc(t(lang, 'try_title'))}</h2><p class="lead">${esc(t(lang, 'try_lead'))}</p>
      <p><a class="btn" href="${P('play')}">${esc(t(lang, 'try_more'))} <span class="arrow" aria-hidden="true">→</span></a></p></div>
    ${tryWidget(ex.home_try, lang)}
  </div>
</section>

${mechs.length ? `<section class="section" aria-labelledby="mech-t">
  <div class="section-head"><div><p class="eyebrow">03</p><h2 id="mech-t">${esc(t(lang, 'mech_title'))}</h2></div><p class="lead">${esc(t(lang, 'mech_lead'))}</p></div>
  <ul class="mech-index">${mechs.map((m) => `<li><a href="${P('archive')}?mechanism=${m}"><span class="name">${esc(t(lang, 'mech_' + m))}</span><span class="n">${esc(plural(lang, mechCounts[m], 'n_clue', 'n_clues'))}</span><span class="what">${esc(t(lang, 'mechhelp_' + m))}</span></a></li>`).join('')}</ul>
</section>` : ''}

${ARTICLES[lang] ? `<section class="section" aria-labelledby="art-t">
  <div class="section-head"><div><p class="eyebrow">04</p><h2 id="art-t">${esc(ARTICLES[lang].title)}</h2></div><p class="lead">${esc(ARTICLES[lang].lead)}</p></div>
  <ul class="mech-index article-index">${ARTICLES[lang].items.slice(0, 3).map((x) => `<li><a href="${P('articles')}/${x.slug}"><span class="name">${esc(x.title)}</span><span class="n">${esc(ARTICLES[lang].minutes(x.minutes))}</span><span class="what">${esc(x.summary)}</span></a></li>`).join('')}</ul>
  <p><a class="link-btn" href="${P('articles')}">${esc(t(lang, 'nav_articles'))} →</a></p>
</section>` : ''}

<section class="section duo" aria-label="${esc(t(lang, 'banner_daily_t'))}">
  <div class="banner"><div><h2>${esc(t(lang, 'banner_daily_t'))}</h2><p>${esc(t(lang, 'banner_daily'))}</p></div><a class="btn" href="${P('daily')}">${esc(t(lang, 'banner_daily_cta'))}</a></div>
  <div class="banner"><div><h2>${esc(t(lang, 'banner_contrib_t'))}</h2><p>${esc(t(lang, 'banner_contrib'))}</p></div><a class="btn" href="${P('contribute')}">${esc(t(lang, 'banner_contrib_cta'))}</a></div>
</section>`,
      });
    }));

    // ── Jugar ──
    r.get(P('play'), (req, res) => render(req, res, {
      page: 'play', path: P('play'), alternates: altFor('play'), title: t(lang, 'nav_play'), ...seo(lang, 'play'),
      boot: { mode: req.query.mode || null },
      body: `<h1 class="sr-only">${esc(t(lang, 'play_title'))}</h1>
<section class="game" id="game">${skeleton}<noscript><p class="notice">${lang === 'es' ? 'El juego necesita JavaScript.' : 'The game needs JavaScript.'}</p></noscript></section>
${lang === 'es' ? `<section class="section play-about" aria-labelledby="play-about-t"><article class="prose">
<h2 id="play-about-t">Cómo se juega</h2>
<p>Cada pista esconde una palabra. Una parte de la pista es una definición, al principio o al final; el resto es un juego de letras que lleva a la misma respuesta. El número entre paréntesis indica cuántas letras tiene. Escribí tu respuesta y tocá «Comprobar»: si no sale, pedí una pista (primero te marcamos la definición, después la primera letra) o revelá la solución con su explicación paso a paso.</p>
<p>El modo infinito no tiene límite: cuando resolvés uno, viene otro, sin repetir los que ya viste. Podés elegir la dificultad (de muy fácil a experto), un tema o un modo distinto, como contrarreloj o racha de aciertos. Si es tu primera vez, empezá por el nivel principiante y el aprendizaje guiado.</p>
<p>¿Querés entender mejor los trucos? Mirá las <a href="${P('help')}">lecciones de Cómo jugar</a>, la <a href="${P('guide')}">guía de mecanismos</a> o el artículo <a href="${P('articles')}/como-resolver-tu-primer-criptico">cómo resolver tu primer críptico</a>.</p>
</article></section>` : ''}`,
    }));

    // ── Desafío diario con calendario ──
    r.get(P('daily'), a(async (req, res) => {
      const db = req.app.locals.db;
      const now = today();
      const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.m || '') && req.query.m <= now.slice(0, 7) ? req.query.m : now.slice(0, 7);
      const rows = await db.all(`SELECT d.date, c.slug FROM daily_challenges d JOIN clues c ON c.id = d.clue_id
        WHERE d.language_code = ? AND d.date LIKE ? AND d.date < ? AND c.status = 'published' ORDER BY d.date`, [lang, month + '-%', now]);
      const first = await db.get("SELECT MIN(date) AS d FROM daily_challenges WHERE language_code = ?", [lang]);
      const bySlug = Object.fromEntries(rows.map((x) => [x.date, x.slug]));
      const [y, mo] = month.split('-').map(Number);
      const startDow = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7;     // lunes primero
      const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      const loc = lang === 'es' ? 'es' : 'en-GB';
      const monthName = new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^./, (c) => c.toUpperCase());
      const dows = [...Array(7)].map((_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(loc, { weekday: 'short', timeZone: 'UTC' }).replace('.', ''));
      const shift = (n) => { const d = new Date(Date.UTC(y, mo - 1 + n, 1)); return d.toISOString().slice(0, 7); };
      const prev = shift(-1); const next = shift(1);
      const hasPrev = first && first.d && first.d.slice(0, 7) <= prev;
      const hasNext = next <= now.slice(0, 7);
      const td = new Date(now + 'T00:00:00Z');
      const cells = [];
      for (let i = 0; i < startDow; i++) cells.push('<li class="day empty-cell" aria-hidden="true"></li>');
      for (let d = 1; d <= days; d++) {
        const date = `${month}-${String(d).padStart(2, '0')}`;
        const label = new Date(date + 'T00:00:00Z').toLocaleDateString(loc, { day: 'numeric', month: 'long', timeZone: 'UTC' });
        const isToday = date === now;
        cells.push(bySlug[date]
          ? `<li class="day"><a href="${href(lang, 'clue', '/' + encodeURIComponent(bySlug[date]))}" aria-label="${esc(label)}">${d}</a></li>`
          : `<li class="day${isToday ? ' today' : ''}"${isToday ? ` aria-current="date"` : ''}><span${isToday ? '' : ' aria-hidden="true"'}>${d}</span>${isToday ? `<span class="sr-only"> ${esc(t(lang, 'cal_today'))}</span>` : ''}</li>`);
      }
      render(req, res, {
        page: 'daily', path: P('daily'), alternates: altFor('daily'), title: t(lang, 'daily_title'), ...seo(lang, 'daily'),
        jsonLd: lang === 'es' ? { '@context': 'https://schema.org', '@graph': [
          { '@type': 'FAQPage', mainEntity: [
            ['¿Qué es el críptico del día?', 'Es una pista de crucigrama críptico nueva cada día, la misma para todos los jugadores. Se juega gratis y sin registro en Play Crípticos, con ayudas progresivas y la explicación completa de la solución.'],
            ['¿A qué hora cambia el críptico del día?', 'El críptico del día se renueva todos los días a las 00:00 UTC.'],
            ['¿Puedo jugar crípticos de días anteriores?', 'Sí. El calendario del críptico del día enlaza cada pista anterior, y en el modo infinito elegís crípticos por nivel de dificultad.'],
          ].map(([q, ans]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: ans } })) },
          breadcrumbs(req.app.locals.config.siteUrl, [[t(lang, 'nav_daily'), P('daily')]]),
        ] } : undefined,
        body: `<header class="daily-head">
  <div class="daily-date" aria-hidden="true"><span class="m">${esc(td.toLocaleDateString(loc, { month: 'short', timeZone: 'UTC' }).replace('.', ''))}</span><span class="d">${td.getUTCDate()}</span><span class="w">${esc(td.toLocaleDateString(loc, { weekday: 'long', timeZone: 'UTC' }))}</span></div>
  <div><p class="eyebrow">${esc(t(lang, 'daily_title'))}</p><h1>${lang === 'es' ? 'Críptico del día: ' : ''}${esc(td.toLocaleDateString(loc, { day: 'numeric', month: 'long', timeZone: 'UTC' }))}</h1>
  <p class="lead">${esc(t(lang, 'daily_lead'))} <span class="muted small">${esc(t(lang, 'daily_rules'))}</span></p></div>
</header>
<section class="game" id="game">${skeleton}</section>
<section class="calendar" aria-labelledby="cal-t">
  <div class="cal-head"><div><p class="eyebrow">${esc(t(lang, 'cal_title'))}</p><h2 id="cal-t">${esc(monthName)}</h2></div>
    <div class="header-tools">
      ${hasPrev ? `<a class="icon-btn" href="?m=${prev}" aria-label="${esc(t(lang, 'prev_month'))}" rel="prev"><span aria-hidden="true">←</span></a>` : `<span class="icon-btn off" aria-hidden="true">←</span>`}
      ${hasNext ? `<a class="icon-btn" href="?m=${next}" aria-label="${esc(t(lang, 'next_month'))}" rel="next"><span aria-hidden="true">→</span></a>` : `<span class="icon-btn off" aria-hidden="true">→</span>`}
    </div></div>
  <ul class="cal-grid">${dows.map((w) => `<li class="dow" aria-hidden="true">${esc(w)}</li>`).join('')}${cells.join('')}</ul>
  <p class="cal-legend"><span><i></i>${esc(t(lang, 'cal_available'))}</span>${rows.length ? '' : `<span>${esc(t(lang, 'cal_none'))}</span>`}</p>
</section>
${lang === 'es' ? `<section class="prose daily-about"><h2>Qué es el críptico del día</h2>
<p>El <strong>críptico del día</strong> es una pista de crucigrama críptico nueva cada jornada, la misma para todos los que juegan. Se renueva a las 00:00 UTC, se juega gratis y sin registro, y tiene ayudas progresivas y la explicación completa de la solución.</p>
<p>Un críptico es una pista que se lee de dos maneras al mismo tiempo: una superficie que parece hablar de una cosa, y unas instrucciones ocultas que llevan a una palabra. Cuando el mecanismo da la misma respuesta que la definición, el críptico está resuelto. Esa doble lectura es lo que lo hace distinto de un crucigrama común.</p>
<h3>Cómo funciona</h3>
<p>Cada día a las 00:00 UTC aparece una pista nueva. Es la misma para todos los jugadores del mundo que tengan el español configurado, lo que permite comparar resultados y hablar de la pista sin spoilear a nadie. Las ayudas son progresivas: la primera marca cuál parte de la pista es la definición; la segunda da la primera letra de la respuesta.</p>
<p>Debajo del críptico del día encontrás el <strong>calendario mensual</strong>: un casillero por cada día con tu resultado. Los crípticos de días anteriores se pueden seguir resolviendo aunque no sumen a la racha del día.</p>
<h3>Mecanismos más frecuentes</h3>
<p>El críptico del día puede usar cualquier mecanismo: anagramas (las letras de una palabra se reordenan), palabras ocultas (la respuesta está escrita dentro de otras palabras), inversiones (se lee al revés), charadas (se arma sumando piezas) o letras cambiadas. Si un mecanismo te resulta nuevo, la <a href="${P('help')}">guía para resolver crípticos</a> tiene una lección con ejemplos para cada uno.</p>
<p>¿Querés más después del críptico del día? En <a href="${P('play')}">el modo infinito</a> elegís crípticos por nivel de dificultad, y si recién empezás, el artículo <a href="${P('articles')}/como-resolver-tu-primer-criptico">cómo resolver tu primer críptico</a> te lleva paso a paso.</p></section>` : ''}`,
      });
    }));

    // ── Explorar ──
    r.get(P('archive'), a(async (req, res) => {
      const db = req.app.locals.db; const q = req.query;
      const fl = /^[a-z]{2}$/.test(q.lang || '') ? q.lang : lang;
      const where = ["c.status = 'published'", 'c.language_code = ?', 'c.language_code IN (SELECT code FROM languages WHERE enabled = 1)']; const args = [fl];
      const search = String(q.q || '').trim().slice(0, 60);
      if (search) { where.push("c.clue_text LIKE ? ESCAPE '\\'"); args.push('%' + search.replace(/[\\%_]/g, (m) => '\\' + m) + '%'); }
      if (/^[a-z]{2}-[A-Z]{2}$/.test(q.variant || '')) { where.push('(c.variant_code IS NULL OR c.variant_code = ?)'); args.push(q.variant); }
      if (/^[1-5]$/.test(q.difficulty || '')) { where.push('c.difficulty = ?'); args.push(Number(q.difficulty)); }
      if (/^[a-z_]{2,40}$/.test(q.category || '')) { where.push('c.category = ?'); args.push(q.category); }
      if (/^[a-z_]{2,40}$/.test(q.mechanism || '')) { where.push('c.mechanism = ?'); args.push(q.mechanism); }
      if (q.date === '7' || q.date === '30') { where.push('c.published_at >= ?'); args.push(new Date(Date.now() - Number(q.date) * 86400000).toISOString().slice(0, 13)); }
      const pid = req.playerId && /^[\w-]{8,64}$/.test(req.playerId) ? req.playerId : null;
      const hasHistory = pid ? !!(await db.get("SELECT 1 FROM games WHERE player_id = ? AND result = 'solved' LIMIT 1", [pid])) : false;
      if (hasHistory && (q.status === 'solved' || q.status === 'unsolved')) {
        where.push(`c.id ${q.status === 'solved' ? 'IN' : 'NOT IN'} (SELECT clue_id FROM games WHERE player_id = ? AND result = 'solved')`); args.push(pid);
      }
      const page = Math.max(1, Math.min(1000, Number(q.page) || 1)); const per = 24;
      // El total sin filtros del jugador se comparte entre visitas (ver services/catalog-stats.js).
      const countSql = `SELECT COUNT(*) AS n FROM clues c WHERE ${where.join(' AND ')}`;
      const total = where.some((w) => w.includes('player_id')) ? (await db.get(countSql, args)).n : await STATS.filteredCount(db, countSql, args);
      const rows = await db.all(`SELECT c.* FROM clues c WHERE ${where.join(' AND ')} ORDER BY c.published_at DESC, c.id LIMIT ? OFFSET ?`, [...args, per, (page - 1) * per]);
      const ids = rows.map((x) => x.id); const ph = ids.map(() => '?').join(',') || "''";
      const solved = new Set(pid && ids.length ? (await db.all(`SELECT DISTINCT clue_id FROM games WHERE player_id = ? AND result = 'solved' AND clue_id IN (${ph})`, [pid, ...ids])).map((x) => x.clue_id) : []);
      const dailies = Object.fromEntries(ids.length ? (await db.all(`SELECT clue_id, MAX(date) AS d FROM daily_challenges WHERE clue_id IN (${ph}) AND date < ? GROUP BY clue_id`, [...ids, today()])).map((x) => [x.clue_id, x.d]) : []);
      // "Nuevo": entre los diez últimos publicados y con menos de 14 días. Nada inventado.
      const fresh = new Set((await db.all("SELECT id FROM clues WHERE status = 'published' AND language_code = ? AND published_at >= ? ORDER BY published_at DESC LIMIT 10",
        [fl, new Date(Date.now() - 14 * 86400000).toISOString()])).map((x) => x.id));
      const cats = await db.all('SELECT * FROM categories WHERE enabled = 1 ORDER BY slug');
      const langs = await db.all('SELECT code, name_native FROM languages WHERE enabled = 1 ORDER BY sort_order');
      const variants = await db.all('SELECT code, name_native FROM language_variants WHERE enabled = 1 AND language_code = ? ORDER BY code', [fl]);
      const mechCounts = await STATS.mechanismCounts(db, fl);
      const sel = (v, cur) => (String(v) === String(cur || '') ? ' selected' : '');
      const qs = (over) => { const u = new URLSearchParams(Object.entries({ ...q, ...over }).filter(([, v]) => v !== '' && v != null)); const s = u.toString(); return s ? '?' + s : P('archive'); };
      const pages = Math.max(1, Math.ceil(total / per));
      const filtered = search || q.variant || q.difficulty || q.category || q.mechanism || q.date || q.status;
      const opt = (name, label, options) => `<label class="field"><span>${esc(label)}</span><select name="${name}">${options}</select></label>`;
      render(req, res, {
        page: 'archive', path: P('archive') + (page > 1 ? `?page=${page}` : ''), alternates: altFor('archive'), title: t(lang, 'archive_title'), noindex: !!filtered, ...seo(lang, 'archive'),
        body: `<header class="page-head"><p class="eyebrow">${esc(t(lang, 'nav_archive'))}</p><h1>${esc(t(lang, 'archive_title'))}</h1><p class="lead">${esc(t(lang, 'archive_lead'))}</p></header>
<div class="explore">
  <form class="filters" method="get" action="${P('archive')}" role="search" id="filters">
    <label class="field search"><span>${esc(t(lang, 'search'))}</span><span class="search-wrap">${ICON.search}<input type="search" name="q" value="${esc(search)}" placeholder="${esc(t(lang, 'search_ph'))}" maxlength="60"></span></label>
    <button type="button" class="btn small filter-toggle" aria-expanded="false" aria-controls="more-filters">${esc(t(lang, 'filters_btn'))}</button>
    <fieldset class="collapsible" id="more-filters"><legend class="sr-only">${esc(t(lang, 'filters_btn'))}</legend>
      ${opt('lang', t(lang, 'language'), langs.map((l) => `<option value="${l.code}"${sel(l.code, fl)}>${esc(l.name_native)}</option>`).join(''))}
      ${opt('variant', t(lang, 'variant'), `<option value="">${esc(t(lang, 'any'))}</option>${variants.map((v) => `<option value="${v.code}"${sel(v.code, q.variant)}>${esc(v.name_native)}</option>`).join('')}`)}
      ${opt('difficulty', t(lang, 'difficulty'), `<option value="">${esc(t(lang, 'any'))}</option>${[1, 2, 3, 4, 5].map((d) => `<option value="${d}"${sel(d, q.difficulty)}>${esc(t(lang, 'diff_' + d))}</option>`).join('')}`)}
      ${opt('category', t(lang, 'category'), `<option value="">${esc(t(lang, 'all_categories'))}</option>${cats.map((c) => `<option value="${c.slug}"${sel(c.slug, q.category)}>${esc(lang === 'es' ? c.name_es : c.name_en)}</option>`).join('')}`)}
      ${opt('mechanism', t(lang, 'mechanism'), `<option value="">${esc(t(lang, 'any'))}</option>${MECHS.map((m) => `<option value="${m}"${sel(m, q.mechanism)}>${esc(t(lang, 'mech_' + m))}</option>`).join('')}`)}
      ${opt('date', t(lang, 'date_f'), `<option value="">${esc(t(lang, 'date_any'))}</option><option value="7"${sel('7', q.date)}>${esc(t(lang, 'date_7'))}</option><option value="30"${sel('30', q.date)}>${esc(t(lang, 'date_30'))}</option>`)}
      ${hasHistory ? opt('status', t(lang, 'status_f'), `<option value="">${esc(t(lang, 'st_all'))}</option><option value="solved"${sel('solved', q.status)}>${esc(t(lang, 'st_solved_f'))}</option><option value="unsolved"${sel('unsolved', q.status)}>${esc(t(lang, 'st_unsolved'))}</option>`) : ''}
      <div class="filters-actions"><button class="btn ink" type="submit">${esc(t(lang, 'filter'))}</button>${filtered ? `<a class="link-btn" href="${P('archive')}">${esc(t(lang, 'clear'))}</a>` : ''}</div>
    </fieldset>
  </form>
  <div>
    <nav class="mech-chips" aria-label="${esc(t(lang, 'mechanism'))}">
      <a class="chip" href="${esc(qs({ mechanism: '', page: '' }))}"${!q.mechanism ? ' aria-current="true"' : ''}>${esc(t(lang, 'st_all'))}</a>
      ${MECHS.filter((m) => mechCounts[m]).map((m) => `<a class="chip" href="${esc(qs({ mechanism: m, page: '' }))}"${q.mechanism === m ? ' aria-current="true"' : ''}>${esc(t(lang, 'mech_' + m))} <span class="count">${mechCounts[m]}</span></a>`).join('')}
    </nav>
    <div class="results-bar"><span>${esc(plural(lang, total, 'results_1', 'results_n'))}</span>${pages > 1 ? `<span>${esc(t(lang, 'page'))} ${page} / ${pages}</span>` : ''}</div>
    ${rows.length ? `<ul class="clue-list">${rows.map((c) => clueRow(c, lang, cats, { solved: solved.has(c.id), fresh: fresh.has(c.id), daily: dailies[c.id] })).join('')}</ul>`
    : `<div class="empty"><p class="serif">${esc(t(lang, 'no_results'))}</p><p>${esc(t(lang, 'no_results_hint'))}</p><a class="btn" href="${P('archive')}">${esc(t(lang, 'clear'))}</a></div>`}
    ${pages > 1 ? `<nav class="pager" aria-label="${esc(t(lang, 'page'))}">${page > 1 ? `<a class="btn" rel="prev" href="${esc(qs({ page: page - 1 }))}">← ${esc(t(lang, 'prev'))}</a>` : '<span></span>'}<span class="pos">${page} / ${pages}</span>${page < pages ? `<a class="btn" rel="next" href="${esc(qs({ page: page + 1 }))}">${esc(t(lang, 'next_page'))} →</a>` : '<span></span>'}</nav>` : ''}
  </div>
</div>`,
      });
    }));

    // ── Página de un críptico ──
    r.get(`${P('clue')}/:slug`, a(async (req, res, next) => {
      const db = req.app.locals.db;
      const c = await db.get("SELECT * FROM clues WHERE slug = ? AND status = 'published' AND language_code IN (SELECT code FROM languages WHERE enabled = 1)", [req.params.slug]);
      if (!c) return next();
      const pub = publicClue(c);
      // Si fue críptico del día (solo fechas ya pasadas o de hoy), la página lleva esa fecha en el título.
      const dayRow = await db.get('SELECT MIN(date) AS d FROM daily_challenges WHERE clue_id = ? AND date <= ?', [c.id, today()]);
      const dayLabel = dayRow && dayRow.d ? new Date(dayRow.d + 'T00:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
      const canonicalLang = UI_LANGS.includes(c.language_code) ? c.language_code : lang;
      const source = c.source_id ? await db.get('SELECT name, url FROM sources WHERE id = ?', [c.source_id]) : null;
      // Enlaces internos: crípticos del mismo mecanismo, para que buscadores y jugadores sigan navegando.
      // Los seis siguientes por id (y, al final del catálogo, los primeros): con idx_clues_mech
      // se leen solo esas filas. Antes un ORDER BY con expresión leía el idioma entero.
      const REL = "SELECT * FROM clues WHERE status = 'published' AND language_code = ? AND mechanism = ? AND id";
      let related = await db.all(`${REL} > ? ORDER BY id LIMIT 6`, [c.language_code, c.mechanism, c.id]);
      if (related.length < 6) related = related.concat(await db.all(`${REL} < ? ORDER BY id LIMIT ?`, [c.language_code, c.mechanism, c.id, 6 - related.length]));
      const cats = related.length ? await db.all('SELECT * FROM categories WHERE enabled = 1') : [];
      const G = GUIDE[lang] && GUIDE[lang].mechs[pub.mechanism];
      const crumbs = [[t(lang, 'archive_title'), P('archive')], [t(lang, 'mech_' + pub.mechanism), G ? href(lang, 'guide', '/' + G.slug) : P('archive')], [pub.clue, href(canonicalLang, 'clue', '/' + c.slug)]];
      render(req, res, {
        page: 'clue', path: href(canonicalLang, 'clue', '/' + c.slug), title: pub.clue, noindex: !isIndexable(c),
        ...(dayLabel && lang === 'es' ? { seoTitle: `Críptico del día ${dayLabel}: ${pub.clue} | Play Crípticos` } : {}),
        description: lang === 'es'
          ? `${dayLabel ? `Críptico del día del ${dayLabel}. ` : ''}Críptico: «${pub.clue}». ${t(lang, 'mech_' + pub.mechanism)}, nivel ${t(lang, 'diff_' + pub.difficulty).toLowerCase()}. Resolvelo gratis en Play Crípticos, con pistas progresivas y la explicación paso a paso.`
          : `${t(lang, 'mech_' + pub.mechanism)} · ${t(lang, 'diff_' + pub.difficulty)} — ${pub.clue}`,
        alternates: { [canonicalLang]: href(canonicalLang, 'clue', '/' + c.slug) },
        boot: { slug: c.slug, clueLang: c.language_code, clueVariant: c.variant_code },
        jsonLd: { '@context': 'https://schema.org', '@graph': [
          { '@type': 'CreativeWork', name: pub.clue, inLanguage: c.language_code,
            genre: 'cryptic crossword clue', isAccessibleForFree: true, ...(source ? { isBasedOn: c.source_url || source.url } : {}) },
          breadcrumbs(req.app.locals.config.siteUrl, crumbs)] },
        body: `<nav class="crumbs" aria-label="${lang === 'es' ? 'Ruta' : 'Breadcrumb'}"><a href="${P('archive')}">${esc(t(lang, 'archive_title'))}</a> / ${esc(t(lang, 'mech_' + pub.mechanism))}</nav>
<article class="game" id="game"><div class="sheet"><h1 class="clue-text" lang="${esc(c.language_code)}">${clueWithEnum(pub.clue)}</h1></div></article>
${source ? `<p class="attribution">${esc(t(lang, 'source'))}: <a href="${esc(c.source_url || source.url)}" rel="noopener nofollow">${esc(c.attribution || source.name)}</a>${c.license_id ? ` · ${esc(c.license_id)}` : ''}</p>` : ''}
${pub.author && c.origin === 'community' ? `<p class="attribution">${esc(t(lang, 'by'))} ${esc(pub.author)}</p>` : ''}
${G ? `<section class="section about-mech" aria-labelledby="mech-h"><h2 id="mech-h">${esc(t(lang, 'mech_' + pub.mechanism))}</h2><p>${esc(t(lang, 'mechhelp_' + pub.mechanism))} <a href="${href(lang, 'guide', '/' + G.slug)}">${esc(GUIDE[lang].guide_link)}</a></p>
${G.intro ? `<p>${esc(G.intro[G.intro.length - 1])}</p>` : ''}
${G.example && G.example.answer !== String(c.answer || '').toUpperCase() ? `<h3>${esc(GUIDE[lang].example_t)}</h3>${tryWidget(G.example, lang)}` : ''}
${lang === 'es' && MECH_ARTICLE[pub.mechanism] ? `<p><a href="${P('articles')}/${MECH_ARTICLE[pub.mechanism]}">→ Leer artículo completo sobre ${esc(t(lang, 'mech_' + pub.mechanism).toLowerCase())}</a></p>` : ''}</section>` : ''}
${lang === 'es' ? `<section class="section prose" aria-labelledby="how-h"><h2 id="how-h">Cómo resolver este críptico</h2><p>Este críptico es de tipo <strong>${esc(t(lang, 'mech_' + pub.mechanism))}</strong>, nivel ${esc(t(lang, 'diff_' + pub.difficulty).toLowerCase())}. Para resolverlo, buscá primero la parte de la pista que funciona como definición (está al principio o al final de la frase) y luego identificá el indicador del mecanismo. El número entre paréntesis indica cuántas letras tiene la respuesta.</p><p>Si te trabás, el juego tiene ayudas progresivas: la primera te marca la definición, la segunda te da la letra inicial. La explicación completa aparece después de resolver o de pedir la solución.</p><p>¿Recién empezás con los crípticos? El artículo <a href="${P('articles')}/cripticos-para-principiantes">crípticos para principiantes</a> explica todo desde cero, y <a href="${P('articles')}/como-resolver-tu-primer-criptico">cómo resolver tu primer críptico</a> te lleva paso a paso.</p></section>` : ''}
${related.length ? `<section class="section" aria-labelledby="rel-h"><h2 id="rel-h">${esc(GUIDE[lang] ? GUIDE[lang].related_t : t(lang, 'try_more'))}</h2><ul class="clue-list">${related.map((x) => clueRow(x, lang, cats)).join('')}</ul></section>` : ''}`,
      });
    }));

    // ── Proponer ──
    r.get(P('contribute'), a(async (req, res) => {
      const db = req.app.locals.db;
      const steps = ['sent', 'pending', 'in_review', 'needs_changes', 'approved', 'published'];
      render(req, res, {
        page: 'contribute', path: P('contribute'), alternates: altFor('contribute'), title: t(lang, 'contribute_title'),
        boot: { categories: await db.all('SELECT slug, name_es, name_en FROM categories WHERE enabled = 1 ORDER BY slug') },
        body: `<header class="page-head"><p class="eyebrow">${esc(t(lang, 'nav_contribute'))}</p><h1>${esc(t(lang, 'contribute_title'))}</h1><p class="lead">${esc(t(lang, 'contribute_lead'))}</p></header>
<div class="contribute">
  <section id="contribute-root">${skeleton}</section>
  <aside class="aside-card" aria-labelledby="pub-t"><h2 id="pub-t">${esc(t(lang, 'c_aside_t'))}</h2><p>${esc(t(lang, 'c_aside'))}</p>
    <ol class="timeline">${steps.map((s) => `<li class="${s === 'needs_changes' ? 'branch' : ''}"><span><b>${esc(t(lang, s === 'sent' ? 'st_sent' : 'st_' + s))}</b>${esc(t(lang, 'st_' + s + '_d'))}</span></li>`).join('')}</ol>
    <p class="small"><a href="${P('submission')}">${esc(t(lang, 'status_title'))} →</a></p>
  </aside>
</div>`,
      });
    }));

    r.get(P('submission'), (req, res) => render(req, res, {
      page: 'submission', path: P('submission'), alternates: altFor('submission'), title: t(lang, 'status_title'), noindex: true,
      body: `<header class="page-head"><p class="eyebrow">${esc(t(lang, 'nav_contribute'))}</p><h1>${esc(t(lang, 'status_title'))}</h1><p class="lead">${esc(t(lang, 'status_lead'))}</p></header><section id="submission-root" class="sub-view"></section>`,
    }));

    // ── Cómo jugar: lecciones con ejemplos resolubles ──
    r.get(P('help'), (req, res) => render(req, res, {
      page: 'help', path: P('help'), alternates: altFor('help'), title: t(lang, 'help_title'), ...seo(lang, 'help'),
      body: `<header class="page-head"><p class="eyebrow">${esc(t(lang, 'nav_help'))}</p><h1>${esc(t(lang, 'help_title'))}</h1><p class="lead">${esc(t(lang, 'help_lead'))}</p></header>
<div class="lessons">${CONTENT.LESSONS[lang].map((l, i) => `<section class="lesson" aria-labelledby="l${i}">
  <div class="lesson-num"><small>${esc(l.kicker)}</small></div>
  <div class="body"><h2 id="l${i}">${esc(l.title)}</h2><p>${esc(l.text)}</p>
    ${l.signals ? `<p class="small muted signals-label">${esc(t(lang, 'lesson_signals'))}</p><ul class="signals">${l.signals.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    ${l.tries.map((x) => tryWidget(x, lang, { label: t(lang, 'lesson_try') })).join('')}
  </div></section>`).join('')}</div>
<section class="section"><article class="prose">${CONTENT[lang].help}</article></section>
${GUIDE[lang] ? `<section class="banner section"><div><h2>${esc(GUIDE[lang].title)}</h2><p>${esc(GUIDE[lang].lead)}</p></div><a class="btn" href="${P('guide')}">${esc(t(lang, 'nav_guide'))}</a></section>` : ''}
${FAQ[lang] ? `<p class="section"><a class="link-btn" href="${P('faq')}">${esc(FAQ[lang].title)} →</a></p>` : ''}
<section class="banner"><div><h2>${esc(t(lang, 'try_more'))}</h2><p>${esc(t(lang, 'play_lead'))}</p></div><a class="btn" href="${P('play')}">${esc(t(lang, 'home_cta'))}</a></section>`,
    }));

    // ── Preguntas frecuentes (FAQPage: respuestas citables por buscadores y asistentes) ──
    const F = FAQ[lang];
    if (F) {
      const NAMES = { play: t(lang, 'nav_play'), daily: t(lang, 'nav_daily'), help: t(lang, 'help_title'), guide: GUIDE[lang] ? GUIDE[lang].title : t(lang, 'nav_help'), plus: 'Plus', contribute: t(lang, 'nav_contribute'), arena: t(lang, 'nav_arena') };
      r.get(P('faq'), (req, res) => {
        const siteUrl = req.app.locals.config.siteUrl;
        render(req, res, {
          page: 'faq', path: P('faq'), alternates: { [lang]: P('faq') }, title: F.title, seoTitle: F.seoTitle, description: F.description,
          jsonLd: { '@context': 'https://schema.org', '@graph': [
            { '@type': 'FAQPage', mainEntity: F.items.map(([q, ans]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: faqText(ans, (rt) => `(${siteUrl}${P(rt)})`) } })) },
            breadcrumbs(siteUrl, [[t(lang, 'nav_help'), P('help')], [F.title, P('faq')]]),
          ] },
          body: `<nav class="crumbs" aria-label="Ruta"><a href="${P('help')}">${esc(t(lang, 'nav_help'))}</a></nav>
<header class="page-head"><h1>${esc(F.title)}</h1><p class="lead">${esc(F.lead)}</p></header>
<article class="prose faq">${F.items.map(([q, ans]) => `<h2>${esc(q)}</h2>
<p>${faqText(esc(ans), (rt) => `<a href="${P(rt)}">${esc(NAMES[rt] || rt)}</a>`)}</p>`).join('\n')}</article>
<section class="banner section"><div><h2>${esc(t(lang, 'try_more'))}</h2><p>${esc(t(lang, 'play_lead'))}</p></div><a class="btn" href="${P('play')}">${esc(t(lang, 'home_cta'))}</a></section>`,
        });
      });
    }

    // ── Artículos: contenido editorial largo (historia, método, glosario, escritura) ──
    const AR = ARTICLES[lang];
    if (AR) {
      const fmtDate = (d) => d.split('-').reverse().join('/');
      const card = (x) => `<li><a href="${P('articles')}/${x.slug}"><span class="name">${esc(x.title)}</span><span class="n">${esc(AR.minutes(x.minutes))}</span><span class="what">${esc(x.summary)}</span></a></li>`;
      r.get(P('articles'), (req, res) => {
        const siteUrl = req.app.locals.config.siteUrl;
        render(req, res, {
          page: 'articles', path: P('articles'), alternates: { [lang]: P('articles') }, title: AR.title, seoTitle: AR.seoTitle, description: AR.description,
          jsonLd: { '@context': 'https://schema.org', '@graph': [
            { '@type': 'CollectionPage', name: AR.title, description: AR.description, inLanguage: lang,
              hasPart: AR.items.map((x) => ({ '@type': 'Article', headline: x.title, url: siteUrl + P('articles') + '/' + x.slug })) },
            breadcrumbs(siteUrl, [[t(lang, 'nav_help'), P('help')], [AR.title, P('articles')]])] },
          body: `<header class="page-head"><p class="eyebrow">${esc(t(lang, 'footer_learn'))}</p><h1>${esc(AR.title)}</h1><p class="lead">${esc(AR.lead)}</p></header>
<ul class="mech-index article-index">${AR.items.map(card).join('')}</ul>
<section class="banner section"><div><h2>${esc(GUIDE[lang] ? GUIDE[lang].title : t(lang, 'help_title'))}</h2><p>${esc(GUIDE[lang] ? GUIDE[lang].lead : t(lang, 'help_lead'))}</p></div><a class="btn" href="${GUIDE[lang] ? P('guide') : P('help')}">${esc(t(lang, GUIDE[lang] ? 'nav_guide' : 'nav_help'))}</a></section>`,
        });
      });
      for (const x of AR.items) {
        r.get(`${P('articles')}/${x.slug}`, (req, res) => {
          const siteUrl = req.app.locals.config.siteUrl;
          const others = AR.items.filter((o) => o !== x).slice(0, 3);
          render(req, res, {
            page: 'article', path: `${P('articles')}/${x.slug}`, alternates: { [lang]: `${P('articles')}/${x.slug}` }, title: x.title, seoTitle: x.seoTitle, description: x.description,
            jsonLd: { '@context': 'https://schema.org', '@graph': [
              { '@type': 'Article', headline: x.title, description: x.description, inLanguage: lang, datePublished: x.date, dateModified: x.date,
                wordCount: blocksText(x.body).split(/\s+/).filter(Boolean).length, isAccessibleForFree: true, mainEntityOfPage: siteUrl + P('articles') + '/' + x.slug,
                author: { '@type': 'Organization', '@id': siteUrl + '/#org', name: req.app.locals.config.siteName },
                publisher: { '@type': 'Organization', '@id': siteUrl + '/#org', name: req.app.locals.config.siteName, logo: { '@type': 'ImageObject', url: siteUrl + '/icon-512.png' } } },
              breadcrumbs(siteUrl, [[AR.title, P('articles')], [x.title, P('articles') + '/' + x.slug]])] },
            body: `<nav class="crumbs" aria-label="Ruta"><a href="${P('articles')}">${esc(AR.title)}</a></nav>
<article class="prose article">
<h1>${esc(x.title)}</h1>
<p class="small muted">${esc(AR.by)} · ${esc(AR.updated)} <time datetime="${x.date}">${fmtDate(x.date)}</time> · ${esc(AR.minutes(x.minutes))}</p>
${blocksHtml(x.body, lang)}
</article>
<section class="banner section"><div><h2>${esc(AR.play_t)}</h2><p>${esc(AR.play_txt)}</p></div><a class="btn" href="${P('play')}">${esc(t(lang, 'home_cta'))}</a></section>
<section class="section" aria-labelledby="more-art"><h2 id="more-art">${esc(AR.more_t)}</h2><ul class="mech-index article-index">${others.map(card).join('')}</ul></section>`,
          });
        });
      }
    }

    // ── Quiénes somos y contacto ──
    const AB = ABOUT[lang];
    if (AB) {
      for (const key of ['about', 'contact']) {
        const D = AB[key];
        r.get(P(key), (req, res) => {
          const siteUrl = req.app.locals.config.siteUrl;
          const email = LEGAL.OWNER && LEGAL.OWNER.email;
          render(req, res, {
            page: key, path: P(key), alternates: { [lang]: P(key) }, title: D.title, seoTitle: D.seoTitle, description: D.description,
            jsonLd: { '@context': 'https://schema.org', '@graph': [
              { '@type': key === 'about' ? 'AboutPage' : 'ContactPage', name: D.title, description: D.description, inLanguage: lang, url: siteUrl + P(key),
                about: { '@id': siteUrl + '/#org' } },
              { '@type': 'Organization', '@id': siteUrl + '/#org', name: req.app.locals.config.siteName, url: siteUrl, logo: siteUrl + '/icon-512.png', sameAs: SAME_AS,
                ...(email ? { email, contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email, availableLanguage: ['es'] } } : {}) }] },
            body: `<header class="page-head"><p class="eyebrow">${esc(req.app.locals.config.siteName)}</p><h1>${esc(D.title)}</h1><p class="lead">${esc(D.lead)}</p></header>
<article class="prose">${blocksHtml(D.body, lang, { email: email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : esc(t(lang, 'nav_contribute')) })}</article>
<section class="banner section"><div><h2>${esc(t(lang, 'try_more'))}</h2><p>${esc(t(lang, 'play_lead'))}</p></div><a class="btn" href="${P('play')}">${esc(t(lang, 'home_cta'))}</a></section>`,
          });
        });
      }
    }

    // ── Guía de mecanismos: índice y una página por mecanismo ──
    const G = GUIDE[lang];
    if (G) {
      const site = (req) => req.app.locals.config.siteUrl;
      const countsFor = (db) => STATS.mechanismCounts(db, lang);
      r.get(P('guide'), a(async (req, res) => {
        const counts = await countsFor(req.app.locals.db);
        render(req, res, {
          page: 'guide', path: P('guide'), alternates: { [lang]: P('guide') }, title: G.title, seoTitle: G.seoTitle, description: G.description,
          jsonLd: { '@context': 'https://schema.org', '@graph': [
            { '@type': 'Article', headline: G.title, description: G.description, inLanguage: lang, isAccessibleForFree: true },
            breadcrumbs(site(req), [[t(lang, 'nav_help'), P('help')], [G.title, P('guide')]])] },
          body: `<header class="page-head"><p class="eyebrow">${esc(t(lang, 'nav_help'))}</p><h1>${esc(G.title)}</h1><p class="lead">${esc(G.lead)}</p></header>
<ul class="mech-index">${MECHS.filter((m) => G.mechs[m]).map((m) => `<li><a href="${P('guide')}/${G.mechs[m].slug}"><span class="name">${esc(t(lang, 'mech_' + m))}</span><span class="n">${counts[m] ? esc(plural(lang, counts[m], 'n_clue', 'n_clues')) : ''}</span><span class="what">${esc(t(lang, 'mechhelp_' + m))}</span></a></li>`).join('')}</ul>
${G.abbr ? `<section class="banner section"><div><h2>${esc(G.abbr.title)}</h2><p>${esc(G.abbr.lead)}</p></div><a class="btn" href="${P('guide')}/${G.abbr.slug}">${esc(G.abbr.title)}</a></section>` : ''}
<section class="banner section"><div><h2>${esc(t(lang, 'help_title'))}</h2><p>${esc(t(lang, 'help_lead'))}</p></div><a class="btn" href="${P('help')}">${esc(t(lang, 'nav_help'))}</a></section>`,
        });
      }));
      if (G.abbr) {
        const A = G.abbr; const path = `${P('guide')}/${A.slug}`;
        r.get(path, (req, res) => render(req, res, {
          page: 'guide', path, alternates: { [lang]: path }, title: A.title, seoTitle: A.seoTitle, description: A.description,
          jsonLd: { '@context': 'https://schema.org', '@graph': [
            { '@type': 'Article', headline: A.title, description: A.description, inLanguage: lang, isAccessibleForFree: true },
            breadcrumbs(site(req), [[t(lang, 'nav_help'), P('help')], [G.title, P('guide')], [A.title, path]])] },
          body: `<nav class="crumbs" aria-label="Ruta"><a href="${P('guide')}">${esc(G.title)}</a> / ${esc(A.title)}</nav>
<header class="page-head"><p class="eyebrow">${esc(G.title)}</p><h1>${esc(A.title)}</h1><p class="lead">${esc(A.lead)}</p></header>
<article class="prose"><p>${esc(A.tip)}</p></article>
${A.groups.map(([name, rows], i) => `<section class="section" aria-labelledby="ab${i}"><h2 id="ab${i}">${esc(name)}</h2>
<table class="abbr-table"><thead><tr><th scope="col">${esc(A.word_t)}</th><th scope="col">${esc(A.abbr_t)}</th></tr></thead><tbody>${rows.map(([w, v]) => `<tr><td>${esc(w)}</td><td><strong>${esc(v)}</strong></td></tr>`).join('')}</tbody></table></section>`).join('')}
<section class="banner section"><div><h2>${esc(t(lang, 'mech_container'))}</h2><p>${esc(t(lang, 'mechhelp_container'))}</p></div><a class="btn" href="${P('guide')}/${G.mechs.container.slug}">${esc(t(lang, 'nav_guide'))}</a></section>`,
        }));
      }
      for (const m of MECHS.filter((x) => G.mechs[x])) {
        const M = G.mechs[m];
        const path = `${P('guide')}/${M.slug}`;
        const words = [...new Set(M.ind.flatMap((k) => (lang === 'es' ? ES_INDICATORS[k] || [] : [])))];
        r.get(path, a(async (req, res) => {
          const db = req.app.locals.db;
          const [rows, cats, counts] = await Promise.all([
            db.all("SELECT * FROM clues WHERE status = 'published' AND language_code = ? AND mechanism = ? ORDER BY difficulty, published_at DESC LIMIT 10", [lang, m]),
            db.all('SELECT * FROM categories WHERE enabled = 1'), countsFor(db)]);
          const name = t(lang, 'mech_' + m);
          render(req, res, {
            page: 'guide', path, alternates: { [lang]: path }, title: name, seoTitle: M.seoTitle, description: M.description,
            jsonLd: { '@context': 'https://schema.org', '@graph': [
              { '@type': 'Article', headline: M.seoTitle.split(' | ')[0], description: M.description, inLanguage: lang, isAccessibleForFree: true },
              breadcrumbs(site(req), [[t(lang, 'nav_help'), P('help')], [G.title, P('guide')], [name, path]])] },
            body: `<nav class="crumbs" aria-label="Ruta"><a href="${P('guide')}">${esc(G.title)}</a> / ${esc(name)}</nav>
<header class="page-head"><p class="eyebrow">${esc(G.title)}</p><h1>${esc(M.seoTitle.split(' | ')[0])}</h1></header>
<article class="prose">${M.intro.map((x) => `<p>${esc(x)}</p>`).join('')}</article>
<section class="section" aria-labelledby="ex-h"><h2 id="ex-h">${esc(G.example_t)}</h2>${tryWidget(M.example, lang)}</section>
${words.length ? `<section class="section" aria-labelledby="ind-h"><h2 id="ind-h">${esc(G.indicators_t)}</h2><p class="small muted">${esc(G.indicators_note)}</p><ul class="signals">${words.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></section>` : ''}
${rows.length ? `<section class="section" aria-labelledby="more-h"><h2 id="more-h">${esc(G.more_t)}</h2><ul class="clue-list">${rows.map((x) => clueRow(x, lang, cats)).join('')}</ul>
<p><a class="btn" href="${P('archive')}?mechanism=${m}">${esc(G.all_t)}${counts[m] ? ` (${counts[m]})` : ''}</a></p></section>` : ''}
<nav class="section" aria-labelledby="oth-h"><h2 id="oth-h">${esc(G.others_t)}</h2><ul class="signals">${MECHS.filter((x) => x !== m && G.mechs[x]).map((x) => `<li><a href="${P('guide')}/${G.mechs[x].slug}">${esc(t(lang, 'mech_' + x))}</a></li>`).join('')}</ul></nav>`,
          });
        }));
      }
    }

    // Términos y privacidad: si hay una versión aprobada y publicada en la base, se muestra esa.
    for (const key of ['privacy', 'terms', 'credits']) {
      r.get(P(key), a(async (req, res) => {
        const v = key !== 'credits' && lang === 'es' ? await require('../services/company').publicLegal(req.app.locals.db, key) : null;
        render(req, res, {
          page: key, path: P(key), alternates: altFor(key), title: v ? legalTitle(v.body) : t(lang, key + '_title'),
          body: v ? legalPage(lang, key, v) : `<article class="prose"><h1>${esc(t(lang, key + '_title'))}</h1>${CONTENT[lang][key]}</article>`,
        });
      }));
    }

    // ── Documentos legales publicados ──
    if (lang === 'es') {
      const pathOf = (doc) => (doc === 'terms' ? P('terms') : doc === 'privacy' ? P('privacy') : `${P('legal')}/${doc}`);
      r.get(P('legal'), a(async (req, res) => {
        const company = require('../services/company');
        const docs = [];
        for (const doc of LEGAL.PUBLIC) { const v = await company.publicLegal(req.app.locals.db, doc); if (v) docs.push([doc, legalTitle(v.body)]); }
        render(req, res, {
          page: 'legal', path: P('legal'), alternates: { es: P('legal') }, title: 'Información legal',
          body: `<header class="page-head"><h1>Información legal</h1><p class="lead">Las reglas de Play Crípticos y cómo cuidamos tus datos, en todos los países.</p></header>
<ul class="legal-index">${[['terms', t(lang, 'terms_title')], ['privacy', t(lang, 'privacy_title')], ...docs.filter(([d]) => d !== 'terms' && d !== 'privacy')].map(([d, name]) => `<li><a href="${pathOf(d)}">${esc(name)}</a></li>`).join('')}
<li><a href="${P('credits')}">${esc(t(lang, 'credits_title'))}</a></li></ul>`,
        });
      }));
      r.get(`${P('legal')}/:doc`, a(async (req, res, next) => {
        const doc = req.params.doc;
        if (!LEGAL.PUBLIC.includes(doc)) return next();
        if (doc === 'terms' || doc === 'privacy') return res.redirect(301, pathOf(doc));
        const v = await require('../services/company').publicLegal(req.app.locals.db, doc);
        if (!v) return next();
        render(req, res, { page: 'legal', path: pathOf(doc), alternates: { es: pathOf(doc) }, title: legalTitle(v.body), body: legalPage(lang, doc, v) });
      }));
    }


    const PT = PTEXT[lang];
    r.get(P('profile'), (req, res) => render(req, res, {
      page: 'profile', path: P('profile'), alternates: altFor('profile'), title: t(lang, 'nav_profile'), noindex: true,
      boot: { ptext: PT, achGroups: Object.fromEntries(PROFILE.ACHIEVEMENTS.map((x) => [x.family, x.group])), avatars: { glyphs: PROFILE.AVATAR_GLYPHS, plus: PROFILE.PLUS_GLYPHS, tones: PROFILE.AVATAR_TONES } },
      scripts: ['/js/profile.js'],
      body: `<section id="profile-root" class="profile" aria-live="polite"><h1 class="sr-only">${esc(t(lang, 'nav_profile'))}</h1>${skeleton}</section>
<noscript><p class="notice">${esc(lang === 'es' ? 'Tu perfil necesita JavaScript activado.' : 'Your profile needs JavaScript enabled.')}</p></noscript>`,
    }));

    // Perfil público: solo lo que la persona eligió mostrar. No se indexa.
    r.get(`/${lang}/u/:username`, a(async (req, res) => {
      const pub = await PROFILE.publicProfile(req.app.locals.db, req.params.username);
      const path = `/${lang}/u/${encodeURIComponent(req.params.username)}`;
      if (!pub) {
        return res.status(404).send(layout({ lang, config: req.app.locals.config, page: 'public-profile', path, noindex: true, title: PT.pub_private,
          body: `<section class="lost"><h1>${esc(PT.pub_private)}</h1><div class="hero-actions"><a class="btn primary big" href="${P('play')}">${esc(t(lang, 'home_cta'))}</a></div></section>` }));
      }
      const m = /^(.+)-([0-7])$/.exec(pub.avatar || '');
      const glyph = m ? m[1] : (pub.name[0] || '?').toUpperCase();
      const levelName = pub.level ? PT.level_names[pub.level - 1] : null;
      const country = pub.country ? (() => { try { return new Intl.DisplayNames([lang], { type: 'region' }).of(pub.country); } catch { return pub.country; } })() : null;
      const langName = (c) => ({ es: 'Español', en: 'English' }[c] || c.toUpperCase());
      const items = [
        pub.level ? [PT.pub_level, `${pub.level} · ${levelName}`] : null,
        pub.unique_solved !== undefined ? [PT.pub_solved, String(pub.unique_solved)] : null,
        pub.streaks ? [PT.pub_streak, String(pub.streaks.current)] : null,
        pub.streaks ? [PT.pub_best, String(pub.streaks.best)] : null,
        pub.languages && pub.languages.length ? [PT.pub_langs, pub.languages.map(langName).join(' · ')] : null,
        country ? [PT.pub_country, country] : null,
      ].filter(Boolean);
      const achName = (code) => { const x = /^(.+)_(\d+)$/.exec(code); return x ? `${PT.ach[x[1]][0]} · ${x[2]}` : code; };
      res.set('Cache-Control', 'no-store');
      render(req, res, {
        page: 'public-profile', path, noindex: true, title: PT.pub_title.replace('{n}', pub.name),
        body: `<article class="pub-profile">
  <header class="pf-head"><div class="pf-id"><span class="pf-avatar big av-${m ? m[2] : 'x'}" aria-hidden="true">${esc(glyph)}</span>
    <div><p class="eyebrow">${esc(t(lang, 'nav_profile'))}</p><h1>${esc(pub.name)}${pub.plus ? ' <span class="plus-badge" title="Plus">Plus</span>' : ''}</h1><p class="pf-meta">@${esc(pub.username)}</p></div></div>
  ${items.length ? `<dl class="pf-quick">${items.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}</header>
  ${pub.badges && pub.badges.length ? `<section class="pf-sec"><h2>${esc(PT.pub_badges)}</h2><ul class="mini-ach">${pub.badges.map((b) => `<li><svg class="badge on" viewBox="0 0 48 48" width="40" height="40" aria-hidden="true"><path class="b-shape" d="M24 3a21 21 0 1 1 0 42a21 21 0 1 1 0-42z"/><path class="b-glyph" d="M15 25l6 6 12-13"/></svg><span><b>${esc(achName(b.code))}</b><span class="small muted">${esc(b.earned_on)}</span></span></li>`).join('')}</ul></section>` : ''}
  <p class="small muted">${esc(PT.pub_note)}</p>
  <p><a class="btn primary" href="${P('play')}">${esc(t(lang, 'home_cta'))}</a></p>
</article>`,
      });
    }));

    // Resultado compartido: la tarjeta y un enlace para jugar el mismo críptico.
    r.get(`/${lang}/r/:token`, a(async (req, res) => {
      const c = await PROFILE.sharedCard(req.app.locals.db, req.params.token);
      const path = `/${lang}/r/${encodeURIComponent(req.params.token)}`;
      if (!c) {
        return res.status(404).send(layout({ lang, config: req.app.locals.config, page: 'share', path, noindex: true, title: '404',
          body: `<section class="lost"><h1>${esc(t(lang, 'not_found'))}</h1><div class="hero-actions"><a class="btn primary big" href="${P('play')}">${esc(t(lang, 'home_cta'))}</a></div></section>` }));
      }
      const x = cardText(c, lang);
      const img = `/api/share/${encodeURIComponent(req.params.token)}.svg?lang=${lang}`;
      const clueLang = UI_LANGS.includes(c.language) ? c.language : lang;
      res.set('Cache-Control', 'no-store');
      render(req, res, {
        page: 'share', path, noindex: true, title: `${x.result} · ${c.clue}`, description: `${x.result} · ${c.clue}`,
        ogImage: req.app.locals.config.siteUrl + img,
        body: `<article class="share-page">
  <p class="eyebrow">${esc(x.result)}</p>
  <img class="share-card" src="${esc(img)}" width="1200" height="630" alt="${esc(x.result + ' — ' + c.clue + ' — ' + x.meta + (x.answer ? ' — ' + x.answer : ''))}">
  <p class="clue-text">${clueWithEnum(c.clue)}</p>
  <p class="small muted">${esc(x.meta)}${c.attempts && c.result === 'solved' ? ' · ' + esc(c.attempts === 1 ? PT.card_attempt : PT.card_attempts.replace('{n}', c.attempts)) : ''}</p>
  ${x.answer ? `<p><b>${esc(x.answer)}</b></p>` : ''}
  <p><a class="btn primary big" href="${href(clueLang, 'clue', '/' + encodeURIComponent(c.slug))}">${esc(PT.card_play)}</a></p>
  <p class="small muted">${esc(PT.card_note)}</p>
</article>`,
      });
    }));

    // ── Baja de correos (docs/EMAIL.md): el enlace firmado de cada correo la deja guardada. ──
    if (lang === 'es') r.get(`/${lang}/correos/baja`, a(async (req, res) => {
      const ok = await require('../services/trial-email').unsubscribe(req.app.locals.db, req.app.locals.config, String(req.query.u || ''), String(req.query.t || ''));
      res.set('Cache-Control', 'no-store');
      res.status(ok ? 200 : 400);
      render(req, res, {
        page: 'unsubscribe', path: `/${lang}/correos/baja`, noindex: true, title: ok ? 'Listo, no te escribimos más' : 'Enlace no válido',
        body: `<section class="lost"><h1>${ok ? 'Listo, no te escribimos más' : 'Este enlace no es válido'}</h1>
<p>${ok ? 'No vas a recibir más correos de Play Crípticos. Tu cuenta sigue igual.' : `Si querés dejar de recibir correos, escribinos a playcripticos@gmail.com.`}</p>
<div class="hero-actions"><a class="btn primary big" href="${P('play')}">${esc(t(lang, 'home_cta'))}</a></div></section>`,
      });
    }));

    // ── Plus: plan pago (mensual o anual). Sin anuncios en esta página. Ver docs/PLUS.md. ──
    r.get(P('plus'), async (req, res, next) => { try {
      const PLUS = require('../services/plus');
      const isPlus = PLUS.isPlus(req.user);
      // Prueba gratis: sin Plus se juega el primero de la tanda del día (growth.plus_taste).
      const taste = !isPlus && await getSetting(req.app.locals.db, 'growth.plus_taste');
      const m = PLUS.PLANS.monthly; const y = PLUS.PLANS.yearly;
      // Prueba gratis sin tarjeta (growth.plus_trial_days): la página la ofrece primero. El estado exacto
      // (si la cuenta ya la usó o tiene una suscripción) lo completa /js/plus.js con /api/billing/plus.
      const trialDays = isPlus ? 0 : await PLUS.trialDays(req.app.locals.db);
      const inTrial = isPlus && !!req.user.plus_trial_at;
      const trialUsed = !isPlus && !!(req.user && req.user.plus_trial_at);
      const freeLimit = Math.floor(Number(await getSetting(req.app.locals.db, 'growth.free_daily_limit')) || 0);
      const perks = [
        ...(freeLimit > 0 ? [['Jugá ilimitado', `Sin Plus tenés ${freeLimit} crípticos gratis por día en el modo libre. Con Plus jugás todos los que quieras, todos los días.`]] : []),
        ['10 crípticos difíciles nuevos cada día', 'Una tanda exclusiva de 10 crípticos de dificultad 4 y 5 por día, para cuando el gratis ya te queda corto. Más de 3.600 por año.'],
        ['Tu nivel contra la comunidad', 'Mirá tus aciertos, tiempos y pistas al lado de los de todos los jugadores, por dificultad, y fijate dónde mejorar.'],
        ['Tu racha, protegida', 'Si un día no podés jugar, Plus lo cubre solo y tu racha sigue: hasta 2 días por mes, sin hacer nada.'],
        ['Cero anuncios', 'Jugá sin publicidad en todo el sitio, en cualquier dispositivo donde entres con tu cuenta.'],
        ['Hacés crecer los crípticos en español', 'Play Crípticos es un proyecto independiente, sin inversores. Cada suscripción paga crípticos nuevos y revisados a mano.'],
        ['Insignia y avatares Plus', 'La insignia Plus en tu perfil y en los rankings, y avatares exclusivos.'],
      ];
      const trialCta = trialDays ? (req.user
        ? `<button class="btn primary big" type="button" id="plus-trial-start" data-days="${trialDays}">Probá Plus ${trialDays} días gratis</button>`
        : `<a class="btn primary big" href="${esc(href(lang, 'account'))}?next=${encodeURIComponent(P('plus'))}&amp;via=plus_trial">Creá tu cuenta y probá ${trialDays} días gratis</a>`)
        + `<p class="small muted">Sin tarjeta y sin nada que cancelar: a los ${trialDays} días volvés solo al plan gratis.</p><p class="field-error" role="alert" id="plus-trial-error"></p>` : '';
      const founder = await PLUS.founderOffer(req.app.locals.db, req.app.locals.config, req.user);
      const shields = Number(await getSetting(req.app.locals.db, 'growth.plus_streak_shields')) || 0;
      if (shields !== 2) perks.forEach((x) => { if (x[0] === 'Tu racha, protegida') x[1] = shields ? x[1].replace('hasta 2 días', `hasta ${shields} ${shields === 1 ? 'día' : 'días'}`) : ''; });
      const perksShown = perks.filter((x) => x[1]);
      const fmtDay = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'long', timeZone: 'UTC' });
      const founderCard = founder.available && (!isPlus || inTrial) ? `<article class="plan founder" data-plan="founder"><p class="tag-best">Oferta de lanzamiento · ${founder.left < founder.slots ? `quedan ${founder.left} de ${founder.slots} lugares` : `solo ${founder.slots} lugares`}</p><h3>Fundador</h3><p class="price"><b>${esc(founder.price)}</b> una sola vez</p><p class="muted small">Plus para siempre, sin renovaciones. Solo hasta el ${esc(fmtDay(founder.until))} o hasta que se terminen los ${founder.slots} lugares.</p><div class="plan-cta"></div></article>` : '';
      const h1 = isPlus ? (inTrial ? 'Tu prueba de Plus' : 'Tu Plus') : trialUsed ? 'Tu prueba de Plus terminó' : freeLimit > 0 ? 'Jugá ilimitado, sin anuncios.' : 'Más desafío, cero anuncios.';
      const lead = isPlus
        ? (inTrial ? `Tenés Plus gratis hasta el ${new Date(req.user.plus_until).toLocaleDateString('es', { day: 'numeric', month: 'long', timeZone: 'UTC' })}. Jugá tus 10 crípticos difíciles de hoy y mirá cómo te va contra la comunidad. Si te gusta, seguí desde USD 1 por mes.`
          : '¡Gracias por apoyar Play Crípticos! Acá tenés tus 10 crípticos Plus de hoy y cómo te va contra la comunidad.')
        : trialUsed ? 'Los 10 crípticos difíciles de cada día te esperan. Seguí con Plus desde USD 1 por mes (plan anual): menos que un café.'
        : freeLimit > 0 ? `Jugar sigue siendo gratis: ${freeLimit} crípticos por día. Plus es para quienes quieren más: crípticos ilimitados, 10 difíciles nuevos por día, tu nivel contra la comunidad y cero anuncios.`
        : 'Jugar sigue siendo gratis. Plus es para quienes quieren más: 10 crípticos difíciles nuevos por día, tu nivel contra la comunidad y cero anuncios.';
      res.set('Cache-Control', 'no-store');
      render(req, res, {
        page: 'plus', path: P('plus'), title: 'Play Crípticos Plus',
        description: `Play Crípticos Plus: 10 crípticos difíciles exclusivos por día, estadísticas contra la comunidad y sin anuncios. Probalo gratis; después ${m.price} por mes o ${y.price} por año.`,
        scripts: ['/js/plus.js'],
        body: `<header class="page-head plus-head"><p class="eyebrow"><span class="plus-badge">Plus</span></p>
<h1>${esc(h1)}</h1>
<p class="lead">${esc(lead)}</p>
${trialCta ? `<div class="plus-trial-cta" id="plus-trial">${trialCta}</div>` : ''}
${inTrial || trialUsed ? '<p><a class="btn primary" href="#plus-plans">Ver planes</a></p>' : ''}</header>
${isPlus ? `<section class="plus-daily"><h2>Crípticos Plus del día</h2><section class="game" id="game">${skeleton}</section></section>
<section class="plus-compare" id="plus-compare" aria-live="polite"></section>` : ''}
${taste ? `<section class="plus-daily plus-taste" id="probar"><h2>Probá gratis el Críptico Plus de hoy</h2>
<p class="muted">Uno de los 10 difíciles de hoy (dificultad 4 o 5), gratis para cualquier cuenta. Con Plus jugás los 10, todos los días.</p>
${req.user ? `<section class="game" id="game">${skeleton}</section>` : `<p><a class="btn primary" href="${esc(href(lang, 'account'))}?next=${encodeURIComponent(P('plus'))}&amp;via=plus_taste">Creá tu cuenta gratis y probalo</a></p>`}</section>` : ''}
<section class="plus-perks" aria-label="Qué incluye"><h2>Qué incluye Plus</h2><ul>${perksShown.map(([h, d]) => `<li><h3>${esc(h)}</h3><p>${esc(d)}</p></li>`).join('')}</ul></section>
<section class="plus-plans${founderCard ? ' has-founder' : ''}" id="plus-plans" aria-label="Planes">
  ${founderCard}
  <article class="plan best" data-plan="yearly"><p class="tag-best">El más elegido · ahorrás 33%</p><h3>Anual</h3><p class="price"><b>USD 1</b> / mes</p><p class="muted small">Un solo pago de ${esc(y.price)} por año: pagás 8 meses y tenés 12. Menos de 3 centavos por día.</p><div class="plan-cta"></div></article>
  <article class="plan" data-plan="monthly"><h3>Mensual</h3><p class="price"><b>${esc(m.price)}</b> / ${esc(m.per)}</p><p class="muted small">Cancelás cuando quieras.</p><div class="plan-cta"></div></article>
</section>
${isPlus ? '' : `<p class="plus-guarantee"><b>Garantía de 10 días:</b> si no te convence, escribinos y te devolvemos el pago completo. Cancelás cuando quieras, sin vueltas.</p>`}
<section class="plus-faq"><h2>Preguntas frecuentes</h2>
<details><summary>¿Cómo funciona la prueba gratis?</summary><p>Con un toque tu cuenta queda Plus durante unos días, sin tarjeta ni datos de pago. Cuando termina volvés solo al plan gratis: no hay nada que cancelar ni se cobra nada. Es una vez por cuenta.</p></details>
<details><summary>¿Cómo pago?</summary><p>Con tarjeta de crédito o débito a través de Polar, que procesa el pago e incluye los impuestos de tu país. Nosotros nunca vemos tus datos de pago.</p></details>
<details><summary>¿Puedo cancelar?</summary><p>Sí, cuando quieras, desde el enlace «Administrar o cancelar» de esta página o del correo de Polar. Seguís con Plus hasta el final del período que ya pagaste.</p></details>
<details><summary>¿Y si me arrepiento?</summary><p>Si nos escribís dentro de los 10 días del primer pago, te devolvemos ese pago completo.</p></details>
<details><summary>¿Cómo funciona la protección de racha?</summary><p>Tu racha cuenta los días seguidos en que jugás. Con Plus, si un día no jugás, ese día se cubre solo y la racha sigue (no suma, pero no se corta)${shields ? `, hasta ${shields} ${shields === 1 ? 'día' : 'días'} por mes` : ''}. Los días protegidos quedan aunque después dejes Plus.</p></details>
${founder.available ? `<details><summary>¿Qué es el plan Fundador?</summary><p>Un solo pago de ${esc(founder.price)} y tenés Plus para siempre: sin renovaciones ni cobros futuros. Es una oferta de lanzamiento para las primeras ${founder.slots} personas que apoyan el proyecto, hasta el ${esc(fmtDay(founder.until))}.</p></details>` : ''}
<details><summary>¿Da ventajas en torneos o duelos?</summary><p>No. Los torneos y duelos son iguales para todos: Plus no da puntos, pistas ni tiempo extra.</p></details>
</section>`,
      });
    } catch (e) { next(e); } });

    // ── Duelos y torneos ──
    const ARENA_BODY = (extra = '') => `<header class="page-head arena-head"><p class="eyebrow">${esc(t(lang, 'nav_arena'))}</p><h1>${esc(lang === 'es' ? 'Duelos y torneos' : 'Duels & tournaments')}</h1>
<p class="lead">${esc(lang === 'es' ? 'Desafiá a tus amigos o a quien quieras, sumá puntos por acertar rápido y anotate en el torneo semanal: un críptico nuevo por día.' : 'Challenge your friends, score points for fast answers and join the weekly tournament.')}</p></header>
${extra}<section id="arena-root" class="arena" aria-live="polite">${skeleton}</section>
<noscript><p class="notice">${esc(lang === 'es' ? 'Los duelos y torneos necesitan JavaScript.' : 'Duels and tournaments need JavaScript.')}</p></noscript>
${lang === 'es' ? `<section class="section arena-rules" aria-labelledby="arena-rules-t"><article class="prose">
<h2 id="arena-rules-t">Reglas de duelos y torneos</h2>
<p><strong>Duelos.</strong> Elegís a quién desafiar (un amigo o cualquiera que abra tu enlace), la cantidad de rondas (3 o 5) y la dificultad. Las dos personas resuelven los mismos crípticos, cada una a su ritmo, y gana quien suma más puntos.</p>
<p><strong>Torneo semanal.</strong> Empieza cada lunes a las 00:00 UTC y dura siete días, con un críptico nuevo por día que sube de dificultad a lo largo de la semana. Cada ronda se puede jugar el día que se abre y el siguiente. Hace falta anotarse y tener cuenta para aparecer en el ranking.</p>
<p><strong>Puntos.</strong> Acertar vale hasta 100 puntos: cada pista pedida descuenta 20 y cada intento fallido descuenta 10, con un mínimo de 20 si acertás. Además hay un bonus de velocidad de hasta 100 puntos: completo si resolvés en 10 segundos o menos y decreciente hasta los 3 minutos (una respuesta en menos de 3 segundos no suma bonus). Revelar la solución no suma.</p>
<p>Plus no da ninguna ventaja: los duelos y torneos son iguales para todos. Si recién empezás, practicá antes en <a href="${P('play')}">Jugar</a> o con el <a href="${P('daily')}">críptico del día</a>.</p>
</article></section>` : ''}`;
    r.get(P('arena'), (req, res) => render(req, res, {
      page: 'arena', path: P('arena'), alternates: altFor('arena'), title: t(lang, 'nav_arena'),
      description: lang === 'es' ? 'Duelos de crípticos contra tus amigos y un torneo semanal con ranking: puntos por acertar y por velocidad.' : undefined,
      scripts: ['/js/arena.js'], body: ARENA_BODY(),
    }));
    // Enlace de un desafío: lo abre quien fue desafiado (o cualquiera, si es abierto).
    r.get(`${P('arena')}/duelo/:token`, (req, res) => render(req, res, {
      page: 'arena', path: `${P('arena')}/duelo/${encodeURIComponent(req.params.token)}`, noindex: true,
      title: lang === 'es' ? 'Te desafiaron a un duelo' : 'You were challenged',
      description: lang === 'es' ? 'Te desafiaron a un duelo de crípticos en Play Crípticos. ¿Aceptás?' : undefined,
      boot: { duelToken: String(req.params.token).slice(0, 40) }, scripts: ['/js/arena.js'], body: ARENA_BODY(),
    }));
    // Página pública del torneo: ranking legible sin JavaScript (para compartir).
    r.get(`${P('tournament')}/:slug`, a(async (req, res, next) => {
      const tv = await require('../services/arena').tournamentBySlug(req.app.locals.db, req.params.slug, req.user, { limit: 50 });
      if (!tv) return next();
      const d = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
      const stateTxt = { live: 'En juego', upcoming: 'Empieza pronto', finished: 'Terminado', cancelled: 'Cancelado' }[tv.state] || '';
      const rows = tv.standings.items.map((x) => `<tr${x.me ? ' class="me"' : ''}><td>${x.rank}</td><td>${esc(x.name)}</td><td>${x.solved}</td><td><b>${x.points}</b></td></tr>`).join('');
      res.set('Cache-Control', 'no-store');
      render(req, res, {
        page: 'tournament', path: `${P('tournament')}/${encodeURIComponent(tv.slug)}`, title: tv.title,
        description: `${tv.title}: un críptico por día, puntos por acertar y por velocidad. ${tv.standings.players} inscriptos. Anotate gratis en Play Crípticos.`,
        boot: { tournamentSlug: tv.slug }, scripts: ['/js/arena.js'],
        body: `<header class="page-head arena-head"><p class="eyebrow">${esc(stateTxt)} · ${esc(d(tv.starts_on))} al ${esc(d(tv.ends_on))}</p><h1>${esc(tv.title)}</h1>
<p class="lead">Un críptico por día durante ${tv.days} días. Cada acierto suma hasta 200 puntos: 100 por resolverlo y hasta 100 más por la velocidad. Inscripción gratis con tu cuenta.</p></header>
<section id="arena-root" class="arena" aria-live="polite">
<div class="sheet"><h2>Ranking · ${tv.standings.players} ${tv.standings.players === 1 ? 'inscripto' : 'inscriptos'}</h2>
${rows ? `<table class="rank-table"><thead><tr><th>#</th><th>Jugador</th><th>Resueltos</th><th>Puntos</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">Todavía nadie sumó puntos. ¡Podés ser el primero!</p>'}
<p><a class="btn primary big" href="${P('arena')}">Jugar el torneo</a></p></div></section>`,
      });
    }));

    r.get(P('account'), (req, res) => render(req, res, {
      page: 'account', path: P('account'), alternates: altFor('account'), title: t(lang, 'account_title'), noindex: true,
      body: `<header class="page-head"><p class="eyebrow">${esc(t(lang, 'nav_account'))}</p><h1>${esc(t(lang, 'account_title'))}</h1><p class="lead">${esc(t(lang, 'account_lead'))}</p></header><section id="account-root"></section>`,
    }));
  }

  r.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    const lang = req.path.startsWith('/en') ? 'en' : 'es';
    res.status(404).send(layout({ lang, config: req.app.locals.config, page: 'notfound', path: req.path, noindex: true, title: '404',
      body: `<section class="lost"><p class="eyebrow">404</p><h1>${esc(t(lang, 'not_found'))}</h1><p class="lead">${esc(t(lang, 'not_found_lead'))}</p>
<div class="hero-actions"><a class="btn primary big" href="${href(lang, 'play')}">${esc(t(lang, 'home_cta'))}</a><a class="link-btn" href="${href(lang, 'archive')}">${esc(t(lang, 'home_explore'))}</a></div></section>` }));
  });

  return r;
};
