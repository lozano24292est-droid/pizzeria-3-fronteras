/* ============================================================
   DB: almacenamiento local + sincronización con Google Sheets
   (Apps Script) y respaldo/sync con GitHub.
   Cada registro: {id, ..., _u: timestamp edición, _d: borrado lógico}
   Gana el registro con _u más reciente (last-write-wins).
   ============================================================ */
(function () {
  const LS = 'p3f_data_v1', LC = 'p3f_cfg_v1';
  const COLS = ['users', 'categories', 'products', 'orders', 'expenses', 'cierres', 'settings'];
  const DB = window.DB = { d: {}, dirty: {}, since: 0, ghDirty: false, cfg: {}, subs: [],
    status: { sheets: 'off', gh: 'off', last: 0, err: '', ghErr: '' } };
  let busy = false, pushT = null;

  // ---------- utilidades ----------
  DB.uid = p => (p || 'x') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  DB.hash = s => { // cyrb53: sólo separa roles operativos, no es seguridad fuerte
    s = 'p3f|' + s; let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  };
  const emit = e => DB.subs.forEach(f => { try { f(e); } catch (x) { console.error(x); } });
  DB.on = f => DB.subs.push(f);

  // ---------- configuración del dispositivo ----------
  DB.loadCfg = () => { let l = {}; try { l = JSON.parse(localStorage.getItem(LC) || '{}'); } catch (e) {} DB.cfg = Object.assign({}, window.APP_CONFIG || {}, l); };
  DB.saveCfg = c => { Object.assign(DB.cfg, c); try { localStorage.setItem(LC, JSON.stringify(DB.cfg)); } catch (e) {} emit({ type: 'cfg' }); };

  // ---------- persistencia ----------
  function save() {
    try { localStorage.setItem(LS, JSON.stringify({ d: DB.d, dirty: DB.dirty, since: DB.since, ghDirty: DB.ghDirty })); }
    catch (e) { console.warn('localStorage lleno', e); emit({ type: 'quota' }); }
  }
  function seed() {
    const S = o => Object.assign({ _u: 0 }, o);
    const sz = (...a) => a.map(([n, p]) => ({ n, p }));
    const P = (id, c, n, e, s, desc) => S({ id, c, n, e, s, desc: desc || '', on: true });
    DB.d = {
      settings: [S({ id: 'main', nombre: '3 Fronteras Pizza', moneda: 'Bs', mesas: 12, tel: '', direccion: '', pie: '¡Gracias por su preferencia!',
        exigirComp: true, banco: '', tipoCuenta: '', cuenta: '', titular: '', notaCobro: '', qr: '' })],
      users: [
        S({ id: 'u_admin', n: 'Administrador', rol: 'admin', pin: DB.hash('1234'), on: true }),
        S({ id: 'u_mesera1', n: 'Mesera 1', rol: 'mesera', pin: DB.hash('1111'), on: true }),
        S({ id: 'u_caja', n: 'Caja', rol: 'caja', pin: DB.hash('2222'), on: true }),
        S({ id: 'u_delivery', n: 'Delivery 1', rol: 'delivery', pin: DB.hash('3333'), on: true }),
        S({ id: 'u_cocina', n: 'Cocina', rol: 'cocina', pin: DB.hash('4444'), on: true })],
      categories: [S({ id: 'c_pizzas', n: 'Pizzas', e: '🍕', o: 1 }), S({ id: 'c_bebidas', n: 'Bebidas', e: '🥤', o: 2 }),
        S({ id: 'c_extras', n: 'Extras', e: '🍟', o: 3 }), S({ id: 'c_postres', n: 'Postres', e: '🍰', o: 4 })],
      products: [
        P('p_marg', 'c_pizzas', 'Margarita', '🍕', sz(['Personal', 30], ['Mediana', 55], ['Familiar', 80]), 'Tomate, mozzarella y albahaca'),
        P('p_pepe', 'c_pizzas', 'Pepperoni', '🍕', sz(['Personal', 35], ['Mediana', 60], ['Familiar', 90]), 'Mozzarella y pepperoni'),
        P('p_hawa', 'c_pizzas', 'Hawaiana', '🍍', sz(['Personal', 35], ['Mediana', 60], ['Familiar', 90]), 'Jamón y piña'),
        P('p_mixta', 'c_pizzas', 'Mixta', '🍕', sz(['Personal', 38], ['Mediana', 65], ['Familiar', 95]), 'Jamón, pepperoni, champiñón, aceituna'),
        P('p_4q', 'c_pizzas', 'Cuatro quesos', '🧀', sz(['Personal', 40], ['Mediana', 68], ['Familiar', 98]), ''),
        P('p_coca', 'c_bebidas', 'Gaseosa 2L', '🥤', sz(['', 18]), ''),
        P('p_coca1', 'c_bebidas', 'Gaseosa 500ml', '🥤', sz(['', 8]), ''),
        P('p_agua', 'c_bebidas', 'Agua', '💧', sz(['', 6]), ''),
        P('p_cerv', 'c_bebidas', 'Cerveza', '🍺', sz(['', 20]), ''),
        P('p_pan', 'c_extras', 'Pan al ajo', '🥖', sz(['', 15]), ''),
        P('p_papas', 'c_extras', 'Papas fritas', '🍟', sz(['', 18]), ''),
        P('p_helado', 'c_postres', 'Helado', '🍨', sz(['', 12]), '')],
      orders: [], expenses: [], cierres: []
    };
    DB.dirty = {}; DB.since = 0; DB.ghDirty = false;
  }
  DB.init = () => {
    DB.loadCfg();
    let hay = false;
    try { const o = JSON.parse(localStorage.getItem(LS)); if (o && o.d) { hay = true; DB.d = o.d; DB.dirty = o.dirty || {}; DB.since = o.since || 0; DB.ghDirty = !!o.ghDirty; } }
    catch (e) {}
    // Dispositivo nuevo con base de datos configurada: arranca vacío y baja los datos reales (no usa los PIN de fábrica).
    if (!hay && DB.cfg.sheetsUrl) { DB.d = {}; DB.dirty = {}; DB.since = 0; DB.ghDirty = false; }
    else if (!hay) seed();
    COLS.forEach(c => { if (!DB.d[c]) DB.d[c] = []; });
    DB.fresh = !!DB.cfg.sheetsUrl && !DB.list('users').length;
  };

  // ---------- CRUD ----------
  DB.all = c => DB.d[c];
  DB.list = c => DB.d[c].filter(r => !r._d);
  DB.get = (c, id) => DB.d[c].find(r => r.id === id && !r._d);
  DB.settings = () => DB.get('settings', 'main') || {};
  DB.put = (c, rec) => {
    if (!rec.id) rec.id = DB.uid(c[0]);
    rec._u = Date.now();
    const i = DB.d[c].findIndex(r => r.id === rec.id);
    if (i < 0) DB.d[c].push(rec); else DB.d[c][i] = rec;
    (DB.dirty[c] = DB.dirty[c] || {})[rec.id] = 1; DB.ghDirty = true;
    save(); emit({ type: 'local', col: c }); schedulePush(); return rec;
  };
  DB.del = (c, id) => { const r = DB.d[c].find(x => x.id === id); if (r) { r._d = 1; DB.put(c, r); } };
  DB.pending = () => Object.values(DB.dirty).reduce((a, o) => a + Object.keys(o).length, 0);
  DB.markAllDirty = () => { COLS.forEach(c => { DB.dirty[c] = {}; DB.d[c].forEach(r => { if (!r._u) r._u = 1; DB.dirty[c][r.id] = 1; }); }); DB.ghDirty = true; save(); };

  function merge(c, rec) {
    const arr = DB.d[c], i = arr.findIndex(r => r.id === rec.id);
    if (i < 0) { arr.push(rec); return 'new'; }
    if ((rec._u || 0) > (arr[i]._u || 0)) { arr[i] = rec; return 'upd'; }
    return null;
  }
  function mergeAll(data, fromGit) {
    let changed = false; const news = [];
    COLS.forEach(c => (data[c] || []).forEach(r => {
      const k = merge(c, r); if (k) { changed = true; if (c === 'orders' && k === 'new' && !r._d) news.push(r); }
    }));
    return { changed, news };
  }

  // ---------- Google Sheets (Apps Script) ----------
  async function call(payload, post) {
    const u = DB.cfg.sheetsUrl; if (!u) throw new Error('Sin URL');
    payload.key = DB.cfg.sheetsKey || '';
    let r;
    const sg = AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined;
    if (post) r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), redirect: 'follow', signal: sg });
    else r = await fetch(u + (u.includes('?') ? '&' : '?') + new URLSearchParams(payload), { redirect: 'follow', signal: sg });
    const t = await r.text(); let j;
    try { j = JSON.parse(t); } catch (e) { throw new Error('Respuesta inválida del script (revisa permisos "Cualquier persona")'); }
    if (!j.ok) throw new Error(j.error || 'Error del script');
    return j;
  }
  DB.sheetsCall = call;
  async function pushSheets() {
    const out = {}, snap = {};
    for (const c of Object.keys(DB.dirty)) {
      const ids = Object.keys(DB.dirty[c]); if (!ids.length) continue;
      out[c] = ids.map(id => DB.d[c].find(r => r.id === id)).filter(Boolean);
      snap[c] = out[c].map(r => [r.id, r._u]);
    }
    if (!Object.keys(out).length) return;
    await call({ action: 'push', data: out }, true);
    snap && Object.keys(snap).forEach(c => snap[c].forEach(([id, u]) => {
      const r = DB.d[c].find(x => x.id === id);
      if (r && r._u === u) delete DB.dirty[c][id];
    }));
  }
  async function pullSheets() {
    const primera = DB.since === 0;
    const j = await call({ action: 'pull', since: DB.since });
    const m = mergeAll(j.data || {});
    m.vacia = primera && !Object.keys(j.data || {}).length; // la hoja no tiene ningún dato todavía
    if (j.since && j.since > DB.since) DB.since = j.since;
    return m;
  }

  // ---------- GitHub ----------
  const b64e = s => btoa(unescape(encodeURIComponent(s)));
  const b64d = s => decodeURIComponent(escape(atob(s.replace(/\s/g, ''))));
  async function ghSync(force) {
    const c = DB.cfg; if (!c.ghToken || !c.ghRepo) return null;
    const base = `https://api.github.com/repos/${c.ghRepo}/contents/${c.ghPath || 'data/pizzeria.json'}`;
    const H = { Authorization: 'Bearer ' + c.ghToken, Accept: 'application/vnd.github+json' };
    const br = c.ghBranch || 'main';
    let sha = '', res = { changed: false, news: [] };
    const r = await fetch(base + '?ref=' + encodeURIComponent(br), { headers: H });
    if (r.status === 200) {
      const j = await r.json(); sha = j.sha;
      let txt = j.content ? b64d(j.content) : await (await fetch(base + '?ref=' + br, { headers: { ...H, Accept: 'application/vnd.github.raw+json' } })).text();
      try { res = mergeAll(JSON.parse(txt).d || {}, true); } catch (e) {}
    } else if (r.status !== 404) throw new Error('GitHub ' + r.status + (r.status === 401 ? ' (token inválido)' : r.status === 403 ? ' (sin permiso/límite)' : ''));
    if (DB.ghDirty || force) {
      const body = { message: 'Respaldo ' + new Date().toISOString(), content: b64e(JSON.stringify({ at: Date.now(), d: DB.d })), branch: br };
      if (sha) body.sha = sha;
      const w = await fetch(base, { method: 'PUT', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!w.ok) throw new Error('GitHub PUT ' + w.status);
      DB.ghDirty = false;
    }
    return res;
  }

  // ---------- ciclo de sincronización ----------
  DB.sync = async function (opts) {
    opts = opts || {};
    if (busy) return; busy = true; let changed = false, news = [];
    try {
      if (DB.cfg.sheetsUrl) {
        try { await pushSheets(); const m = await pullSheets(); changed = m.changed; news = m.news;
          // Primera conexión: si la hoja está vacía, sube automáticamente todo lo local (menú, usuarios, ajustes). Sin pasos manuales.
          if (m.vacia && !DB.list('users').length) { seed(); m.changed = changed = true; } // hoja vacía y dispositivo vacío: datos de fábrica
          if (m.vacia) { DB.markAllDirty(); await pushSheets(); }
          DB.fresh = false; DB.status.sheets = DB.pending() ? 'pend' : 'ok'; DB.status.err = ''; DB.fails = 0; DB.nextTry = 0; }
        catch (e) {
          const msg = e.message || String(e); DB.fails = (DB.fails || 0) + 1;
          // Servidor ocupado / sin respuesta: es pasajero, se reintenta solo con espera creciente.
          DB.status.sheets = 'err'; DB.status.err = /candado|lock|timed out|aborted|Failed to fetch|NetworkError/i.test(msg) ? 'El servidor está ocupado o sin conexión. Reintentando automáticamente…' : msg;
          DB.nextTry = Date.now() + Math.min(60000, 6000 * Math.pow(2, DB.fails - 1));
        }
      } else DB.status.sheets = 'off';
      if (DB.cfg.ghToken && DB.cfg.ghRepo && (opts.gh || opts.force || Date.now() - (DB.lastGh || 0) > 90000)) {
        try { const m = await ghSync(opts.force); DB.lastGh = Date.now(); DB.status.gh = 'ok'; DB.status.ghErr = ''; if (m && m.changed) { changed = true; news = news.concat(m.news); } }
        catch (e) { DB.status.gh = 'err'; DB.status.ghErr = e.message || String(e); }
      } else if (!(DB.cfg.ghToken && DB.cfg.ghRepo)) DB.status.gh = 'off';
      DB.status.last = Date.now(); save();
    } finally { busy = false; }
    emit({ type: 'sync', changed, news });
  };
  function schedulePush() { clearTimeout(pushT); pushT = setTimeout(() => DB.sync(), 700); }
  DB.start = () => {
    const due = () => Date.now() >= (DB.nextTry || 0);
    setInterval(() => { if (!document.hidden && due()) DB.sync(); }, 10000);
    addEventListener('online', () => { DB.nextTry = 0; DB.sync(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden && due()) DB.sync(); });
    DB.sync();
  };

  // ---------- respaldo manual ----------
  DB.exportJSON = () => JSON.stringify({ at: Date.now(), d: DB.d }, null, 1);
  DB.importJSON = txt => { const o = JSON.parse(txt); if (!o.d) throw new Error('Archivo no válido'); const m = mergeAll(o.d); DB.markAllDirty(); emit({ type: 'sync', changed: true, news: [] }); return m; };
  DB.resetLocal = () => { localStorage.removeItem(LS); seed(); save(); emit({ type: 'sync', changed: true, news: [] }); };
  DB.pullAll = async () => { DB.since = 0; await DB.sync({ force: false, gh: true }); };
  DB.testSheets = async () => call({ action: 'ping' });
})();
