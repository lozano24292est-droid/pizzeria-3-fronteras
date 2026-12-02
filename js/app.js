/* ============ Arranque, login y estructura general ============ */
const TABS = [
  { id: 'resumen', t: 'Resumen', i: 'house', roles: ['admin'] },
  { id: 'pos', t: 'Nuevo pedido', i: 'pizza', roles: ['admin', 'mesera', 'delivery', 'caja'] },
  { id: 'mine', t: 'Pedidos', i: 'receipt', roles: ['admin', 'mesera', 'delivery'] },
  { id: 'cocina', t: 'Cocina', i: 'chef-hat', roles: ['admin', 'cocina'] },
  { id: 'cobrar', t: 'Cobrar', i: 'banknote', roles: ['admin', 'caja'] },
  { id: 'hist', t: 'Historial', i: 'scroll-text', roles: ['admin', 'caja'] },
  { id: 'balance', t: 'Balances', i: 'chart-column', roles: ['admin', 'caja'] },
  { id: 'gastos', t: 'Gastos y cierre', i: 'calculator', roles: ['admin', 'caja'] },
  { id: 'cobro', t: 'QR / Cuenta', i: 'smartphone', roles: ['admin', 'caja'] },
  { id: 'menu', t: 'Menú', i: 'clipboard-list', roles: ['admin'] },
  { id: 'users', t: 'Usuarios', i: 'users', roles: ['admin'] },
  { id: 'ajustes', t: 'Ajustes', i: 'settings', roles: ['admin'] }
];
const HOME = { admin: 'resumen', mesera: 'pos', delivery: 'pos', caja: 'cobrar', cocina: 'cocina' };
const SESSION = 'p3f_session_v1';

