/* Play Crípticos Plus: planes, vuelta desde el pago y comparación con la comunidad. Ver docs/PLUS.md. */
(function () {
  'use strict';
  const C = window.__cripta;
  if (!C) return;
  const { el, api, route, toast } = C;
  const uiEvent = (kind) => { if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return; api('/api/ui-event', { method: 'POST', body: { kind }, keepalive: true }).catch(() => {}); };
  const $ = (s) => document.querySelector(s);
  const fmtDate = (iso) => new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
  const fmtTime = (ms) => { if (ms == null) return '—'; const s = Math.round(ms / 1000); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; };
  const pct = (v) => (v == null ? '—' : String(v).replace('.', ',') + '%');
  const dec = (v) => (v == null ? '—' : String(v).replace('.', ','));
  const errText = (x) => (x && x.data && x.data.message) || 'Algo salió mal. Probá de nuevo.';

  // Vuelta desde el checkout: el beneficio lo da el webhook, que puede tardar unos segundos.
  async function returnFromCheckout() {
    const q = new URLSearchParams(location.search);
    if (q.get('plus') !== 'ok') return;
    history.replaceState(null, '', location.pathname);
    await C.authReady;
    if (!C.getMe()) { toast('Entrá con tu cuenta para ver tu Plus.'); return; }
    toast('¡Gracias! Estamos activando tu Plus…');
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r, 2500));
      try { if ((await api('/api/billing/plus')).active) { location.reload(); return; } } catch (e) { /* reintenta */ }
    }
    toast('El pago se está procesando. En unos minutos tu cuenta queda Plus; si no, escribinos.');
  }

  async function plans() {
    const box = $('#plus-plans');
    if (!box) return;
    await C.authReady;
    let st;
    try { st = await api('/api/billing/plus'); } catch (e) { return; }
    const me = C.getMe();
    // Vuelta del registro desde un botón de pago (?plan=…): se abre el pago de ese plan sin otro clic.
    const q = new URLSearchParams(location.search);
    const wanted = me && ['founder', 'yearly', 'monthly'].includes(q.get('plan')) ? q.get('plan') : null;
    if (q.has('plan')) history.replaceState(null, '', location.pathname + '#plus-plans');
    if (st.active && st.founder && st.founder.owned) {
      box.replaceChildren(el('article', { class: 'plan mine' }, el('h3', { text: 'Sos fundador' }),
        el('p', { text: '¡Gracias por apoyar Play Crípticos desde el principio! Tenés Plus para siempre, sin renovaciones.' })));
      return;
    }
    if (st.active && !(st.trial && st.trial.active)) {
      const sub = st.subscription;
      const renews = sub && ['active', 'on_trial', 'past_due'].includes(sub.status);
      box.replaceChildren(el('article', { class: 'plan mine' }, el('h3', { text: 'Tu suscripción' }),
        el('p', { text: renews ? `Plan ${sub.plan === 'yearly' ? 'anual' : 'mensual'}, activo hasta el ${fmtDate(st.until)}. Se renueva solo.`
          : sub && sub.status === 'cancelled' ? `Cancelada: seguís con Plus hasta el ${fmtDate(st.until)}.` : `Sos Plus hasta el ${fmtDate(st.until)}.` }),
        sub ? el('p', {}, el('a', { class: 'btn', href: st.manage_url, target: '_blank', rel: 'noopener', text: renews ? 'Administrar o cancelar' : 'Administrar mi plan' })) : null));
      return;
    }
    // Prueba gratis: el estado exacto (ya usada, o con una suscripción anterior) lo dice el servidor.
    const trialBox = $('#plus-trial');
    if (trialBox && st.trial && !st.trial.can_start && me) trialBox.remove();
    if (st.trial && st.trial.active && st.trial.ends) {
      const left = Math.max(1, Math.ceil((Date.parse(st.trial.ends) - Date.now()) / 86400000));
      box.before(el('p', { class: 'plus-guarantee', text: `Tu prueba gratis termina en ${left} ${left === 1 ? 'día' : 'días'} (${fmtDate(st.trial.ends)}). Para seguir con Plus elegí un plan: arranca hoy y no perdés nada de lo que jugaste.` }));
    }
    for (const card of box.querySelectorAll('.plan')) {
      const plan = card.dataset.plan;
      const slot = card.querySelector('.plan-cta');
      const info = st.plans[plan];
      if (plan === 'founder' && (!info || !info.available)) { card.remove(); if (wanted === 'founder') toast('La oferta Fundador ya cerró. Podés seguir con el plan anual.'); continue; }
      if (!info || !info.available) { slot.replaceChildren(el('button', { class: 'btn', type: 'button', disabled: true, text: 'Muy pronto' })); continue; }
      if (!me) { slot.replaceChildren(el('a', { class: 'btn primary', href: route('account') + '?plan=' + plan + '&next=' + encodeURIComponent(location.pathname), text: plan === 'founder' ? 'Quiero ser Fundador' : plan === 'yearly' ? 'Quiero el anual' : 'Quiero el mensual' }),
        el('p', { class: 'small muted', text: 'Primero creás tu cuenta gratis (un minuto) y seguís directo al pago.' })); continue; }
      const err = el('p', { class: 'field-error', role: 'alert' });
      const btn = el('button', { class: 'btn ' + (plan === 'monthly' ? 'ink' : 'primary'), type: 'button', text: plan === 'founder' ? 'Quiero ser fundador' : plan === 'yearly' ? 'Quiero el anual' : 'Quiero el mensual', onclick: async () => {
        err.textContent = ''; btn.setAttribute('aria-busy', 'true'); uiEvent('plus_checkout_' + plan);
        try { const r = await api('/api/billing/plus/checkout', { method: 'POST', body: { plan } }); location.href = r.url; } catch (x) { err.textContent = errText(x); btn.removeAttribute('aria-busy'); }
      } });
      slot.replaceChildren(btn, el('p', { class: 'small muted', text: plan === 'founder' ? 'Un solo pago con tarjeta. Impuestos incluidos. Garantía de 10 días.' : 'Pagás con tarjeta. Impuestos incluidos. Garantía de 10 días.' }), err);
      if (plan === wanted) { card.scrollIntoView({ block: 'center' }); toast('Te llevamos al pago seguro…'); btn.click(); }
    }
  }

  async function comparison() {
    const box = $('#plus-compare');
    if (!box) return;
    let r;
    try { r = await api('/api/plus/comparison'); } catch (e) { box.replaceChildren(el('p', { class: 'muted', text: errText(e) })); return; }
    const rows = r.rows.filter((x) => x.you.games || (x.community && x.community.games));
    box.replaceChildren(el('h2', { text: 'Vos contra la comunidad' }),
      el('p', { class: 'small muted', text: `Últimos ${r.days} días, por dificultad. Sin contar práctica, duelos ni torneos.` }),
      rows.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'pf-table compact plus-table' },
        el('thead', {}, el('tr', {}, ['Dificultad', 'Tus partidas', 'Tus aciertos', 'Comunidad', 'Tu tiempo', 'Comunidad', 'Tus pistas', 'Comunidad'].map((h) => el('th', { scope: 'col', text: h })))),
        el('tbody', {}, rows.map((x) => {
          const c = x.community || {};
          const better = (a, b, lower) => (a == null || b == null ? '' : (lower ? a < b : a > b) ? 'up' : a === b ? '' : 'down');
          return el('tr', {},
            el('th', { scope: 'row', text: '★'.repeat(x.difficulty) }),
            el('td', { text: String(x.you.games) }),
            el('td', { class: better(x.you.solve_rate, c.solve_rate, false), text: pct(x.you.solve_rate) }), el('td', { text: pct(c.solve_rate) }),
            el('td', { class: better(x.you.median_ms, c.median_ms, true), text: fmtTime(x.you.median_ms) }), el('td', { text: fmtTime(c.median_ms) }),
            el('td', { class: better(x.you.avg_hints, c.avg_hints, true), text: dec(x.you.avg_hints) }), el('td', { text: dec(c.avg_hints) }));
        }))))
        : el('p', { class: 'muted', text: 'Todavía no hay partidas suficientes para comparar. ¡Jugá unas cuantas y volvé!' }),
      el('p', { class: 'small muted', text: 'Tiempo: mediana de los crípticos resueltos. Pistas: promedio por partida.' }));
  }

  // Botón «Probá Plus N días gratis»: un toque, sin tarjeta.
  async function trialButton() {
    const btn = $('#plus-trial-start');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const err = $('#plus-trial-error');
      if (err) err.textContent = '';
      btn.setAttribute('aria-busy', 'true');
      try { await api('/api/billing/plus/trial', { method: 'POST', body: {} }); location.reload(); }
      catch (x) { if (err) err.textContent = errText(x); btn.removeAttribute('aria-busy'); }
    });
  }

  // Recién activada la prueba (al crear la cuenta o desde la barra de regalo): bienvenida y directo al juego.
  function welcome() {
    const q = new URLSearchParams(location.search);
    if (q.get('bienvenida') !== '1') return;
    history.replaceState(null, '', location.pathname);
    toast('¡Listo! Tu prueba de Plus empezó. Arrancá por el primero de los 10 de hoy.');
    const g = $('#game');
    if (g) setTimeout(() => g.scrollIntoView({ behavior: 'smooth', block: 'start' }), 400);
  }

  // Vista de la página para medir el embudo (una vez por sesión del navegador).
  try { if (!sessionStorage.getItem('pc_plus_view')) { sessionStorage.setItem('pc_plus_view', '1'); uiEvent('plus_page_view'); } } catch (e) { /* sin almacenamiento */ }
  trialButton();
  welcome();
  returnFromCheckout().then(() => Promise.all([plans(), comparison()]));
})();
