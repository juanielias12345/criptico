/* Play Crípticos: script público. Sin dependencias ni paso de compilación. */
(function () {
  'use strict';

  const BOOT = JSON.parse(document.getElementById('boot').textContent);
  const L = BOOT.lang;
  const S = BOOT.strings;
  const t = (k, vars) => { let s = S[k] || k; if (vars) for (const [a, b] of Object.entries(vars)) s = s.replace('{' + a + '}', b); return s; };
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k === 'style') n.style.cssText = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false && kid !== '') n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return n;
  };
  const svg = (paths, extra) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', extra || '1.6'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = paths; return s;
  };
  const IC = {
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    skip: '<path d="M5 6l7 6-7 6M13 6l7 6-7 6"/>',
    share: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 13v6h14v-6"/>',
    flag: '<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>',
    star: '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/>',
    redo: '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
  };
  const LICENSE_NAMES = { 'cc0-1.0': 'CC0 1.0', 'public-domain': L === 'es' ? 'dominio público' : 'public domain', 'cc-by-4.0': 'CC BY 4.0',
    'cc-by-sa-4.0': 'CC BY-SA 4.0', 'written-permission': L === 'es' ? 'permiso escrito del titular' : 'written permission' };
  const route = (key, rest) => '/' + L + (BOOT.routes[key] ? '/' + BOOT.routes[key] : '') + (rest || '');
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── Almacenamiento con consentimiento ──
  const store = {
    get(key) {
      try { return JSON.parse(localStorage.getItem(key) || sessionStorage.getItem(key) || 'null'); } catch (e) { return null; }
    },
    set(key, value, remember) {
      try {
        const v = JSON.stringify(value);
        if (remember) { localStorage.setItem(key, v); sessionStorage.removeItem(key); } else { sessionStorage.setItem(key, v); localStorage.removeItem(key); }
      } catch (e) { /* almacenamiento bloqueado: se usa solo en memoria */ }
    },
  };
  let memoryPrefs = null;
  // Solo se juega en español: una preferencia guardada con otro idioma vuelve a «es».
  const getPrefs = () => {
    const p = store.get('cripta.prefs') || memoryPrefs;
    if (p && p.choice && !/^es(-|$)/.test(p.choice)) p.choice = 'es';
    return p;
  };
  const setPrefs = (p) => { memoryPrefs = p; store.set('cripta.prefs', p, p.remember); };
  // Contadores de la sesión de juego (solo en esta pestaña).
  const session = {
    get() { try { return JSON.parse(sessionStorage.getItem('cripta.session') || 'null') || { seen: 0, solved: 0 }; } catch (e) { return { seen: 0, solved: 0 }; } },
    bump(k) { const s = this.get(); s[k]++; try { sessionStorage.setItem('cripta.session', JSON.stringify(s)); } catch (e) { /* sin almacenamiento */ } return s; },
  };

  // ── API ──
  let csrf = null;
  let me = null;
  const authReady = fetch('/api/auth/me', { credentials: 'same-origin' }).then((r) => r.json()).then((d) => { csrf = d.csrf; me = d.user; }).catch(() => {});
  async function api(path, opts) {
    await authReady;
    const o = Object.assign({ method: 'GET', credentials: 'same-origin', headers: {} }, opts || {});
    if (o.body !== undefined) { o.headers['content-type'] = 'application/json'; o.body = JSON.stringify(o.body); }
    if (csrf) o.headers['x-csrf-token'] = csrf;
    const res = await fetch(path, o);
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) { const err = new Error((data && data.message) || 'error'); err.status = res.status; err.data = data; throw err; }
    return data;
  }
  let metaPromise = null;
  const meta = () => (metaPromise = metaPromise || api('/api/meta'));
  // Contador agregado de la interfaz (sin identificadores); respeta «No rastrear». Nunca rompe el juego.
  const uiEvent = (kind) => { if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return; api('/api/ui-event', { method: 'POST', body: { kind }, keepalive: true }).catch(() => {}); };
  const growth = () => meta().then((m) => m.growth || {}).catch(() => ({}));
  const isPlusMe = () => !!(me && me.plus_until && Date.parse(me.plus_until) > Date.now());
  // Días de prueba gratis de Plus que puede activar esta cuenta (0 si ya la usó, ya es Plus o está apagada).
  const canTrialMe = (g) => (me && !me.plus_trial_at && !isPlusMe() && g && g.plus_trial_days > 0 ? g.plus_trial_days : 0);

  // Origen de la visita: de qué sitio llegó (solo el dominio), la campaña del enlace y la primera página.
  // Se guarda en el almacenamiento de sesión, y solo si la política de privacidad publicada lo prevé.
  const noTrack = navigator.doNotTrack === '1' || !!navigator.globalPrivacyControl;
  const entryOrigin = (() => {
    if (noTrack) return null;
    try {
      const nav = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
      if (nav && nav.type !== 'navigate') return null;
      const u = new URL(location.href); const qp = (k) => (u.searchParams.get(k) || '').slice(0, 80);
      const ref = document.referrer ? new URL(document.referrer).hostname : '';
      if (ref === location.hostname && !qp('utm_source')) return null;
      return { ref, us: qp('utm_source'), um: qp('utm_medium'), uc: qp('utm_campaign'), landing: location.pathname };
    } catch (e) { return null; }
  })();
  let originPromise = null;
  const visitOrigin = () => (originPromise = originPromise || meta().then((m) => {
    if (noTrack || !m.store_origin) return undefined;
    try {
      if (entryOrigin) sessionStorage.setItem('pc_origin', JSON.stringify(entryOrigin));
      const v = sessionStorage.getItem('pc_origin'); return v ? JSON.parse(v) : undefined;
    } catch (e) { return entryOrigin || undefined; }
  }).catch(() => undefined));

  function toast(msg) {
    $$('.toast').forEach((n) => n.remove());
    const n = el('div', { class: 'toast', role: 'status', text: msg });
    document.body.append(n);
    setTimeout(() => n.remove(), 2800);
  }

  // ── Tema y menú ──
  function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
  }
  applyTheme((getPrefs() || {}).theme);
  $('#theme-button').addEventListener('click', () => {
    const p = getPrefs() || { remember: false };
    const order = ['auto', 'light', 'dark'];
    p.theme = order[(order.indexOf(p.theme || 'auto') + 1) % 3];
    setPrefs(p); applyTheme(p.theme);
    toast(t('theme') + ': ' + t('theme_' + p.theme));
  });
  const navToggle = $('.nav-toggle');
  const nav = $('#main-nav');
  const setNav = (open) => { nav.classList.toggle('open', open); navToggle.setAttribute('aria-expanded', String(open)); };
  navToggle.addEventListener('click', () => setNav(!nav.classList.contains('open')));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('open')) { setNav(false); navToggle.focus(); } });
  document.addEventListener('click', (e) => { if (nav.classList.contains('open') && !nav.contains(e.target) && !navToggle.contains(e.target)) setNav(false); });

  // ── País e idioma ──
  const COUNTRIES = ('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' ');
  let regionNames;
  try { regionNames = new Intl.DisplayNames([L], { type: 'region' }); } catch (e) { regionNames = { of: (c) => c }; }
  const countryName = (c) => { try { return regionNames.of(c) || c; } catch (e) { return c; } };

  function browserSuggestion(variants) {
    const langs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'es']).map(String);
    let country = null; let choice = null;
    for (const raw of langs) {
      const [base, region] = raw.split('-');
      if (!country && region && /^[A-Za-z]{2}$/.test(region)) country = region.toUpperCase();
      if (!choice) {
        const exact = variants.find((v) => v.code.toLowerCase() === raw.toLowerCase() && v.enabled);
        if (exact) choice = exact.code;
        else if (base.toLowerCase() === 'es') choice = 'es';
      }
    }
    return { country, choice: choice || 'es' };
  }

  function choiceLabel(choice, m) {
    if (!choice) return '';
    const v = m.variants.find((x) => x.code === choice);
    if (v) return v.name_native;
    const l = m.languages.find((x) => x.code === choice);
    return l ? l.name_native + ' (' + t('prefs_all_variants') + ')' : choice;
  }
  function choiceShort(choice, m) {
    const v = m.variants.find((x) => x.code === choice);
    if (v) return v.name_native;
    const l = m.languages.find((x) => x.code === choice);
    return l ? l.name_native : choice;
  }

  async function updatePrefsLabel() {
    const p = getPrefs();
    if (!p) return;
    const m = await meta();
    const label = $('#prefs-label');
    label.replaceChildren(el('span', { text: choiceShort(p.choice, m) }), p.country ? el('span', { class: 'sep', 'aria-hidden': 'true' }) : '', p.country ? el('span', { class: 'long', text: p.country }) : '');
    $('#prefs-button').setAttribute('aria-label', t('nav_prefs') + ': ' + choiceLabel(p.choice, m) + (p.country ? ' · ' + countryName(p.country) : ''));
  }

  function picker({ label, why, placeholder, items, selected, onSelect }) {
    const id = 'p' + Math.random().toString(36).slice(2, 8);
    const search = el('input', { type: 'search', placeholder, 'aria-label': placeholder, 'aria-controls': id, autocomplete: 'off' });
    const list = el('div', { class: 'options', role: 'listbox', id, 'aria-label': label, tabindex: '-1' });
    const currentText = el('span', { class: 'current-text' });
    // La elección se ve como un botón; la lista se abre al tocarlo y se cierra al elegir.
    const toggle = el('button', { type: 'button', class: 'picker-toggle', 'aria-expanded': 'false', 'aria-controls': id + '-pop' },
      currentText, el('span', { class: 'change', text: t('prefs_change') }));
    const pop = el('div', { class: 'picker-pop', id: id + '-pop', hidden: true }, search, list);
    let cur = selected;
    const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const setOpen = (open) => {
      pop.hidden = !open; toggle.setAttribute('aria-expanded', String(open));
      if (open) {
        search.value = ''; render(); search.focus();
        const s = list.querySelector('[aria-selected="true"]'); if (s) list.scrollTop = s.offsetTop - list.offsetTop - 60;
      }
    };
    function render() {
      const q = norm(search.value.trim());
      list.textContent = '';
      const it0 = items.find((x) => x.value === cur);
      currentText.textContent = it0 ? it0.label : '—';
      for (const it of items) {
        if (q && !norm(it.label + ' ' + it.value).includes(q)) continue;
        const opt = el('div', { class: 'opt' + (it.sub ? ' sub' : ''), role: 'option', tabindex: '0', 'aria-selected': String(it.value === cur), 'aria-disabled': it.disabled ? 'true' : null, 'data-value': it.value },
          el('span', { text: it.label }), it.extra ? el('span', { class: 'count', text: it.extra }) : null);
        const choose = () => { if (it.disabled) return; cur = it.value; onSelect(it.value); render(); setOpen(false); toggle.focus(); };
        opt.addEventListener('click', choose);
        opt.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); }
          if (e.key === 'ArrowDown' && opt.nextElementSibling) { e.preventDefault(); opt.nextElementSibling.focus(); }
          if (e.key === 'ArrowUp') { e.preventDefault(); (opt.previousElementSibling || search).focus(); }
        });
        list.append(opt);
      }
      if (!list.children.length) list.append(el('p', { class: 'opt', text: '—', 'aria-disabled': 'true' }));
    }
    toggle.addEventListener('click', () => setOpen(pop.hidden));
    search.addEventListener('input', render);
    search.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && list.firstElementChild) { e.preventDefault(); list.firstElementChild.focus(); } });
    // Escape cierra la lista sin cerrar todo el diálogo.
    pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); toggle.focus(); } });
    render();
    return el('div', { class: 'picker' }, el('span', { class: 'label' }, label), toggle, el('p', { class: 'small muted', text: why }), pop);
  }

  async function openPrefs({ first } = {}) {
    const m = await meta();
    const existing = getPrefs();
    const sug = browserSuggestion(m.variants);
    const state = { country: (existing && existing.country) || sug.country, choice: (existing && existing.choice) || sug.choice,
      remember: existing && !existing.auto ? !!existing.remember : true, theme: existing && existing.theme };
    const countryItems = COUNTRIES.map((c) => ({ value: c, label: countryName(c) })).sort((a, b) => a.label.localeCompare(b.label, L));
    const total = (code) => (m.totals.find((x) => x.code === code) || { n: 0 }).n;
    const langItems = [];
    for (const lang of m.languages) {
      if (!lang.enabled) continue;
      langItems.push({ value: lang.code, label: lang.name_native + ' — ' + t('prefs_all_variants'), extra: String(total(lang.code)) });
      for (const v of m.variants.filter((x) => x.language_code === lang.code && x.enabled).sort((a, b) => a.name_native.localeCompare(b.name_native, 'es'))) {
        langItems.push({ value: v.code, label: v.name_native, extra: v.own + ' + ' + v.general, sub: true });
      }
    }
    const remember = el('input', { type: 'checkbox', id: 'pref-remember' });
    remember.checked = state.remember;
    let saved = false;
    const dlg = el('dialog', { 'aria-labelledby': 'prefs-title', 'aria-describedby': 'prefs-note' },
      el('form', { method: 'dialog', class: 'dialog-body' },
        el('div', { class: 'dialog-head' },
          el('div', {}, el('h2', { id: 'prefs-title', text: t('prefs_title') }), el('p', { id: 'prefs-note', text: t('prefs_note') })),
          first ? null : el('button', { type: 'button', class: 'icon-btn dialog-close', 'aria-label': t('close'), onclick: () => dlg.close() }, svg(IC.close))),
        ((!existing || existing.auto) && sug.country) ? el('p', { class: 'detected', text: t('prefs_detected') + ': ' + countryName(sug.country) + ' · ' + choiceLabel(sug.choice, m) }) : null,
        el('div', { class: 'pickers' },
          picker({ label: t('prefs_country'), why: t('prefs_country_why'), placeholder: t('prefs_search_country'), items: countryItems, selected: state.country, onSelect: (v) => { state.country = v; } }),
          picker({ label: t('prefs_language'), why: t('prefs_language_why'), placeholder: t('prefs_search_language'), items: langItems, selected: state.choice, onSelect: (v) => { state.choice = v; } })),
        el('div', { class: 'dialog-actions' },
          el('label', { class: 'check', for: 'pref-remember' }, remember, t('prefs_remember')),
          el('div', { class: 'end' },
            first ? null : el('button', { type: 'button', class: 'btn quiet', onclick: () => dlg.close(), text: t('cancel') }),
            el('button', { type: 'submit', class: 'btn primary', id: 'prefs-save', text: t('prefs_save'), autofocus: matchMedia('(pointer: coarse)').matches ? '' : null })))));
    const save = (rememberIt) => {
      const before = getPrefs();
      setPrefs({ country: state.country, choice: state.choice, remember: rememberIt, theme: state.theme });
      updatePrefsLabel();
      if (me) api('/api/me/prefs', { method: 'PUT', body: { country: state.country, choice: state.choice, ui: L, timezone: (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone } }).catch(() => {});
      document.dispatchEvent(new CustomEvent('prefs-changed', { detail: { before, after: getPrefs() } }));
    };
    dlg.querySelector('form').addEventListener('submit', () => { saved = true; save(remember.checked); });
    dlg.addEventListener('close', () => {
      // En la primera visita, cerrar sin guardar usa la sugerencia solo durante esta sesión.
      if (first && !saved) save(false);
      dlg.remove(); const b = $('#prefs-button'); if (b && !first) b.focus();
    });
    $('#dialog-root').append(dlg);
    dlg.showModal();
  }
  $('#prefs-button').addEventListener('click', () => openPrefs());
  updatePrefsLabel();
  // Visita agregada (sin identificadores): «first» es verdadero si este navegador todavía no eligió idioma y país.
  // «entry» es el origen cuando la visita llega desde afuera del sitio (red, buscador, enlace o campaña).
  // «first» solo en la página de entrada (llega desde afuera del sitio o escribiendo la dirección):
  // así un mismo visitante sin preferencias no suma un «navegador nuevo» por cada página que ve.
  const isEntry = (() => {
    try {
      const nav = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
      if (nav && nav.type !== 'navigate') return false;
      return !document.referrer || new URL(document.referrer).hostname !== location.hostname;
    } catch (e) { return false; }
  })();
  if (!noTrack) {
    const p0 = getPrefs();
    api('/api/visit', { method: 'POST', body: { ui: L, country: p0 && p0.country, first: !p0 && isEntry, entry: entryOrigin || undefined }, keepalive: true }).catch(() => {});
    visitOrigin();
  }
  // Primera visita a «Jugar» o al diario: con growth.direct_start se juega enseguida con la sugerencia
  // del navegador (ver Game); si está apagado, se pregunta país e idioma antes de empezar, como antes.
  if (!getPrefs() && ['play', 'daily'].includes(BOOT.page)) growth().then((g) => { if (!g.direct_start && !getPrefs()) openPrefs({ first: true }); });

  // ── Utilidades de texto ──
  const stripAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  function lettersOf(s) {
    return String(s || '').toUpperCase().normalize('NFC').split('').map((ch) => (ch === 'Ñ' ? ch : stripAccents(ch)))
      .join('').replace(/[^A-ZÑ]/g, '');
  }
  // Pista con la longitud separada y, si se conoce, la definición marcada.
  function clueNode(tag, text, lang, def) {
    const n = el(tag, { class: 'clue-text', lang, id: 'clue-text' });
    const m = String(text).match(/^(.*?)(\s*\([\d,\s-]+\))\s*$/);
    const body = m ? m[1] : text;
    if (def) {
      const i = stripAccents(body).toLowerCase().indexOf(stripAccents(def).toLowerCase());
      if (i >= 0) n.append(body.slice(0, i), el('mark', { class: 'def', text: body.slice(i, i + def.length) }), body.slice(i + def.length));
      else n.append(body);
    } else n.append(body);
    if (m) n.append(el('span', { class: 'enum', text: m[2] }));
    return n;
  }
  const dots = (n) => el('span', { class: 'dots', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((i) => el('i', { class: i <= n ? 'on' : null })));
  const lengthOf = (enumeration) => String(enumeration).split(/[,-]/).reduce((s, x) => s + (Number(x) || 0), 0);

  // Logros nuevos que devuelve el servidor al cerrar una partida (se pueden apagar en el perfil).
  function announceAchievements(codes) {
    if (!codes || !codes.length || store.get('cripta.ach_notify') === false) return;
    const PB = BOOT.pmini || {};
    const names = codes.map((c) => { const m = /^(.+)_(\d+)$/.exec(c); return m && PB.ach && PB.ach[m[1]] ? PB.ach[m[1]] + ' · ' + m[2] : c; });
    toast((PB.ach_new || '{name}').replace('{name}', names.join(', ')));
  }

  // ── Juego ──
  function Game(root, { kind }) {
    const st = { game: null, clue: null, hints: [], solved: false, finished: false, streak: 0, timer: null, mode: BOOT.mode || 'infinite', category: null, tried: [] };
    let busy = false;
    let shownId = null;
    // Práctica dirigida desde el perfil: ?mechanism=…&difficulty=…&choice=… (no cambia tus preferencias).
    const qp = new URLSearchParams(location.search);
    const focus = kind === 'play' ? {
      mechanism: /^[a-z_]{2,40}$/.test(qp.get('mechanism') || '') ? qp.get('mechanism') : null,
      difficulty: /^[1-5]$/.test(qp.get('difficulty') || '') ? Number(qp.get('difficulty')) : null,
      choice: /^[a-z]{2}(-[A-Z]{2})?$/.test(qp.get('choice') || '') ? qp.get('choice') : null,
    } : {};
    if (focus.mechanism || focus.difficulty || focus.choice) {
      const PB = BOOT.pmini || {};
      const label = [focus.mechanism ? t('mech_' + focus.mechanism) : null, focus.difficulty ? t('diff_' + focus.difficulty) : null, focus.choice ? focus.choice : null].filter(Boolean).join(' · ');
      root.before(el('div', { class: 'notice info practice-focus', id: 'practice-focus' }, el('p', { text: (PB.practice_banner || '{x}').replace('{x}', label) }),
        el('a', { class: 'link-btn', href: route('play'), text: PB.practice_clear || '×' })));
    }

    function enumTiles(enumeration, value, { ok, shown } = {}) {
      const letters = lettersOf(value);
      const total = lengthOf(enumeration);
      const box = el('div', { class: 'tiles' + (total > 9 ? ' many' : ''), 'aria-hidden': 'true' });
      let k = 0;
      String(enumeration).split(/([,-])/).forEach((part) => {
        if (part === ',' || part === '-') { box.append(el('span', { class: 'tile gap' + (part === '-' ? ' hyphen' : '') })); return; }
        for (let i = 0; i < Number(part); i++) {
          const ch = letters[k] || '';
          box.append(el('span', { class: 'tile' + (ch ? ' filled' : '') + (ok ? ' ok' : '') + (shown ? ' shown' : ''), text: ch, style: ok ? '--i:' + k : null }));
          k++;
        }
      });
      return box;
    }

    async function modeBlock() {
      if (kind !== 'play') {
        return el('section', { class: 'rail-block' }, el('h2', { text: t('in_mode') }), el('p', { class: 'small', text: t(kind === 'daily' ? 'mode_daily' : kind === 'plus' ? 'mode_plus_daily' : 'mode_shared') + (kind === 'plus' && st.plus ? ` · ${st.plus.number}/${st.plus.total}` : '') }),
          kind === 'clue' ? el('a', { class: 'btn small', href: route('play'), text: t('home_cta') }) : null);
      }
      const m = await meta();
      const playable = ['infinite', 'quick', 'beginner', 'intermediate', 'expert', 'guided', 'timed', 'themed', 'practice', 'streak'].filter((x) => m.modes.includes(x));
      const sel = el('select', { 'aria-label': t('mode'), id: 'mode-select' }, playable.map((x) => el('option', { value: x, selected: x === st.mode, text: t('mode_' + x) })));
      sel.addEventListener('change', () => { st.mode = sel.value; st.streak = 0; start(); });
      const cat = el('select', { 'aria-label': t('category'), id: 'category-select', hidden: st.mode !== 'themed' },
        m.categories.map((c) => el('option', { value: c.slug, selected: c.slug === st.category, text: L === 'es' ? c.name_es : c.name_en })));
      cat.addEventListener('change', () => { st.category = cat.value || null; start(); });
      return el('section', { class: 'rail-block' }, el('h2', {}, el('label', { for: 'mode-select', text: t('in_mode') })), el('div', { class: 'field' }, sel, cat));
    }

    async function languageBlock() {
      const m = await meta();
      const p = getPrefs() || {};
      const choice = kind === 'clue' ? (BOOT.clueVariant || BOOT.clueLang) : p.choice;
      return el('section', { class: 'rail-block' }, el('h2', { text: t('language') }),
        el('p', { class: 'small', style: 'margin-bottom:8px' }, choiceLabel(choice, m), p.country ? el('span', { class: 'muted', text: ' · ' + countryName(p.country) }) : ''),
        kind === 'clue' ? null : el('button', { class: 'link-btn', type: 'button', onclick: () => openPrefs(), text: t('change_prefs') }));
    }

    function sessionBlock() {
      const s = session.get();
      return el('section', { class: 'rail-block', 'aria-label': t('session') }, el('h2', { text: t('session') }),
        el('div', { class: 'session' },
          el('div', {}, el('b', { text: String(s.solved) }), el('span', { text: t('s_solved') })),
          el('div', {}, el('b', { text: String(s.seen) }), el('span', { text: t('s_seen') })),
          el('div', {}, el('b', { text: String(st.streak) }), el('span', { text: t('s_streak') }))));
    }

    // Plus a la vista en /jugar: un recuadro en la columna para quien todavía no es Plus.
    function plusBlock() {
      if (kind !== 'play' || L !== 'es' || isPlusMe()) return null;
      return el('section', { class: 'rail-block rail-plus', id: 'rail-plus', 'aria-label': 'Plus' },
        el('h2', {}, el('span', {}, el('span', { class: 'plus-badge', text: 'Plus' }))),
        el('p', { class: 'small', text: '10 crípticos difíciles nuevos por día, sin anuncios y tu racha protegida.' }),
        el('a', { class: 'btn small', href: route('plus'), id: 'rail-plus-cta', text: 'Conocer Plus', onclick: () => uiEvent('plus_rail_click') }));
    }

    function stopTimer() { if (st.timer) { clearInterval(st.timer); st.timer = null; } }

    async function start() {
      stopTimer();
      const prefs = getPrefs() || browserSuggestion([]);
      if (st.mode === 'themed' && !st.category) {
        const m = await meta(); st.category = (m.categories[0] || {}).slug || null;
      }
      root.setAttribute('aria-busy', 'true');
      const nb = $('#next-btn', root); if (nb) { nb.setAttribute('aria-busy', 'true'); nb.disabled = true; }
      try {
        const body = { choice: kind === 'clue' ? (BOOT.clueVariant || BOOT.clueLang) : focus.choice || prefs.choice, country: prefs.country, mode: kind === 'clue' ? 'shared' : st.mode, category: st.category,
          mechanism: focus.mechanism || undefined, difficulty: focus.difficulty || undefined, origin: await visitOrigin() };
        if (kind === 'clue') body.slug = BOOT.slug;
        const data = await api(kind === 'daily' ? '/api/daily/start' : kind === 'plus' ? '/api/plus/daily/start' : '/api/game/start', { method: 'POST', body });
        Object.assign(st, { game: data.game_id, clue: data.clue, notice: data.notice, recycled: data.recycled, hints: [], solved: false, finished: false,
          solution: null, next: null, autoPrefs: st.autoPrefs && !st.game, plus: data.plus || null, free: data.free || null, maxHints: data.max_hints, timed: data.timed_seconds, dailyDone: data.finished, attempts: 0, hintsUsed: 0, feedback: null, daily: null, tried: [] });
        if (data.plus && data.plus.taste && !data.finished) uiEvent('plus_taste_start');
        if (data.finished) { st.finished = true; st.solved = data.finished.result === 'solved'; st.solution = data.finished.solution; st.attempts = data.finished.attempts; st.hintsUsed = data.finished.hints_used; }
        if (st.clue && !data.finished) session.bump('seen');
        if (st.mode === 'guided' && st.game && !st.finished) await hint(true);
        await render();
        if (st.timed && !st.finished) startTimer(st.timed);
      } catch (e) {
        root.textContent = '';
        root.append(el('div', { class: 'sheet' }, el('div', { class: 'empty' },
          el('p', { class: 'serif', text: (e.data && e.data.message) || t('error_generic') }),
          el('button', { class: 'btn', type: 'button', onclick: start, text: t('restart') }))));
      } finally { root.removeAttribute('aria-busy'); }
    }

    // Latido para estimar el tiempo activo: solo con la pestaña visible y si hubo
    // interacción en el último minuto. Si falla, no pasa nada: la partida sigue igual.
    let lastInput = Date.now();
    ['keydown', 'pointerdown', 'input'].forEach((ev) => root.addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true }));
    const beat = () => {
      if (!st.game || st.finished || document.visibilityState !== 'visible' || Date.now() - lastInput > 60000) return;
      api('/api/game/' + st.game + '/ping', { method: 'POST', body: {} }).catch(() => {});
    };
    setInterval(beat, 30000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { lastInput = Date.now(); beat(); } });

    function startTimer(seconds) {
      const end = Date.now() + seconds * 1000;
      st.timer = setInterval(async () => {
        const left = Math.max(0, Math.round((end - Date.now()) / 1000));
        const n = $('.timer', root);
        if (n) { n.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); n.classList.toggle('low', left <= 20); }
        if (left === 0) {
          stopTimer();
          try { await api('/api/game/' + st.game + '/skip', { method: 'POST', body: { reason: 'timeout' } }); const r = await api('/api/game/' + st.game + '/reveal', { method: 'POST', body: {} }); st.solution = r.solution; } catch (e) { /* sin penalidad */ }
          st.finished = true; st.feedback = { cls: 'info', text: t('time_up') }; st.streak = 0; render();
        }
      }, 250);
    }

    async function guess(value) {
      if (busy || st.finished) return;
      const key = lettersOf(value);
      if (!key) { const i = $('#answer', root); if (i) i.focus(); return; }
      if (st.tried.includes(key)) { st.feedback = { cls: 'info', text: t('same_guess'), shake: true }; render(value); return; }
      busy = true;
      const btn = $('#check-btn', root);
      if (btn) { btn.setAttribute('aria-busy', 'true'); btn.disabled = true; }
      let failed = false;
      try {
        const r = await api('/api/game/' + st.game + '/guess', { method: 'POST', body: { answer: value } });
        st.attempts = r.attempts || st.attempts;
        if (r.correct) {
          stopTimer(); st.solved = true; st.finished = true; st.solution = r.solution; st.daily = r.daily; st.next = r.next; st.streak++;
          st.feedback = null; session.bump('solved'); announceAchievements(r.achievements);
        } else if (!r.empty) {
          st.tried.push(key);
          const fb = (r.feedback || [])[0];
          st.feedback = { cls: 'bad', text: fb && fb.code === 'length' ? t('fb_length', { n: fb.expected }) : fb && fb.code === 'enye' ? t('fb_enye') : t('incorrect'), shake: true };
        }
      } catch (e) {
        failed = true;
        st.feedback = { cls: 'error', text: t('error_net') };
      } finally { busy = false; }
      render(value, { keepFocus: failed });
    }

    async function hint(silent) {
      const b = $('#hint-btn', root); if (b) b.setAttribute('aria-busy', 'true');
      try {
        const r = await api('/api/game/' + st.game + '/hint', { method: 'POST', body: { level: (st.hintsUsed || 0) + 1 } });
        st.hints = r.hints; st.hintsUsed = r.hints_used; st.maxHints = r.max_hints;
      } catch (e) { st.feedback = { cls: 'error', text: t('error_generic') }; }
      if (!silent) render($('#answer', root) ? $('#answer', root).value : '');
    }

    async function reveal() {
      try {
        const r = await api('/api/game/' + st.game + '/reveal', { method: 'POST', body: {} });
        stopTimer(); st.solution = r.solution; st.daily = r.daily; st.next = r.next; st.finished = true; st.streak = 0;
        st.feedback = null; announceAchievements(r.achievements);
      } catch (e) { st.feedback = { cls: 'error', text: t('error_generic') }; }
      render();
    }

    async function next() {
      if (st.finished && kind === 'play') uiEvent('next_after_solve');
      if (st.game && !st.finished) { try { const r = await api('/api/game/' + st.game + '/skip', { method: 'POST', body: {} }); announceAchievements(r.achievements); } catch (e) { /* ignorar */ } if (st.mode === 'streak') st.streak = 0; }
      // Plus: sigue con el próximo de la tanda del día mientras queden.
      if (kind === 'plus' && st.plus && st.plus.number < st.plus.total) { start(); return; }
      if (kind === 'clue' || kind === 'daily' || kind === 'plus') { location.href = route('play'); return; }
      start();
    }

    async function restart() {
      try {
        const r = await api('/api/game/' + st.game + '/restart', { method: 'POST', body: {} });
        Object.assign(st, { game: r.game_id, finished: false, solved: false, solution: null, hints: [], hintsUsed: 0, attempts: 0, feedback: null, tried: [] });
        render();
        if (st.timed) startTimer(st.timed);
      } catch (e) { st.feedback = { cls: 'error', text: t('error_generic') }; render(); }
    }

    // Racha del diario en este navegador (sin lecturas extra a la base): días UTC con el diario resuelto.
    function dailyStreak() {
      const today = new Date().toISOString().slice(0, 10);
      let days = [];
      try { days = JSON.parse(localStorage.getItem('pc_daily_days') || '[]'); } catch (e) { /* sin almacenamiento */ }
      if (st.solved && !days.includes(today)) { days.push(today); days = days.slice(-60); try { localStorage.setItem('pc_daily_days', JSON.stringify(days)); } catch (e) { /* lleno */ } }
      const set = new Set(days); let n = 0; const d = new Date(today + 'T00:00:00Z');
      while (set.has(d.toISOString().slice(0, 10))) { n++; d.setUTCDate(d.getUTCDate() - 1); }
      return n;
    }

    function shareData() {
      const daily = kind === 'daily';
      const base = daily ? location.origin + route('daily') : location.origin + route('clue', '/' + st.clue.slug);
      const url = base + (base.includes('?') ? '&' : '?') + 'utm_source=share&utm_medium=' + (daily ? 'daily' : 'clue');
      const d = new Date();
      const head = daily ? t('shared_daily', { date: String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0'), site: BOOT.site }) : t('shared_text', { site: BOOT.site });
      const wrong = Math.max(0, (st.attempts || 0) - (st.solved ? 1 : 0));
      const row = '💡'.repeat(Math.min(st.hintsUsed || 0, 5)) + '❌'.repeat(Math.min(wrong, 8)) + (st.solved ? '✅' : '🔎');
      const verdict = st.solved ? t(st.hintsUsed || wrong ? 'shared_solved' : 'shared_clean') : t('shared_failed');
      const streak = daily ? dailyStreak() : 0;
      const text = head + '\n«' + st.clue.clue + '»\n' + row + ' ' + verdict + (streak > 1 ? '\n' + t('shared_streak', { n: streak }) : '') + '\n' + t(daily ? 'shared_dare_daily' : 'shared_dare');
      return { text, url };
    }

    async function share() {
      const { text, url } = shareData();
      uiEvent('share_' + (kind === 'daily' ? 'daily' : 'clue'));
      try {
        if (navigator.share) await navigator.share({ text, url });
        else { await navigator.clipboard.writeText(text + '\n' + url); toast(t('copied')); }
      } catch (e) { /* cancelado */ }
    }

    function shareBlock() {
      const { text, url } = shareData();
      return el('div', { class: 'share-cta' },
        el('p', { class: 'share-cta-lead', text: t(kind === 'daily' ? 'share_lead_daily' : 'share_lead') }),
        el('div', { class: 'share-row' },
          el('button', { class: 'btn primary', type: 'button', id: 'share-main', onclick: share }, svg(IC.share), t('share_result')),
          el('a', { class: 'btn', id: 'share-wa', href: 'https://wa.me/?text=' + encodeURIComponent(text + '\n' + url), target: '_blank', rel: 'noopener', onclick: () => uiEvent('share_whatsapp') }, 'WhatsApp'),
          L === 'es' ? el('a', { class: 'btn quiet', id: 'share-duel', href: route('arena') + '?utm_source=share_duel', onclick: () => uiEvent('share_duel_click') }, 'Retar a un duelo') : null));
    }

    function report() {
      const reasons = ['wrong_answer', 'bad_explanation', 'typo', 'offensive', 'rights', 'other'];
      const sel = el('select', { id: 'report-reason' }, reasons.map((r) => el('option', { value: r, text: t('rr_' + r) })));
      const msg = el('textarea', { id: 'report-msg', maxlength: '1000', rows: '3' });
      const dlg = el('dialog', { 'aria-labelledby': 'report-title' }, el('form', { method: 'dialog', class: 'dialog-body form' },
        el('div', { class: 'dialog-head' }, el('h2', { id: 'report-title', text: t('report_title') }),
          el('button', { type: 'button', class: 'icon-btn dialog-close', 'aria-label': t('close'), onclick: () => dlg.close() }, svg(IC.close))),
        el('p', { class: 'small muted', text: '«' + st.clue.clue + '»' }),
        el('label', { class: 'field' }, el('span', { text: t('report_reason') }), sel), el('label', { class: 'field' }, el('span', { text: t('moderator_note') === 'moderator_note' ? '' : (L === 'es' ? 'Comentario (opcional)' : 'Comment (optional)') }), msg),
        el('div', { class: 'dialog-actions' }, el('span'), el('div', { class: 'end' }, el('button', { type: 'button', class: 'btn quiet', onclick: () => dlg.close(), text: t('cancel') }),
          el('button', { type: 'submit', class: 'btn primary', text: t('report_send') })))));
      dlg.querySelector('form').addEventListener('submit', async () => {
        try { await api('/api/clues/' + st.clue.id + '/report', { method: 'POST', body: { reason: sel.value, message: msg.value } }); toast(t('report_thanks')); } catch (e) { toast(t('error_generic')); }
      });
      dlg.addEventListener('close', () => dlg.remove());
      $('#dialog-root').append(dlg); dlg.showModal();
    }

    async function favorite() {
      try { await api('/api/me/favorites/' + st.clue.id, { method: 'POST', body: {} }); toast('★ ' + t('favorite')); } catch (e) { location.href = route('account'); }
    }

    function noticeBox(m) {
      const n = st.notice;
      if (st.recycled) return el('div', { class: 'notice' }, el('p', { text: t('recycled') }));
      if (st.autoPrefs && !st.finished) {
        const p = getPrefs() || {};
        return el('div', { class: 'notice info', id: 'prefs-auto' }, el('p', { text: t('prefs_auto', { choice: choiceLabel(p.choice, m) }) }),
          el('button', { class: 'link-btn', type: 'button', onclick: () => { st.autoPrefs = false; openPrefs(); }, text: t('change_prefs') }));
      }
      if (!n) return null;
      if (n.kind === 'few_regional') return el('div', { class: 'notice' }, el('p', { text: t('notice_few_regional', { n: n.regional }) }), el('button', { class: 'link-btn', type: 'button', onclick: () => openPrefs(), text: t('change_prefs') }));
      return null;
    }

    function hintItems() {
      return st.hints.map((h) => {
        if (h.kind === 'mechanism') return el('li', {}, el('b', { text: t('mechanism') }), t('mech_' + h.mechanism) + '. ' + t('mechhelp_' + h.mechanism),
          h.indicator ? el('span', { class: 'hint-ind' }, ' ', el('b', { text: t('indicator_hint') }), '«' + h.indicator + '»') : null);
        if (h.kind === 'definition') return el('li', {}, el('b', { text: t('definition_hint') }), h.text ? '«' + h.text + '»' : '—');
        if (h.kind === 'first_letter') return el('li', {}, el('b', { text: t('first_letter') }), h.letter);
        if (h.kind === 'pattern') return el('li', {}, el('b', { text: t('pattern') }), el('code', { text: h.pattern.split('').join(' ') }));
        return null;
      });
    }

    // Un solo paso sugerido al terminar, sin saturar la pantalla (docs/CRECIMIENTO-PRODUCTO.md):
    // 1) al terminar el diario, cuándo llega el próximo; 2) sin cuenta y tras varios resueltos en la sesión,
    // la invitación a crear cuenta (una vez por sesión; «Ahora no» la calla dos semanas en este navegador);
    // 3) si todavía no jugó el desafío de hoy, el aviso para jugarlo.
    const shownOnce = new Set();
    const once = (kind) => { if (!shownOnce.has(kind + st.game)) { shownOnce.add(kind + st.game); uiEvent(kind); } };
    const sget = (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
    const sset = (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
    // Prueba gratis del Críptico Plus (cuentas sin Plus): al terminarla, la invitación a los 10 de cada día.
    function plusTasteCard() {
      once('plus_taste_done');
      const more = Math.max(0, (st.plus.full || 10) - 1);
      return el('aside', { class: 'next-step plus-upsell', id: 'plus-taste-done', 'aria-label': 'Plus' },
        el('h2', {}, el('span', { class: 'plus-badge', text: 'Plus' }), ' ', st.solved ? '¡Lo resolviste! Quedan ' + more + ' más hoy.' : 'Hoy quedan ' + more + ' crípticos Plus más.'),
        el('p', { text: 'Ese era tu críptico Plus gratis de hoy. Con Plus jugás los ' + (st.plus.full || 10) + ' difíciles de cada día, sin anuncios, con tu nivel contra la comunidad. Desde USD 1 por mes en el plan anual.' }),
        el('div', { class: 'form-actions' }, el('a', { class: 'btn primary small', href: route('plus') + '#plus-plans', id: 'plus-taste-cta', text: document.getElementById('plus-trial-start') ? 'Jugá los ' + (st.plus.full || 10) + ' gratis' : 'Quiero los ' + (st.plus.full || 10), onclick: (e) => {
          uiEvent('plus_taste_click');
          // Con la prueba gratis disponible, el botón la activa directamente (sin tarjeta).
          const trial = document.getElementById('plus-trial-start');
          if (trial) { e.preventDefault(); trial.click(); return; }
          const box = document.getElementById('plus-plans');
          if (box) { box.scrollIntoView({ behavior: 'smooth' }); }
        } })));
    }
    // Invitación a Plus al resolver (cuentas sin Plus): tras varios resueltos en la sesión o uno difícil.
    function plusUpsellCard(g) {
      if (!g.plus_upsell || !me || isPlusMe() || !st.solved || kind !== 'play') return null;
      const solvedInSession = session.get().solved;
      const hard = st.clue && st.clue.difficulty >= 4;
      if (solvedInSession < (g.plus_upsell_after || 5) && !hard) return null;
      if (Number(store.get('pc_plus_snooze') || 0) > Date.now()) return null;
      if (sget('pc_plus_seen') && sget('pc_plus_seen') !== String(st.game)) return null;
      sset('pc_plus_seen', String(st.game));
      once('plus_upsell_shown');
      const title = hard ? '¿Te gustan los difíciles?' : '¿Te quedaste con ganas?';
      // Con la prueba gratis disponible (una vez por cuenta), la invitación la activa con un toque.
      const trialDays = canTrialMe(g);
      const body = trialDays ? `Probá Plus ${trialDays} días gratis, sin tarjeta: 10 crípticos difíciles nuevos por día, tu nivel contra la comunidad y cero anuncios. Después volvés solo al plan gratis.`
        : g.plus_taste ? 'Con Plus tenés 10 crípticos difíciles nuevos por día y jugás sin anuncios. Probá gratis el de hoy.' : 'Con Plus tenés 10 crípticos difíciles nuevos por día y jugás sin anuncios.';
      const cta = trialDays
        ? el('button', { class: 'btn ink small', type: 'button', id: 'plus-upsell-cta', text: `Activar ${trialDays} días gratis`, onclick: async (e) => {
          uiEvent('plus_upsell_click');
          e.target.setAttribute('aria-busy', 'true');
          try { await api('/api/billing/plus/trial', { method: 'POST', body: {} }); } catch (x) { /* la página de Plus explica el estado */ }
          location.href = route('plus');
        } })
        : el('a', { class: 'btn ink small', href: route('plus') + (g.plus_taste ? '#probar' : ''), id: 'plus-upsell-cta', text: g.plus_taste ? 'Probar gratis' : 'Conocer Plus', onclick: () => uiEvent('plus_upsell_click') });
      return el('aside', { class: 'next-step plus-upsell', id: 'plus-upsell', 'aria-label': title },
        el('h2', {}, el('span', { class: 'plus-badge', text: 'Plus' }), ' ', title), el('p', { text: body }),
        el('div', { class: 'form-actions' },
          cta,
          el('button', { class: 'btn quiet small', type: 'button', id: 'plus-upsell-later', text: 'Ahora no', onclick: (e) => {
            uiEvent('plus_upsell_dismiss');
            store.set('pc_plus_snooze', Date.now() + 7 * 86400000, !!(getPrefs() || {}).remember);
            e.target.closest('.next-step').remove();
          } })));
    }
    // Durante la prueba gratis: recordar (una vez por sesión) que hay 10 crípticos Plus esperando en /plus.
    // El valor de la prueba es jugarlos; quien no los juega no tiene qué extrañar al terminar.
    function trialNudgeCard() {
      if (L !== 'es' || !me || !me.plus_trial_at || !isPlusMe() || !st.solved || kind !== 'play' || sget('pc_trial_nudge')) return null;
      sset('pc_trial_nudge', '1');
      once('plus_trial_nudge_shown');
      const left = Math.max(1, Math.ceil((Date.parse(me.plus_until) - Date.now()) / 86400000));
      return el('aside', { class: 'next-step plus-upsell', id: 'plus-trial-nudge', 'aria-label': 'Plus' },
        el('h2', {}, el('span', { class: 'plus-badge', text: 'Plus' }), ' ', 'Tus crípticos Plus de hoy te esperan'),
        el('p', { text: `Tenés 10 crípticos difíciles nuevos por día mientras dure tu prueba (${left === 1 ? 'queda 1 día' : 'quedan ' + left + ' días'}).` }),
        el('div', { class: 'form-actions' }, el('a', { class: 'btn ink small', href: route('plus') + '#game', id: 'plus-trial-nudge-cta', text: 'Jugar los de hoy', onclick: () => uiEvent('plus_trial_nudge_click') })));
    }
    async function nextStepCard() {
      const g = await growth();
      const card = (id, title, body, actions) => el('aside', { class: 'next-step', id, 'aria-label': title }, el('h2', { text: title }), body, el('div', { class: 'form-actions' }, actions));
      if (kind === 'daily' && g.next_step) {
        const nowD = new Date();
        const nextAt = new Date(Date.UTC(nowD.getUTCFullYear(), nowD.getUTCMonth(), nowD.getUTCDate() + 1));
        const mins = Math.max(1, Math.round((nextAt - nowD) / 60000));
        const left = (mins >= 60 ? Math.floor(mins / 60) + ' h ' : '') + (mins % 60) + ' min';
        const time = nextAt.toLocaleTimeString(L === 'es' ? 'es' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
        once('daily_next_shown');
        const tasteOk = g.plus_taste && me && !isPlusMe();
        if (tasteOk) once('plus_upsell_shown');
        // Sin cuenta: quien termina el diario es el público más fiel; se le ofrece la prueba de Plus al crear la cuenta.
        const anonOk = L === 'es' && !me && g.plus_trial_days > 0;
        if (anonOk) once('plus_anon_shown');
        const extra = tasteOk ? [el('a', { class: 'btn small', href: route('plus') + '#probar', id: 'daily-plus-cta', text: 'Mientras tanto: probá gratis el Críptico Plus de hoy', onclick: () => uiEvent('plus_upsell_click') })]
          : anonOk ? [el('a', { class: 'btn ink small', href: route('account') + '?via=plus_trial&next=' + encodeURIComponent(route('plus')), id: 'daily-plus-anon', text: `¿Querés más? ${g.plus_trial_days} días de Plus gratis`, onclick: () => uiEvent('plus_anon_click') })] : [];
        return card('daily-next', t('daily_next_t'), [el('p', { text: t('daily_next', { time, left }) }),
          anonOk ? el('p', { class: 'small', text: `Mientras esperás: creá tu cuenta gratis y jugá 10 crípticos difíciles nuevos por día durante ${g.plus_trial_days} días. Sin tarjeta y sin nada que cancelar.` }) : null], extra);
      }
      if (kind !== 'play') return null;
      const solvedInSession = session.get().solved;
      const snoozed = Number((store.get('pc_signup_snooze') || 0)) > Date.now();
      if (g.signup_prompt && !me && st.solved && solvedInSession >= (g.signup_prompt_after || 3) && !snoozed && (!sget('pc_signup_seen') || sget('pc_signup_seen') === String(st.game))) {
        sset('pc_signup_seen', String(st.game));
        once('signup_prompt_shown');
        const href = route('account') + '?via=post_solve';
        // La prueba de Plus incluida va en el título y en el botón: es lo que la cuenta suma ya mismo.
        const giftDays = L === 'es' && g.plus_trial_days > 0 && g.plus_trial_on_signup ? g.plus_trial_days : 0;
        const gift = giftDays ? el('p', {}, el('b', { text: `Incluye ${giftDays} días de Plus gratis: ` }), '10 crípticos difíciles nuevos por día y tu nivel contra la comunidad. Sin tarjeta; después seguís gratis.') : null;
        return card('signup-prompt', giftDays ? `¿Te está gustando? Llevate ${giftDays} días de Plus gratis` : t('signup_t'), [el('p', { text: t('signup_body') }), gift, el('p', { class: 'small muted', text: t('signup_effort') })], [
          el('a', { class: 'btn ink small', href, id: 'signup-cta', text: giftDays ? `Crear cuenta + ${giftDays} días de Plus` : t('signup_cta'), onclick: () => uiEvent('signup_prompt_click') }),
          el('button', { class: 'btn quiet small', type: 'button', id: 'signup-later', text: t('signup_later'), onclick: (e) => {
            uiEvent('signup_prompt_dismiss');
            store.set('pc_signup_snooze', Date.now() + 14 * 86400000, !!(getPrefs() || {}).remember);
            e.target.closest('.next-step').remove();
          } })]);
      }
      const up = plusUpsellCard(g);
      if (up) return up;
      const tn = trialNudgeCard();
      if (tn) return tn;
      if (g.next_step && st.next && st.next.daily_pending && !sget('pc_daily_nudged')) {
        sset('pc_daily_nudged', '1');
        once('daily_nudge_shown');
        return card('daily-nudge', t('daily_nudge_t'), el('p', { text: t('daily_nudge') }),
          [el('a', { class: 'btn small', href: route('daily'), id: 'daily-nudge-cta', text: t('daily_nudge_cta'), onclick: () => uiEvent('daily_nudge_click') })]);
      }
      return null;
    }

    // Límite diario del juego gratis (growth.free_daily_limit): página de venta con el contador del día,
    // la oferta Fundador (pago único) mientras esté abierta y la prueba gratis como alternativa. Ver docs/PLUS.md.
    function freeLimitWall(n) {
      uiEvent('plus_limit_shown');
      const err = el('span', { class: 'field-error', role: 'alert' });
      const used = Math.min(n.played || n.limit, n.limit);
      const f = n.founder;
      const nextUrl = location.pathname;
      // Prueba gratis (o plan mensual si ya la usó).
      const trialLabel = n.trial_days > 0 ? (n.logged_in ? `Probalo gratis ${n.trial_days} días →` : `Creá tu cuenta y probalo ${n.trial_days} días gratis →`) : `Plan mensual desde ${n.price} →`;
      const trialCls = 'btn ' + (f ? 'ink' : 'primary big');
      let trialCta;
      if (n.trial_days > 0 && n.logged_in) {
        trialCta = el('button', { class: trialCls, type: 'button', id: 'free-limit-cta', text: trialLabel, onclick: async () => {
          uiEvent('plus_limit_click'); trialCta.setAttribute('aria-busy', 'true');
          try { await api('/api/billing/plus/trial', { method: 'POST', body: {} }); if (me) me.plus_until = new Date(Date.now() + n.trial_days * 86400000).toISOString(); start(); }
          catch (x) { err.textContent = (x.data && x.data.message) || t('error_generic'); trialCta.removeAttribute('aria-busy'); }
        } });
      } else {
        const to = n.trial_days > 0 ? route('account') + '?via=plus_trial&limite=1&next=' + encodeURIComponent(nextUrl) : route('plus') + '#plus-plans';
        trialCta = el('a', { class: trialCls, id: 'free-limit-cta', href: to, text: trialLabel, onclick: () => uiEvent('plus_limit_click') });
      }
      // Fundador: con cuenta abre el pago directo; sin cuenta, registro y de ahí directo al pago (?plan=founder en /js/plus.js).
      let founderBox = null;
      if (f) {
        const label = `Quiero ser Fundador · ${f.price} →`;
        let fcta;
        if (n.logged_in) {
          fcta = el('button', { class: 'btn primary big', type: 'button', id: 'free-limit-founder', text: label, onclick: async () => {
            uiEvent('plus_limit_founder_click'); uiEvent('plus_checkout_founder'); fcta.setAttribute('aria-busy', 'true');
            try { const r = await api('/api/billing/plus/checkout', { method: 'POST', body: { plan: 'founder' } }); location.href = r.url; }
            catch (x) { err.textContent = (x.data && x.data.message) || t('error_generic'); fcta.removeAttribute('aria-busy'); }
          } });
        } else {
          fcta = el('a', { class: 'btn primary big', id: 'free-limit-founder', text: label, onclick: () => uiEvent('plus_limit_founder_click'),
            href: route('account') + '?plan=founder&next=' + encodeURIComponent(route('plus')) });
        }
        const until = f.until ? new Date(f.until + 'T12:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : '';
        founderBox = el('section', { class: 'free-limit-offer', 'aria-labelledby': 'free-limit-offer-title' },
          el('p', { class: 'free-limit-eyebrow' }, el('span', { class: 'plus-badge', text: 'Plus' }), ` Oferta Fundador · ${f.left < f.slots ? `quedan ${f.left} de ${f.slots} lugares` : `solo ${f.slots} lugares`}`),
          el('h2', { id: 'free-limit-offer-title', text: `Pagás una vez, jugás para siempre: ${f.price}` }),
          el('ul', { class: 'free-limit-perks' },
            el('li', { text: 'Crípticos ilimitados, todos los días' }),
            el('li', { text: '10 crípticos difíciles nuevos por día' }),
            el('li', { text: 'Sin anuncios y con tu racha protegida' }),
            el('li', { text: 'Sin renovaciones ni nada que cancelar' })),
          el('p', {}, fcta),
          el('p', { class: 'small muted', text: (until ? `Solo hasta el ${until} o hasta agotar los lugares. ` : '') + 'Un solo pago con tarjeta. Garantía de 10 días.' + (n.logged_in ? '' : ' Primero creás tu cuenta gratis.') }));
      }
      const at = new Date(n.resets_at).toLocaleTimeString(L, { hour: '2-digit', minute: '2-digit' });
      return el('div', { class: 'empty free-limit', role: 'status' },
        el('p', { class: 'free-limit-count', id: 'free-limit-count' }, el('strong', { text: `Usaste ${used} de ${n.limit}` }), ' crípticos gratis de hoy'),
        el('div', { class: 'free-limit-meter', 'aria-hidden': 'true' }, [...Array(n.limit)].map((_, i) => el('i', { class: i < used ? 'on' : null }))),
        el('p', { class: 'serif free-limit-title', text: '¿Te quedaste con ganas? Con Plus jugás ilimitado.' }),
        founderBox,
        f ? el('p', { class: 'free-limit-or small', text: n.trial_days > 0 ? '¿Preferís probar primero?' : 'O por mes:' }) : null,
        el('p', {}, trialCta), err,
        n.trial_days > 0 ? el('p', { class: 'small muted', text: n.logged_in ? 'Sin tarjeta y sin nada que cancelar.' : 'Cuenta gratis: sin tarjeta y sin nada que cancelar.' }) : null,
        el('p', { class: 'small', text: `Mañana tenés ${n.limit} nuevos (a las ${at} de tu hora, 00:00 UTC). Mientras tanto, el críptico del día y los desafíos siguen gratis.` }),
        el('p', { class: 'mech-chips', style: 'justify-content:center' },
          el('a', { class: 'chip', href: route('daily'), text: 'Críptico del día' }), ' ',
          el('a', { class: 'chip', href: route('arena'), text: 'Desafíos' })));
    }

    async function render(typed, { keepFocus } = {}) {
      await authReady;
      const m = await meta();
      const rail = el('aside', { class: 'rail', 'aria-label': t('tools_more') }, await modeBlock(), await languageBlock(), kind === 'play' ? sessionBlock() : null, plusBlock());
      if (!st.clue && st.notice && st.notice.kind === 'free_limit') {
        root.replaceChildren(el('div', { class: 'sheet' }, freeLimitWall(st.notice)), rail);
        return;
      }
      if (!st.clue) {
        const n = st.notice || { kind: 'empty' };
        const box = el('div', { class: 'empty', role: 'status' }, el('p', { class: 'serif', text: n.kind === 'language_unavailable' ? t('notice_language_unavailable') : t('notice_empty') }));
        if (n.alternatives && n.alternatives.length) {
          box.append(el('p', { text: t('notice_empty_alt') }), el('div', { class: 'mech-chips', style: 'justify-content:center' }, n.alternatives.map((alt) => {
            const choice = alt.variant || alt.lang;
            return el('button', { class: 'chip', type: 'button', text: choiceLabel(choice, m) + ' · ' + alt.n, onclick: () => { const p = getPrefs() || {}; p.choice = choice; setPrefs(p); updatePrefsLabel(); start(); } });
          })));
        }
        box.append(el('button', { class: 'btn', type: 'button', onclick: () => openPrefs(), text: t('change_prefs') }));
        root.replaceChildren(el('div', { class: 'sheet' }, box), rail);
        return;
      }
      const c = st.clue;
      const isNew = shownId !== c.id + ':' + st.game; shownId = c.id + ':' + st.game;
      const defHint = st.hints.find((h) => h.kind === 'definition');
      const sheet = el('div', { class: 'sheet' + (isNew && !reduceMotion() ? ' clue-enter' : '') });
      const total = lengthOf(c.enumeration);
      sheet.append(el('div', { class: 'sheet-top' },
        el('div', { class: 'meta-line' },
          el('span', { text: kind === 'play' ? t('mode_' + st.mode) : t(kind === 'daily' ? 'mode_daily' : kind === 'plus' ? 'mode_plus_daily' : 'mode_shared') }),
          el('span', { title: t('diff_' + c.difficulty) }, dots(c.difficulty), el('span', { class: 'sr-only', text: t('diff_' + c.difficulty) })),
          el('span', { text: t('letters_n', { n: total }) }),
          c.variant ? el('span', { text: choiceShort(c.variant, m) }) : null,
          st.solution || st.hints.some((h) => h.kind === 'mechanism') ? el('span', { text: t('mech_' + c.mechanism) }) : null),
        el('div', { class: 'meta-line' },
          st.timed && !st.finished ? el('span', {}, t('time_left') + ' ', el('span', { class: 'timer', text: '' })) : null,
          (st.mode === 'streak' || st.streak > 1) && kind === 'play' ? el('span', { class: 'tag new', text: t('streak') + ' · ' + st.streak }) : null,
          st.free && st.free.left <= 3 && !st.finished ? el('a', { class: 'tag', id: 'free-left', href: route('plus'), title: 'Con Plus jugás ilimitado',
            text: st.free.left === 0 ? 'Último gratis de hoy' : `Te ${st.free.left === 1 ? 'queda 1 gratis' : 'quedan ' + st.free.left + ' gratis'} hoy` }) : null)));
      const nb = noticeBox(m); if (nb) sheet.append(nb);
      sheet.append(clueNode(kind === 'clue' ? 'h1' : 'p', c.clue, c.language, st.solution ? st.solution.definition : defHint && defHint.text));
      const tilesWrap = el('div', { id: 'tiles' }, enumTiles(c.enumeration, st.solution ? st.solution.answer : typed, { ok: st.solved, shown: st.solution && !st.solved }));
      sheet.append(tilesWrap);

      if (!st.finished) {
        const input = el('input', { id: 'answer', class: 'answer-input', name: 'answer', autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go',
          'aria-label': t('answer_label'), 'aria-describedby': 'answer-help feedback', placeholder: t('answer_placeholder'), maxlength: String(Math.max(20, total + 12)), lang: c.language });
        if (typed) input.value = typed;
        input.addEventListener('input', () => { tilesWrap.replaceChildren(enumTiles(c.enumeration, input.value)); const f = $('#feedback', root); if (f && st.feedback && st.feedback.cls !== 'error') { f.textContent = ''; f.className = 'feedback'; } });
        const form = el('form', { class: 'answer-form', onsubmit: (e) => { e.preventDefault(); guess(input.value); } },
          input, el('button', { class: 'btn primary', type: 'submit', id: 'check-btn', text: t('check') }));
        sheet.append(form, el('p', { class: 'answer-help', id: 'answer-help', text: t('answer_help') }));
        sheet.append(el('p', { class: 'feedback' + (st.feedback ? ' ' + st.feedback.cls : ''), role: 'status', id: 'feedback', text: st.feedback ? st.feedback.text : '' }));
        if (st.hints.length) sheet.append(el('ul', { class: 'hint-list hints', 'aria-label': t('hints_title') }, hintItems()));
        const max = st.maxHints || m.max_hints || 4;
        const canHint = st.hintsUsed < max;
        sheet.append(el('div', { class: 'tools' },
          el('button', { class: 'btn small', type: 'button', id: 'hint-btn', disabled: !canHint, onclick: () => hint(), 'aria-describedby': 'hint-meter' }, svg(IC.bulb), canHint ? t('hint_ask') : t('hints_done'),
            el('span', { class: 'hint-meter', id: 'hint-meter', 'aria-label': st.hintsUsed + '/' + max }, [...Array(max)].map((_, i) => el('i', { class: i < st.hintsUsed ? 'on' : null })))),
          el('span', { class: 'grow' }),
          el('button', { class: 'link-btn', type: 'button', id: 'reveal-btn', onclick: reveal }, svg(IC.eye), t('reveal')),
          kind === 'play' ? el('button', { class: 'link-btn', type: 'button', id: 'skip-btn', onclick: next }, svg(IC.skip), t('skip')) : null,
          el('button', { class: 'link-btn', type: 'button', id: 'report-btn', onclick: report }, svg(IC.flag), t('report'))));
        if (st.feedback && st.feedback.shake && !reduceMotion()) { form.classList.add('shake'); tilesWrap.firstChild.classList.add('shake'); setTimeout(() => { form.classList.remove('shake'); }, 400); }
        const focusInput = () => input.focus({ preventScroll: true });
        // En móvil no abrimos el teclado al llegar; sí después de un intento.
        const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        if (!coarse || typed !== undefined || keepFocus) setTimeout(focusInput, 0);
      } else {
        const s = st.solution;
        const meta2 = st.solved
          ? t('solved_meta', { a: st.attempts === 1 ? t('attempt_1') : t('attempts_n', { n: st.attempts }), h: st.hintsUsed === 0 ? t('hint_0') : st.hintsUsed === 1 ? t('hint_1') : t('hints_n', { n: st.hintsUsed }) })
          : t('revealed_meta');
        sheet.append(el('div', { class: 'solved-mark' + (st.solved ? '' : ' revealed'), role: 'status' },
          el('span', { class: 'seal' }, svg(st.solved ? IC.check : IC.eye, '2.4')),
          el('p', {}, st.solved ? t('solved_title') : t('revealed_title'), el('small', { text: meta2 }))));
        if (st.feedback) sheet.append(el('p', { class: 'feedback ' + st.feedback.cls, role: 'status', id: 'feedback', text: st.feedback.text }));
        const sol = el('section', { class: 'solution', 'aria-labelledby': 'sol-title' },
          el('p', { class: 'answer', id: 'solution-answer', lang: c.language, text: s.answer }),
          el('h2', { id: 'sol-title', text: t('explanation') }),
          s.definition ? el('p', { class: 'legend' }, el('span', {}, el('i'), t('legend_def') + ': «' + s.definition + '»')) : null,
          el('ol', { class: 'explain', id: 'explanation' }, s.explanation.map((x) => el('li', { text: x }))),
          s.note ? el('p', { class: 'muted', text: s.note }) : null,
          st.mode === 'guided' ? el('p', { class: 'muted small', text: t('mechhelp_' + s.mechanism) }) : null,
          st.daily && st.daily.players ? el('p', { class: 'small', text: t('daily_stats', { p: st.daily.players, s: st.daily.solved }) }) : null,
          kind === 'daily' && st.dailyDone ? el('p', { class: 'small muted', text: t('daily_done') }) : null,
          kind === 'plus' && st.plus && st.plus.taste ? plusTasteCard() : null,
          kind === 'plus' && st.plus && !st.plus.taste && st.plus.done >= st.plus.total ? el('p', { class: 'small muted', text: t('plus_done') }) : null,
          c.origin === 'external' ? el('p', { class: 'attribution' }, t('source') + ': ', c.source_url ? el('a', { href: c.source_url, rel: 'noopener nofollow', text: c.attribution || c.source_url }) : (c.attribution || '—'),
            ' · ', c.author ? t('author_label') + ': ' + c.author : t('author_unknown'), c.license ? ' · ' + t('license_label') + ': ' + (LICENSE_NAMES[c.license] || c.license) : null) : null,
          c.origin === 'generated' ? el('p', { class: 'attribution' }, t('gen_by') + ' · ', el('a', { href: route('credits'), text: t('gen_sources') })) : null,
          c.author && c.origin === 'community' ? el('p', { class: 'attribution', text: t('by') + ' ' + c.author }) : null);
        sheet.append(sol);
        sheet.append(shareBlock());
        const ns = await nextStepCard();
        sheet.append(el('div', { class: 'next-row' },
          el('button', { class: 'btn primary', type: 'button', id: 'next-btn', onclick: next }, t('next'), el('span', { class: 'arrow', 'aria-hidden': 'true', text: '→' })),
          !st.solved && kind !== 'daily' ? el('button', { class: 'btn', type: 'button', id: 'restart-btn', onclick: restart }, svg(IC.redo), t('restart')) : null));
        if (ns) sheet.append(ns);
        sheet.append(el('div', { class: 'tools' },
          el('button', { class: 'link-btn', type: 'button', id: 'share-btn', onclick: share }, svg(IC.share), t('share')),
          me ? el('button', { class: 'link-btn', type: 'button', onclick: favorite }, svg(IC.star), t('favorite')) : null,
          el('span', { class: 'grow' }),
          el('button', { class: 'link-btn', type: 'button', id: 'report-btn', onclick: report }, svg(IC.flag), t('report'))));
        setTimeout(() => { const b = $('#next-btn', root); if (b) b.focus({ preventScroll: true }); }, 0);
      }
      root.replaceChildren(sheet, rail);
      if (st.finished && isNew === false && !reduceMotion()) {
        const top = sheet.getBoundingClientRect().top;
        if (top < 0) sheet.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    document.addEventListener('prefs-changed', (e) => {
      const { before, after } = e.detail;
      if (kind === 'clue') return;
      if (!before || before.choice !== after.choice) start();   // el país solo no reinicia la partida
      else render($('#answer', root) ? $('#answer', root).value : undefined);
    });
    // Sin preferencias: con growth.direct_start se empieza con la sugerencia del navegador, guardada
    // solo para esta sesión (no se recuerda sin que la persona lo elija); si no, el diálogo dispara el inicio.
    if (getPrefs() || kind === 'clue') start();
    else {
      growth().then(async (g) => {
        if (!g.direct_start || getPrefs()) return;
        const m = await meta();
        const sug = browserSuggestion(m.variants);
        setPrefs({ country: sug.country, choice: sug.choice, remember: false, auto: true });
        updatePrefsLabel();
        st.autoPrefs = true; uiEvent('prefs_auto');
        start();
      });
    }
  }

  // ── Ejemplos resolubles (inicio y lecciones) ──
  function TryWidget(box) {
    const form = $('form', box); const input = $('input', form); const fb = $('.feedback', box);
    const answer = lettersOf(box.dataset.answer);
    form.hidden = false;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = lettersOf(input.value);
      if (!v) { input.focus(); return; }
      if (v === answer) {
        box.classList.add('solved'); fb.className = 'feedback ok'; fb.textContent = box.dataset.ok;
        const d = $('.solution-details', box); if (d) d.open = true;
        input.setAttribute('aria-invalid', 'false');
      } else {
        fb.className = 'feedback bad'; fb.textContent = box.dataset.bad;
        if (!reduceMotion()) { form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake'); }
      }
    });
    $('.solution-details', box).addEventListener('toggle', (e) => { if (e.target.open) box.classList.add('solved'); });
  }
  $$('.try').forEach(TryWidget);
  $$('.shuffle span').forEach((s) => { s.style.setProperty('--from', s.dataset.from); s.style.setProperty('--to', s.dataset.to); s.style.setProperty('--i', s.dataset.from); });
  const ft = $('.filter-toggle');
  if (ft) {
    const f = $('#filters');
    if (location.search.length > 1) { f.classList.add('open'); ft.setAttribute('aria-expanded', 'true'); }
    ft.addEventListener('click', () => { const open = !f.classList.contains('open'); f.classList.toggle('open', open); ft.setAttribute('aria-expanded', String(open)); });
    $$('select', f).forEach((s) => s.addEventListener('change', () => { if (window.matchMedia('(min-width: 901px)').matches) f.submit(); }));
  }

  // ── Contribuciones ──
  async function Contribute(root) {
    const m = await meta();
    const prefs = getPrefs() || {};
    const startedAt = Date.now();
    const langSel = el('select', { name: 'language_code', id: 'f-language', required: true }, m.languages.filter((l) => l.enabled).map((l) => el('option', { value: l.code, selected: (prefs.choice || L).startsWith(l.code), text: l.name_native })));
    const varSel = el('select', { name: 'variant_code', id: 'f-variant' });
    const fillVariants = () => {
      varSel.replaceChildren(el('option', { value: '', text: t('f_variant_general') }), ...m.variants.filter((v) => v.language_code === langSel.value).sort((a, b) => a.name_native.localeCompare(b.name_native, 'es')).map((v) => el('option', { value: v.code, selected: v.code === prefs.choice, text: v.name_native })));
    };
    langSel.addEventListener('change', fillVariants); fillVariants();
    const mechs = ['anagram', 'hidden', 'reversal', 'container', 'deletion', 'charade', 'homophone', 'double_definition', 'initials', 'cryptic_definition', 'combination'];
    const field = (label, input, hint) => el('label', { class: 'field' }, el('span', {}, label, hint ? el('span', { class: 'hint', text: ' — ' + hint }) : null), input);
    const errBox = el('p', { class: 'field-error', role: 'alert', id: 'form-error' });
    const clueIn = el('input', { name: 'clue_text', id: 'f-clue', required: true, maxlength: '300', placeholder: L === 'es' ? 'Ramo revuelto para el sentimiento (4)' : 'Cheater reformed as an educator (7)' });
    const sendBtn = el('button', { class: 'btn primary', type: 'submit', id: 'f-send', text: t('f_send') });
    const form = el('form', { class: 'form', id: 'contribute-form', novalidate: true },
      el('div', { class: 'form-section' }, el('h2', { text: t('c_sec_clue') }),
        field(t('f_clue'), clueIn, t('f_clue_hint')),
        el('div', { class: 'row' },
          field(t('f_answer'), el('input', { name: 'answer', id: 'f-answer', required: true, maxlength: '60', autocapitalize: 'characters' })),
          field(t('f_definition'), el('input', { name: 'definition', id: 'f-definition', maxlength: '200' })))),
      el('div', { class: 'form-section' }, el('h2', { text: t('c_sec_how') }),
        field(t('f_explanation'), el('textarea', { name: 'explanation', id: 'f-explanation', required: true, maxlength: '2000' }), t('f_expl_hint')),
        field(t('f_mechanism'), el('select', { name: 'mechanism', id: 'f-mechanism' }, mechs.map((x) => el('option', { value: x, text: t('mech_' + x) }))))),
      el('div', { class: 'form-section' }, el('h2', { text: t('c_sec_data') }),
        el('div', { class: 'row' }, field(t('f_language'), langSel), field(t('f_variant'), varSel)),
        el('div', { class: 'row' },
          field(t('f_category'), el('select', { name: 'category', id: 'f-category' }, BOOT.categories.map((c) => el('option', { value: c.slug, text: L === 'es' ? c.name_es : c.name_en })))),
          field(t('f_difficulty'), el('select', { name: 'difficulty', id: 'f-difficulty' }, [1, 2, 3, 4, 5].map((d) => el('option', { value: d, selected: d === 2, text: t('diff_' + d) }))))),
        el('div', { class: 'row' }, field(t('f_name'), el('input', { name: 'public_name', id: 'f-name', maxlength: '60' })), field(t('f_reference'), el('input', { name: 'reference', id: 'f-reference', maxlength: '300' })))),
      el('label', { class: 'hp', 'aria-hidden': 'true' }, 'Website', el('input', { name: 'website', tabindex: '-1', autocomplete: 'off' })),
      el('div', { class: 'form-section' }, el('h2', { text: t('c_sec_rights') }),
        el('label', { class: 'check' }, el('input', { type: 'checkbox', name: 'rights_confirmed', id: 'f-rights', required: true }), el('span', { text: t('f_rights') })),
        el('label', { class: 'check' }, el('input', { type: 'checkbox', name: 'terms_accepted', id: 'f-terms', required: true }), el('span', {}, t('f_terms'), ' ', el('a', { href: route('terms'), target: '_blank', rel: 'noopener', text: t('terms_title') + ' ↗' })))),
      errBox,
      el('div', { class: 'form-actions' }, sendBtn, el('span', { class: 'small muted', text: t('c_aside') })));
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); errBox.textContent = '';
      $$('[aria-invalid]', form).forEach((x) => x.removeAttribute('aria-invalid'));
      const fd = new FormData(form);
      const body = Object.fromEntries(fd.entries());
      body.rights_confirmed = form.rights_confirmed.checked; body.terms_accepted = form.terms_accepted.checked;
      body.difficulty = Number(body.difficulty); body.form_started_at = startedAt;
      if (!body.variant_code) delete body.variant_code;
      sendBtn.setAttribute('aria-busy', 'true'); sendBtn.disabled = true;
      try {
        const r = await api('/api/submissions', { method: 'POST', body });
        root.replaceChildren(el('div', { class: 'done-box', role: 'status' },
          el('p', { class: 'eyebrow', text: t('st_sent') }), el('h2', { text: t('sent_title') }), el('p', { text: t('sent_lead') }), el('p', { class: 'code-box', id: 'tracking-code', text: r.tracking_code }),
          el('div', { class: 'form-actions' }, el('a', { class: 'btn ink', href: route('submission', '?code=' + encodeURIComponent(r.tracking_code)), text: t('status_title') }),
            el('a', { class: 'link-btn', href: route('play'), text: t('home_cta') }))));
        window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
      } catch (err) {
        const fields = (err.data && err.data.details && err.data.details.fields) || [];
        errBox.textContent = (err.data && err.data.message) || t('error_generic');
        fields.forEach((f) => { const n = form.elements[f]; if (n && n.setAttribute) n.setAttribute('aria-invalid', 'true'); });
        const firstBad = fields.length && form.elements[fields[0]]; if (firstBad && firstBad.focus) firstBad.focus();
      } finally { sendBtn.removeAttribute('aria-busy'); sendBtn.disabled = false; }
    });
    root.replaceChildren(form);
  }

  async function SubmissionStatus(root) {
    const params = new URLSearchParams(location.search);
    const code = el('input', { id: 's-code', required: true, value: params.get('code') || '', autocomplete: 'off', spellcheck: 'false' });
    const out = el('div', { id: 'status-out', 'aria-live': 'polite' });
    const form = el('form', { class: 'answer-form' }, code, el('button', { class: 'btn ink', type: 'submit', text: t('status_check') }));
    const order = ['pending', 'in_review', 'needs_changes', 'approved', 'published'];
    async function load() {
      out.textContent = '';
      if (!code.value.trim()) return;
      try {
        const s = await api('/api/submissions/status?code=' + encodeURIComponent(code.value.trim()));
        const seen = new Set(s.history.map((h) => h.status));
        const at = Object.fromEntries(s.history.map((h) => [h.status, h.at]));
        const steps = s.status === 'rejected' ? [...order.filter((x) => seen.has(x)), 'rejected'] : order.filter((x) => x !== 'needs_changes' || seen.has('needs_changes'));
        out.append(el('div', { class: 'sub-view' },
          el('p', {}, el('span', { class: 'status-pill ' + s.status, id: 'status-pill', text: t('st_' + s.status) })),
          el('p', { class: 'clue-text', text: s.clue_text }), el('p', { class: 'muted', text: t('f_answer') + ': ' + s.answer }),
          s.moderator_note ? el('div', { class: 'notice' }, el('p', {}, el('strong', { text: t('moderator_note') + ': ' }), s.moderator_note)) : null,
          el('ol', { class: 'timeline' }, steps.map((x) => el('li', { class: x === s.status ? 'current' : seen.has(x) ? 'done' : '' },
            el('span', {}, el('b', { text: t('st_' + x) }), at[x] ? new Date(at[x]).toLocaleString(L) : t('st_' + x + '_d')))))));
        if (s.status === 'needs_changes') {
          const c2 = el('input', { value: s.clue_text, maxlength: '300' }); const a2 = el('input', { value: s.answer, maxlength: '60' });
          const e2 = el('textarea', { maxlength: '2000' }); e2.value = s.explanation;
          const f2 = el('form', { class: 'form' }, el('label', { class: 'field' }, el('span', { text: t('f_clue') }), c2), el('label', { class: 'field' }, el('span', { text: t('f_answer') }), a2),
            el('label', { class: 'field' }, el('span', { text: t('f_explanation') }), e2), el('div', {}, el('button', { class: 'btn primary', type: 'submit', text: t('resubmit') })));
          f2.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            try { await api('/api/submissions/resubmit', { method: 'POST', body: { code: code.value.trim(), clue_text: c2.value, answer: a2.value, explanation: e2.value } }); load(); } catch (err) { toast((err.data && err.data.message) || t('error_generic')); }
          });
          out.append(f2);
        }
      } catch (e) { out.append(el('div', { class: 'notice error' }, el('p', { text: e.status === 404 ? (L === 'es' ? 'No encontramos una propuesta con ese código.' : 'No submission matches that code.') : t('error_generic') }))); }
    }
    form.addEventListener('submit', (e) => { e.preventDefault(); load(); });
    root.append(el('label', { class: 'field' }, el('span', { text: t('status_code') }), form), out);
    if (code.value) load();
  }

  // ── Cuenta (el perfil vive en /js/profile.js) ──
  // ?next=/es/desafios/…: después de entrar se vuelve a esa página (solo rutas de este sitio).
  const nextPath = () => { const n = new URLSearchParams(location.search).get('next') || ''; return /^\/[a-z]{2}(\/[\w\-\/]*)?$/.test(n) ? n : null; };
  // Plan Plus: tarjeta en la cuenta que lleva a la página del plan (ver public/js/plus.js).
  async function PlusCard(root) {
    let st;
    try { st = await api('/api/billing/plus'); } catch (e) { return; }
    const fmt = (iso) => new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
    root.append(el('section', { class: 'auth-card plus-card', id: 'plus' },
      el('h2', {}, el('span', { class: 'plus-badge', text: 'Plus' })),
      st.active
        ? el('p', { text: 'Sos Plus hasta el ' + fmt(st.until) + (st.subscription && st.subscription.status === 'ACTIVE' ? ' y se renueva solo.' : '.') })
        : el('p', { text: `10 crípticos difíciles nuevos por día, tu nivel contra la comunidad y cero anuncios. ${st.plans.monthly.price} por mes o ${st.plans.yearly.price} por año.` + (st.trial && st.trial.can_start ? ` Probalo ${st.trial.days} días gratis, sin tarjeta.` : '') }),
      el('div', { class: 'form-actions' }, el('a', { class: 'btn ' + (st.active ? '' : 'primary'), href: route('plus'), text: st.active ? 'Ir a tu Plus' : 'Conocer Plus' }))));
  }

  async function Account(root) {
    await authReady;
    const viaRaw = new URLSearchParams(location.search).get('via');
    const via = viaRaw === 'post_solve' ? 'post_solve' : null;
    // Desde «Creá tu cuenta y probá Plus gratis»: al registrarse, la prueba empieza sola.
    const plusTrialVia = viaRaw === 'plus_trial';
    // Desde un botón de pago sin cuenta (?plan=founder|yearly|monthly): después de entrar sigue directo al pago.
    const planRaw = new URLSearchParams(location.search).get('plan');
    const buyPlan = ['founder', 'yearly', 'monthly'].includes(planRaw) ? planRaw : null;
    // Cuenta nueva = prueba de Plus incluida (growth.plus_trial_on_signup), o pedida desde Plus.
    const g = await meta().then((m) => m.growth || {}).catch(() => ({}));
    const trialDays = g.plus_trial_days > 0 && (plusTrialVia || g.plus_trial_on_signup) ? g.plus_trial_days : 0;
    if (me) {
      root.append(el('div', { class: 'auth-card' }, el('p', { class: 'serif', style: 'font-size:1.6rem', text: me.username }),
        el('div', { class: 'form-actions' }, el('a', { class: 'btn ink', href: route('profile'), text: t('nav_profile') }),
          el('button', { class: 'btn', type: 'button', id: 'logout-btn', text: t('logout'), onclick: async () => { await api('/api/auth/logout', { method: 'POST', body: {} }); location.reload(); } }))));
      await PlusCard(root);
      return;
    }
    const mk = (kind) => {
      const u = el('input', { name: 'username', autocomplete: 'username', required: true, maxlength: '30' });
      const p = el('input', { name: 'password', type: 'password', autocomplete: kind === 'login' ? 'current-password' : 'new-password', required: true, minlength: kind === 'login' ? null : '10' });
      const e = el('input', { name: 'email', type: 'email', autocomplete: 'email' });
      const err = el('p', { class: 'field-error', role: 'alert' });
      // Crear cuenta exige confirmar la edad y aceptar Términos y Privacidad.
      const ok = el('input', { type: 'checkbox', name: 'accept', required: true });
      const accept = kind === 'register' ? el('label', { class: 'check' }, ok, el('span', {}, t('accept_terms_a'), el('a', { href: route('terms'), target: '_blank', text: t('terms_title') }),
        t('accept_terms_b'), el('a', { href: route('privacy'), target: '_blank', text: t('privacy_title') }), '.')) : null;
      const btn = el('button', { class: 'btn ' + (kind === 'login' ? 'ink' : 'primary'), type: 'submit', text: t(kind) });
      const f = el('form', { class: 'form auth-card', id: kind + '-form' }, el('h2', { text: t(kind) }),
        el('label', { class: 'field' }, el('span', { text: t('username') }), u), el('label', { class: 'field' }, el('span', {}, t('password'), kind === 'register' ? el('span', { class: 'hint', text: ' — ' + t('pw_rules') }) : null), p),
        kind === 'register' ? el('label', { class: 'field' }, el('span', { text: t('email_optional') }), e) : null, accept,
        kind === 'register' && trialDays && L === 'es' && !buyPlan ? el('p', { class: 'small plus-signup-gift' }, el('span', { class: 'plus-badge', text: 'Plus' }), ` Tu cuenta incluye ${trialDays} días de Plus gratis. Sin tarjeta; después seguís gratis.`) : null,
        err, el('div', {}, btn));
      f.addEventListener('submit', async (ev) => {
        ev.preventDefault(); err.textContent = ''; btn.setAttribute('aria-busy', 'true');
        try {
          const r = await api('/api/auth/' + kind, { method: 'POST', body: { username: u.value, password: p.value, email: e.value || null,
            ...(kind === 'register' ? { accept: ok.checked, origin: await visitOrigin(), via: via || (plusTrialVia ? 'plus_trial' : undefined), plus_trial: trialDays > 0 || undefined } : {}) } });
          if (r && r.csrf) csrf = r.csrf;
          // Con la prueba recién empezada, a Plus a jugar los 10 de hoy, salvo que venga de otra página o tenga
          // partidas de este navegador para sumar (eso se ofrece en el perfil).
          location.href = buyPlan ? route('plus') + '?plan=' + buyPlan : nextPath() || (r && r.plus_trial && !via && !r.link_offer ? route('plus') + '?bienvenida=1' : route('profile'));
        } catch (x) { err.textContent = (x.data && x.data.message) || t('error_generic'); btn.removeAttribute('aria-busy'); }
      });
      return f;
    };
    // Si llega desde la invitación al resolver, el registro va primero y se explica qué pasa con sus partidas.
    if (buyPlan) root.append(el('p', { class: 'lead', id: 'account-via', text: buyPlan === 'founder' ? 'Creá tu cuenta gratis en un minuto (o entrá con la tuya) y seguís directo al pago del plan Fundador. Tu Plus queda en tu cuenta para siempre.' : 'Creá tu cuenta gratis en un minuto (o entrá con la tuya) y seguís directo al pago. Tu Plus queda en tu cuenta.' }), el('div', { class: 'cols' }, mk('register'), mk('login')));
    else if (via) root.append(el('p', { class: 'lead', id: 'account-via', text: t('account_via_lead') }), el('div', { class: 'cols' }, mk('register'), mk('login')));
    else if (plusTrialVia) root.append(el('p', { class: 'lead', id: 'account-via', text: trialDays ? (new URLSearchParams(location.search).get('limite') ? `Creá tu cuenta gratis en un minuto y jugá ilimitado ${trialDays} días con Plus, sin tarjeta.` : `Creá tu cuenta gratis en un minuto y llevate ${trialDays} días de Plus: 10 crípticos difíciles nuevos por día, sin tarjeta.`) : 'Creá tu cuenta gratis en un minuto.' }), el('div', { class: 'cols' }, mk('register'), mk('login')));
    else root.append(el('div', { class: 'cols' }, mk('login'), mk('register')));
  }

  // ── Prueba gratis de Plus: aviso cuando termina pronto o ya terminó (docs/PLUS.md) ──
  // Barra fina arriba del contenido, una vez por sesión de la pestaña; «×» la calla un día.
  // Franja de Plus en el inicio: se cuenta el toque y no se le muestra a quien ya es Plus.
  const band = document.getElementById('plus-band');
  if (band) {
    const cta = document.getElementById('plus-band-cta');
    if (cta) cta.addEventListener('click', () => uiEvent('plus_band_click'));
    authReady.then(() => { if (isPlusMe()) band.remove(); });
  }
  // Pago directo desde cualquier aviso: abre el checkout de Polar del plan elegido.
  async function plusCheckout(plan, btn, err) {
    uiEvent('plus_checkout_' + plan); if (btn) btn.setAttribute('aria-busy', 'true');
    try { const r = await api('/api/billing/plus/checkout', { method: 'POST', body: { plan } }); location.href = r.url; }
    catch (x) { if (err) err.textContent = (x.data && x.data.message) || t('error_generic'); if (btn) btn.removeAttribute('aria-busy'); }
  }
  // Fin de la prueba: el momento de cobrar. El último día y hasta 14 días después se abre una vez por día una
  // ventana con los planes y pago directo (Fundador primero mientras esté abierto); los otros días, la barra.
  function trialOffer(st, ended) {
    const today = new Date().toISOString().slice(0, 10);
    try { if (localStorage.getItem('pc_trial_offer_day') === today) return false; localStorage.setItem('pc_trial_offer_day', today); } catch (e) { return false; }
    const err = el('p', { class: 'field-error', role: 'alert' });
    const f = st.plans && st.plans.founder;
    const opts = [];
    const opt = (plan, title, price, note, cls) => {
      const btn = el('button', { class: 'btn ' + cls, type: 'button', id: 'trial-offer-' + plan, onclick: () => { uiEvent('plus_trial_offer_click'); plusCheckout(plan, btn, err); } }, title + ' · ' + price + ' →');
      return el('div', { class: 'trial-offer-opt' + (plan === 'founder' ? ' best' : '') }, btn, note ? el('p', { class: 'small muted', text: note }) : null);
    };
    if (f && f.available) {
      const until = f.until ? new Date(f.until + 'T12:00:00Z').toLocaleDateString('es', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : '';
      opts.push(el('p', { class: 'free-limit-eyebrow' }, el('span', { class: 'plus-badge', text: 'Plus' }), ` Oferta Fundador · quedan ${f.left} de ${f.slots} lugares`),
        opt('founder', 'Plus para siempre', f.price, `Pagás una vez, jugás para siempre. Sin renovaciones.${until ? ' Solo hasta el ' + until + '.' : ''}`, 'primary big'));
    }
    if (st.plans && st.plans.yearly && st.plans.yearly.available) opts.push(opt('yearly', 'Anual', st.plans.yearly.price + '/año', 'Equivale a USD 1 por mes.', f && f.available ? 'ink' : 'primary big'));
    if (st.plans && st.plans.monthly && st.plans.monthly.available) opts.push(opt('monthly', 'Mensual', st.plans.monthly.price + '/mes', null, 'quiet'));
    if (!opts.length) return false;
    const dlg = el('dialog', { 'aria-labelledby': 'trial-offer-title', class: 'trial-offer', id: 'trial-offer' }, el('div', { class: 'dialog-body' },
      el('div', { class: 'dialog-head' }, el('div', {},
        el('h2', { id: 'trial-offer-title', text: ended ? 'Tu prueba de Plus terminó' : 'Tu prueba de Plus termina hoy' }),
        el('p', { text: ended ? 'Volvés al plan gratis: 8 crípticos por día y con anuncios. ¿Seguimos con Plus?' : 'Mañana volvés al plan gratis: 8 crípticos por día y con anuncios. Seguí sin cortar.' })),
        el('button', { type: 'button', class: 'icon-btn dialog-close', 'aria-label': t('close'), onclick: () => dlg.close() }, svg(IC.close))),
      el('ul', { class: 'free-limit-perks' },
        el('li', { text: 'Crípticos ilimitados, todos los días' }), el('li', { text: '10 crípticos difíciles nuevos por día' }),
        el('li', { text: 'Sin anuncios y con tu racha protegida' })),
      ...opts, err,
      el('p', { class: 'small muted', text: 'Pago seguro con tarjeta. Impuestos incluidos. Garantía de 10 días: si no te gusta, te devolvemos la plata.' }),
      el('button', { type: 'button', class: 'link-btn', text: 'Ahora no', onclick: () => { uiEvent('plus_trial_offer_dismiss'); dlg.close(); } })));
    dlg.addEventListener('close', () => dlg.remove());
    ($('#dialog-root') || document.body).append(dlg); dlg.showModal();
    uiEvent('plus_trial_offer_shown');
    return true;
  }
  authReady.then(() => {
    if (L !== 'es' || !me || !me.plus_trial_at || !me.plus_until || BOOT.page === 'plus') return;
    const end = Date.parse(me.plus_until);
    const left = Math.ceil((end - Date.now()) / 86400000);
    const ended = end <= Date.now();
    if (!ended && left > 2) return;
    if (ended && Date.now() - end > 14 * 86400000) return;
    // Si pagó durante la prueba, la cuenta ya tiene suscripción: no se avisa.
    api('/api/billing/plus').then((st) => {
      if (!st || !st.trial || (!st.trial.active && !(st.trial.used && !st.active))) return;
      if ((ended || left <= 1) && trialOffer(st, ended)) return;
      try { if (sessionStorage.getItem('pc_trial_bar') || Number(localStorage.getItem('pc_trial_bar_snooze') || 0) > Date.now()) return; sessionStorage.setItem('pc_trial_bar', '1'); } catch (e) { /* sin almacenamiento */ }
      const main = document.querySelector('main') || document.body;
      const f = st.plans && st.plans.founder && st.plans.founder.available ? st.plans.founder : null;
      const text = ended ? 'Tu prueba de Plus terminó.' : `Tu prueba de Plus termina ${left <= 1 ? 'hoy' : 'en ' + left + ' días'}.`;
      const err = el('span', { class: 'field-error', role: 'alert' });
      const plan = f ? 'founder' : 'yearly';
      const buy = el('button', { class: 'btn primary small', type: 'button', id: 'plus-trial-bar-cta', text: f ? `Plus para siempre · ${f.price}` : 'Seguir con Plus · USD 1/mes',
        onclick: () => { uiEvent('plus_trial_banner_click'); plusCheckout(plan, buy, err); } });
      const bar = el('aside', { class: 'notice plus-trial-bar', id: 'plus-trial-bar', 'aria-label': 'Plus' },
        el('span', { class: 'plus-badge', text: 'Plus' }), ' ', el('a', { href: route('plus') + '#plus-plans', text: text + (f ? ' Pagás una vez y jugás para siempre.' : ' Seguí desde USD 1 al mes.'), onclick: () => uiEvent('plus_trial_banner_click') }), ' ', buy, ' ', err,
        el('button', { class: 'btn quiet small', type: 'button', 'aria-label': 'Cerrar', text: '×', onclick: () => { try { localStorage.setItem('pc_trial_bar_snooze', String(Date.now() + 86400000)); } catch (e) { /* sin almacenamiento */ } bar.remove(); } }));
      main.prepend(bar);
      uiEvent('plus_trial_banner_shown');
    }).catch(() => {});
  });

  // ── Regalo de Plus para cuentas que nunca lo probaron (growth.plus_gift_bar, docs/PLUS.md) ──
  // Barra arriba del contenido, una vez por sesión; un toque activa la prueba y lleva a los crípticos Plus.
  authReady.then(async () => {
    if (L !== 'es' || !me || me.role !== 'player' || me.plus_trial_at || isPlusMe() || ['plus', 'account'].includes(BOOT.page)) return;
    const g = await growth();
    if (!g.plus_gift_bar || !(g.plus_trial_days > 0)) return;
    try { if (sessionStorage.getItem('pc_gift_bar') || Number(localStorage.getItem('pc_gift_snooze') || 0) > Date.now()) return; sessionStorage.setItem('pc_gift_bar', '1'); } catch (e) { return; }
    let st;
    try { st = await api('/api/billing/plus'); } catch (e) { return; }
    if (!st || !st.trial || !st.trial.can_start) return;
    const main = document.querySelector('main') || document.body;
    const err = el('span', { class: 'field-error', role: 'alert' });
    const btn = el('button', { class: 'btn primary small', type: 'button', id: 'plus-gift-cta', text: 'Activarlos', onclick: async () => {
      uiEvent('plus_gift_click'); btn.setAttribute('aria-busy', 'true');
      try { await api('/api/billing/plus/trial', { method: 'POST', body: {} }); location.href = route('plus') + '?bienvenida=1'; }
      catch (x) { err.textContent = (x.data && x.data.message) || t('error_generic'); btn.removeAttribute('aria-busy'); }
    } });
    const bar = el('aside', { class: 'notice plus-trial-bar plus-gift-bar', id: 'plus-gift-bar', 'aria-label': 'Plus' },
      el('span', { class: 'plus-badge', text: 'Plus' }), ' ',
      el('span', { text: `Tenés ${g.plus_trial_days} días de Plus de regalo: 10 crípticos difíciles nuevos por día. Sin tarjeta.` }), ' ', btn, ' ', err,
      el('button', { class: 'btn quiet small', type: 'button', 'aria-label': 'Cerrar', text: '×', onclick: () => {
        uiEvent('plus_gift_dismiss');
        try { localStorage.setItem('pc_gift_snooze', String(Date.now() + 7 * 86400000)); } catch (e) { /* sin almacenamiento */ }
        bar.remove();
      } }));
    main.prepend(bar);
    uiEvent('plus_gift_shown');
  });

  // ── Arranque por página ──
  const game = $('#game');
  if (game) Game(game, { kind: BOOT.page === 'daily' ? 'daily' : BOOT.page === 'plus' ? 'plus' : BOOT.page === 'clue' ? 'clue' : 'play' });
  if ($('#contribute-root')) Contribute($('#contribute-root'));
  if ($('#submission-root')) SubmissionStatus($('#submission-root'));
  if ($('#account-root')) Account($('#account-root'));
  window.__cripta = { openPrefs, getPrefs, el, t, api, route, toast, authReady, getMe: () => me, countryName, meta, store };
})();