const App = {
  user: null, view: null, pin: '', sel: null,
  go(v) { this.view = v; try { sessionStorage.setItem('p3f_view', v); } catch (e) {} this.render(); window.scrollTo(0, 0); },
  logout() { this.user = null; try { localStorage.removeItem(SESSION); } catch (e) {} this.render(); },
  render() { this.user ? this.shell() : this.login(); },

  login() {
    if (DB.fresh) { // primera vez en este dispositivo: espera a bajar los usuarios reales
      const e = DB.status.err;
      $('#app').innerHTML = `<main class="login"><div class="login-card"><img class="login-logo" src="img/logo.webp" alt="3 Fronteras Pizza">
        <h1>3 Fronteras Pizza</h1><p class="muted" role="status">${e ? 'Sin conexión con la base de datos. Reintentando…' : 'Cargando usuarios… la primera vez puede tardar unos segundos.'}</p>
        ${e ? `<p class="muted"><small>${esc(e)}</small></p>` : '<div class="ugrid sel" aria-hidden="true"><i class="skel"></i><i class="skel"></i><i class="skel"></i><i class="skel"></i></div>'}</div></main>`;
      return;
    }
    // el administrador va al final: la pantalla la usa todo el personal y casi nadie necesita ese botón
    const us = DB.list('users').filter(u => u.on !== false).sort((a, b) => (a.rol === 'admin') - (b.rol === 'admin')), s = DB.settings();
    $('#app').innerHTML = `<main class="login"><div class="login-card"><img class="login-logo" src="img/logo.webp" alt="3 Fronteras Pizza">
      <h1>${esc(s.nombre || '3 Fronteras Pizza')}</h1>
      ${this.sel ? this.pinPad() : `<p class="muted">¿Quién eres?</p><div class="ugrid sel">${us.map(u => `<button class="ubtn" data-act="usel" data-id="${u.id}"><span class="av">${I(ROLE_ICON[u.rol])}</span><b>${esc(u.n)}</b>${u.n.trim().toLowerCase() === String(ROLES[u.rol]).toLowerCase() ? '' : `<small>${ROLES[u.rol]}</small>`}</button>`).join('')}</div>`}
      </div></main>`;
  },
  pinPad() {
    const u = DB.get('users', this.sel);
    return `<div class="pin"><button class="link" data-act="uback">← Cambiar usuario</button><div class="av big">${I(ROLE_ICON[u.rol])}</div><h3>${esc(u.n)}</h3>
      <div class="dots">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < this.pin.length ? 'f' : ''}"></i>`).join('')}</div>
      <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✔'].map(k => `<button data-act="pk" data-k="${k}" aria-label="${k === '⌫' ? 'Borrar' : k === '✔' ? 'Entrar' : k}">${k === '⌫' ? I('delete') : k === '✔' ? I('check') : k}</button>`).join('')}</div></div>`;
  },

  shell() {
    const u = this.user, tabs = TABS.filter(t => t.roles.includes(u.rol));
    if (!this.view || !tabs.some(t => t.id === this.view)) this.view = HOME[u.rol];
    const V = Views[this.view], st = DB.status, pend = DB.pending();
    const sy = st.sheets === 'err' || st.gh === 'err' ? ['err', 'Error de sincronización'] : st.sheets === 'ok' || st.gh === 'ok' ? (pend ? ['pend', pend + ' por subir'] : ['ok', 'Sincronizado']) : ['off', 'Solo local'];
    const keep = document.activeElement && document.activeElement.id;
    const nv0 = $('.nav'), sx = nv0 ? nv0.scrollLeft : 0, sy0 = nv0 ? nv0.scrollTop : 0; // el menú se reconstruye: recordar dónde estaba
    $('#app').innerHTML = `<a class="skip" href="#view">Saltar al contenido</a><div class="shell"><header class="top"><img src="img/logo.webp" alt=""><div class="brand"><b>${esc(DB.settings().nombre || '3 Fronteras Pizza')}</b><small>${I(ROLE_ICON[u.rol])} ${esc(u.n)}</small></div>
      <button class="sync ${sy[0]}" data-act="syncinfo" title="${sy[1]}"><i></i><span>${sy[1]}</span></button>
      <button class="ico" data-act="theme" title="Tema" aria-label="Cambiar tema">${I('sun-moon')}</button><button class="btn sm ghost out" data-act="logout">Salir</button></header>
      <nav class="nav">${tabs.map(t => `<button class="${t.id === this.view ? 'on' : ''}" data-act="go" data-v="${t.id}"><span>${I(t.i)}</span><em>${t.t}</em></button>`).join('')}</nav>
      <main class="main" id="view">${V.render()}</main></div>`;
    const nv = $('.nav');
    if (nv) { // mantener la posición del menú y asegurar que la pestaña activa quede a la vista
      nv.scrollLeft = sx; nv.scrollTop = sy0;
      const on = nv.querySelector('.on');
      if (on) {
        if (on.offsetLeft < nv.scrollLeft) nv.scrollLeft = on.offsetLeft - 8;
        else if (on.offsetLeft + on.offsetWidth > nv.scrollLeft + nv.clientWidth) nv.scrollLeft = on.offsetLeft + on.offsetWidth - nv.clientWidth + 8;
        if (on.offsetTop < nv.scrollTop) nv.scrollTop = on.offsetTop - 8;
        else if (on.offsetTop + on.offsetHeight > nv.scrollTop + nv.clientHeight) nv.scrollTop = on.offsetTop + on.offsetHeight - nv.clientHeight + 8;
      }
    }
    if (V.after) V.after();
  },
  async tryLogin() {
    const u = DB.get('users', this.sel);
    if (DB.hash(this.pin) === u.pin) { this.user = u; this.sel = null; this.pin = ''; try { localStorage.setItem(SESSION, u.id); } catch (e) {} this.view = null; this.render(); }
    else { toast('PIN incorrecto', 'err'); this.pin = ''; this.login(); }
  }
};
Actions.usel = d => { App.sel = d.id; App.pin = ''; App.login(); };
Actions.uback = () => { App.sel = null; App.pin = ''; App.login(); };
Actions.pk = d => {
  if (d.k === '⌫') App.pin = App.pin.slice(0, -1); else if (d.k === '✔') return App.tryLogin(); else if (App.pin.length < 6) App.pin += d.k;
  $('.dots').innerHTML = [0, 1, 2, 3, 4, 5].map(i => `<i class="${i < App.pin.length ? 'f' : ''}"></i>`).join('');
  const u = DB.get('users', App.sel); if (App.pin.length >= 4 && DB.hash(App.pin) === u.pin) App.tryLogin();
};
Actions.logout = () => App.logout();
Actions.theme = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('p3f_theme', t); } catch (e) {} };
Actions.syncinfo = () => {
  const st = DB.status, c = DB.cfg;
  openModal(`<h3>Estado de sincronización</h3><ul class="items compact"><li>Google Sheets: <b>${c.sheetsUrl ? st.sheets : 'no configurado'}</b> ${st.err ? `<div class="alert warn">${esc(st.err)}</div>` : ''}</li>
    <li>GitHub: <b>${c.ghToken ? st.gh : 'no configurado'}</b> ${st.ghErr ? `<div class="alert warn">${esc(st.ghErr)}</div>` : ''}</li><li>Cambios pendientes de subir: <b>${DB.pending()}</b></li>
    <li>Última vez: ${st.last ? new Date(st.last).toLocaleTimeString('es-BO') : '—'}</li></ul><div class="row end"><button class="btn" data-act="syncnow2">Sincronizar ahora</button><button class="btn primary" data-act="mclose">Cerrar</button></div>`, 'narrow');
};
Actions.syncnow2 = async () => { closeModal(); await Actions.syncnow(); };

// ---- arranque ----
(function boot() {
  try { document.documentElement.dataset.theme = localStorage.getItem('p3f_theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); } catch (e) {}
  DB.init();
  const m = location.hash.match(/cfg=([^&]+)/);
  if (m) { try { const o = JSON.parse(atob(m[1])); DB.saveCfg(o); history.replaceState(null, '', location.pathname + location.search); setTimeout(() => toast('Dispositivo conectado', 'ok'), 400); } catch (e) {} }
  try { const id = localStorage.getItem(SESSION), u = id && DB.get('users', id); if (u && u.on !== false) App.user = u; } catch (e) {}
  try { App.view = sessionStorage.getItem('p3f_view'); } catch (e) {}
  App.render(); DB.start();
  // re-render solo vistas "en vivo" cuando llegan datos y el usuario no está escribiendo
  const idle = () => !modalOpen() && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
  DB.on(e => {
    if (e.type === 'sync' && e.news && e.news.length && App.user && ['cocina', 'caja'].includes(App.user.rol) && e.news.some(o => o.estado === 'nuevo')) { beep(); toast('Nuevo pedido', 'ok'); }
    if (e.type === 'quota') toast('Memoria del dispositivo casi llena: exporta un respaldo', 'err');
    if (e.type === 'sync' && e.changed && App.user && Views[App.view] && Views[App.view].live && idle()) App.render();
    if (e.type === 'sync' && e.changed && App.user && App.view === 'pos' && $('#pgrid')) { $('#pgrid').innerHTML = productCards(); if (posTipo() === 'mesa' && $('#pctx')) $('#pctx').innerHTML = ctxHTML(); }
    if (e.type === 'sync' && !e.changed && App.user) { const s = $('.sync'); if (s) { const st = DB.status, pend = DB.pending(); s.className = 'sync ' + (st.sheets === 'err' || st.gh === 'err' ? 'err' : st.sheets === 'ok' || st.gh === 'ok' ? (pend ? 'pend' : 'ok') : 'off'); } }
    if (e.type === 'sync' && !App.user && !App.sel) App.login();
  });
  setInterval(() => { if (App.user && Views[App.view] && Views[App.view].live && idle() && !document.hidden) App.render(); }, 30000);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const had = !!navigator.serviceWorker.controller; let rl = false;
    // Si sale una versión nueva, recarga sola (solo si no hay un pedido a medias ni un diálogo abierto).
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !rl && !POS.cart.length && !modalOpen()) { rl = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
