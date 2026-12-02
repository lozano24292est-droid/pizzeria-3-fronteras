/* ============ Administrador: resumen, menú, usuarios, ajustes/conexión ============ */
Views.resumen = {
  title: 'Resumen', live: true,
  render() {
    const R = periodRange('dia', Date.now()), S = stats(R.a, R.b), oo = openOrders();
    const warn = [];
    DB.list('users').filter(u => u.on !== false && u.pin === DB.hash({ admin: '1234', mesera: '1111', caja: '2222', delivery: '3333', cocina: '4444' }[u.rol])).forEach(u => warn.push(`El usuario <b>${esc(u.n)}</b> sigue con el PIN de fábrica.`));
    if (!DB.cfg.sheetsUrl) warn.push('Google Sheets no está conectado: los datos solo viven en este dispositivo. <a href="#" data-act="go" data-v="ajustes">Conectar</a>');
    const cnt = e => oo.filter(o => o.estado === e).length;
    return `<h2 class="pt">Resumen de hoy</h2>${warn.map(w => `<div class="alert warn">${I('triangle-alert')} ${w}</div>`).join('')}
      <div class="kpis"><div class="kpi green"><small>Ventas hoy</small><b>${fmt(S.ventas)}</b></div><div class="kpi red"><small>Gastos hoy</small><b>${fmt(S.egresos)}</b></div>
      <div class="kpi yellow"><small>Neto hoy</small><b>${fmt(S.neto)}</b></div><div class="kpi"><small>Pedidos cobrados</small><b>${S.os.length}</b></div></div>
      <div class="cards2"><section class="card"><h4>Pedidos en curso (${oo.length})</h4>${bars({ 'Nuevos': cnt('nuevo'), 'Preparando': cnt('preparando'), 'Listos': cnt('listo'), 'Entregados sin cobrar': cnt('entregado') }, v => v, Math.max(1, oo.length))}</section>
      <section class="card"><h4>Por método (hoy)</h4>${bars({ 'banknote|Efectivo': S.met.efectivo, 'smartphone|QR': S.met.qr, 'landmark|Transferencia': S.met.transferencia }, fmt)}</section></div>
      <div class="chips">${['balance', 'cobrar', 'menu', 'users', 'ajustes'].map(v => `<button class="chip" data-act="go" data-v="${v}">${I((TABS.find(t => t.id === v) || {}).i)} ${(TABS.find(t => t.id === v) || {}).t}</button>`).join('')}</div>`;
  }
};

// ---------- Menú ----------
Views.menu = {
  title: 'Menú',
  render() {
    const cats = DB.list('categories').sort((a, b) => a.o - b.o);
    return `<h2 class="pt">Menú</h2><div class="row"><button class="btn primary" data-act="pedit" data-id="">${I('plus')} Producto</button><button class="btn" data-act="cedit" data-id="">${I('plus')} Categoría</button></div>
      ${cats.map(c => `<section class="card"><h4>${esc(c.e)} ${esc(c.n)} <button class="ico" data-act="cedit" data-id="${c.id}" aria-label="Editar">${I('pencil')}</button><button class="ico" data-act="cdel" data-id="${c.id}" aria-label="Eliminar">${I('trash-2')}</button></h4>
      <div class="tablewrap"><table class="tbl mt"><tbody>${DB.list('products').filter(p => p.c === c.id).map(p => `<tr class="${p.on ? '' : 'dead'}"><td>${esc(p.e)}</td><td><b>${esc(p.n)}</b>${p.on ? '' : ' <span class="badge b-gray">Oculto</span>'}<div class="muted">${esc(p.desc || '')}</div></td>
        <td>${p.s.map(s => `<span class="pr">${s.n ? `<small>${esc(s.n)}</small>` : ''}${fmt(s.p)}</span>`).join('')}</td><td class="nw"><label class="sw"><input type="checkbox" data-act="ptog" data-id="${p.id}" ${p.on ? 'checked' : ''} aria-label="Mostrar ${esc(p.n)} en el menú"><i></i></label>
        <button class="ico" data-act="pedit" data-id="${p.id}" aria-label="Editar">${I('pencil')}</button><button class="ico" data-act="pdel" data-id="${p.id}" aria-label="Eliminar">${I('trash-2')}</button></td></tr>`).join('') || '<tr><td class="empty">Sin productos</td></tr>'}</tbody></table></div></section>`).join('')}`;
  }
};
document.addEventListener('change', e => { const a = e.target.closest('[data-act="ptog"]'); if (a) { const p = DB.get('products', a.dataset.id); p.on = a.checked; DB.put('products', p); App.render(); } });
Actions.pedit = d => {
  const p = d.id ? DB.get('products', d.id) : { c: (DB.list('categories')[0] || {}).id, n: '', e: '🍕', s: [{ n: '', p: 0 }], desc: '', on: true };
  const sz = p.s.map(s => (s.n ? s.n + ':' : '') + s.p).join(', ');
  openModal(`<h3>${d.id ? 'Editar' : 'Nuevo'} producto</h3><form id="pf" class="form"><div class="two"><label class="fld">Nombre<input name="n" value="${esc(p.n)}" required autofocus></label><label class="fld">Emoji<input name="e" value="${esc(p.e)}" maxlength="4"></label></div>
    <label class="fld">Categoría<select name="c">${DB.list('categories').map(c => `<option value="${c.id}" ${c.id === p.c ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select></label>
    <label class="fld">Precios <small>(un precio: <code>25</code> · varios tamaños: <code>Personal:30, Mediana:55, Familiar:80</code>)</small><input name="s" value="${esc(sz)}" required></label>
    <label class="fld">Descripción<input name="desc" value="${esc(p.desc || '')}"></label>
    <div class="row end"><button type="button" class="btn ghost" data-act="mclose">Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
  $('#pf').addEventListener('submit', e => { e.preventDefault(); const f = e.target;
    const s = f.s.value.split(',').map(x => x.trim()).filter(Boolean).map(x => { const i = x.lastIndexOf(':'); return i < 0 ? { n: '', p: +x } : { n: x.slice(0, i).trim(), p: +x.slice(i + 1) }; });
    if (!s.length || s.some(x => !(x.p >= 0))) return toast('Revisa los precios', 'err');
    DB.put('products', Object.assign(p, { n: f.n.value.trim(), e: f.e.value.trim() || '🍕', c: f.c.value, s, desc: f.desc.value.trim() })); closeModal(); toast('Producto guardado', 'ok'); App.render(); });
};
Actions.pdel = async d => { if (await confirmDlg('¿Eliminar este producto?', 'Eliminar', true)) { DB.del('products', d.id); App.render(); } };
Actions.cedit = async d => {
  const c = d.id ? DB.get('categories', d.id) : { n: '', e: '🍽️', o: DB.list('categories').length + 1 };
  const n = await ask('Nombre de la categoría', { value: c.n }); if (!n) return;
  const e = await ask('Emoji', { value: c.e }); DB.put('categories', Object.assign(c, { n: n.trim(), e: (e || c.e).trim() })); App.render();
};
Actions.cdel = async d => {
  if (DB.list('products').some(p => p.c === d.id)) return toast('Primero mueve o elimina sus productos', 'err');
  if (await confirmDlg('¿Eliminar categoría?', 'Eliminar', true)) { DB.del('categories', d.id); App.render(); }
};

// ---------- Usuarios ----------
Views.users = {
  title: 'Usuarios',
  render() {
    return `<h2 class="pt">Usuarios</h2><button class="btn primary" data-act="uedit" data-id="">${I('plus')} Nuevo usuario</button>
      <div class="ugrid">${DB.list('users').map(u => `<article class="card ucard ${u.on === false ? 'dead' : ''}"><div class="av">${I(ROLE_ICON[u.rol])}</div><div><b>${esc(u.n)}</b><div class="muted">${ROLES[u.rol]}${u.on === false ? ' · inactivo' : ''}</div></div>
      <div><button class="ico" data-act="uedit" data-id="${u.id}" aria-label="Editar">${I('pencil')}</button><button class="ico" data-act="udel" data-id="${u.id}" aria-label="Eliminar">${I('trash-2')}</button></div></article>`).join('')}</div>`;
  }
};
Actions.uedit = d => {
  const u = d.id ? DB.get('users', d.id) : { n: '', rol: 'mesera', on: true };
  openModal(`<h3>${d.id ? 'Editar' : 'Nuevo'} usuario</h3><form id="uf" class="form"><label class="fld">Nombre<input name="n" value="${esc(u.n)}" required autofocus></label>
    <label class="fld">Rol<select name="rol">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === u.rol ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="fld">PIN (4 a 6 dígitos) ${d.id ? '<small>— déjalo vacío para no cambiarlo</small>' : ''}<input name="pin" inputmode="numeric" pattern="[0-9]{4,6}" ${d.id ? '' : 'required'} maxlength="6"></label>
    <label class="chk"><input type="checkbox" name="on" ${u.on !== false ? 'checked' : ''}> Activo</label>
    <div class="row end"><button type="button" class="btn ghost" data-act="mclose">Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
  $('#uf').addEventListener('submit', e => { e.preventDefault(); const f = e.target;
    if (u.rol === 'admin' && (f.rol.value !== 'admin' || !f.on.checked) && DB.list('users').filter(x => x.rol === 'admin' && x.on !== false).length < 2) return toast('Debe quedar al menos un administrador activo', 'err');
    Object.assign(u, { n: f.n.value.trim(), rol: f.rol.value, on: f.on.checked }); if (f.pin.value) u.pin = DB.hash(f.pin.value);
    DB.put('users', u); closeModal(); toast('Usuario guardado', 'ok'); App.render(); });
};
Actions.udel = async d => {
  const u = DB.get('users', d.id);
  if (u.id === App.user.id) return toast('No puedes eliminarte a ti mismo', 'err');
  if (u.rol === 'admin' && DB.list('users').filter(x => x.rol === 'admin' && x.on !== false).length < 2) return toast('Debe quedar un administrador', 'err');
  if (await confirmDlg('¿Eliminar a ' + u.n + '?', 'Eliminar', true)) { DB.del('users', d.id); App.render(); }
};

// ---------- Ajustes y conexión ----------
Views.ajustes = {
  title: 'Ajustes',
  render() {
    const s = DB.settings(), c = DB.cfg, st = DB.status;
    const dot = { ok: '<i class="sdot ok"></i> Conectado', pend: '<i class="sdot pend"></i> Pendiente de subir', err: '<i class="sdot err"></i> Error', off: '<i class="sdot off"></i> No configurado' };
    return `<h2 class="pt">Ajustes</h2><div class="cards2">
      <section class="card"><h4>${I('store')} Negocio</h4><form id="sform" class="form"><label class="fld">Nombre<input name="nombre" value="${esc(s.nombre || '')}"></label>
      <div class="two"><label class="fld">Moneda<input name="moneda" value="${esc(s.moneda || 'Bs')}" maxlength="5"></label><label class="fld">N.º de mesas<input name="mesas" type="number" min="1" max="99" value="${s.mesas || 10}"></label></div>
      <div class="two"><label class="fld">Teléfono<input name="tel" value="${esc(s.tel || '')}"></label><label class="fld">Dirección<input name="direccion" value="${esc(s.direccion || '')}"></label></div>
      <label class="fld">Mensaje del ticket<input name="pie" value="${esc(s.pie || '')}"></label><button class="btn primary">Guardar</button></form></section>
      <section class="card"><h4>${I('file-spreadsheet')} Google Sheets <span class="badge">${dot[st.sheets]}</span></h4><form id="cform2" class="form">
      <label class="fld">URL de la Web App (Apps Script)<input name="sheetsUrl" value="${esc(c.sheetsUrl || '')}" placeholder="https://script.google.com/macros/s/…/exec"></label>
      <label class="fld">Clave secreta<input name="sheetsKey" type="password" value="${esc(c.sheetsKey || '')}" autocomplete="off"></label>
      ${st.err ? `<div class="alert warn">${esc(st.err)}</div>` : ''}
      <div class="row wrap"><button class="btn primary">Guardar y probar</button><button type="button" class="btn" data-act="showscript">Ver código del script</button></div></form></section>
      <section class="card"><h4>${I('git-branch')} GitHub (respaldo / base de datos) <span class="badge">${dot[st.gh]}</span></h4><form id="gform2" class="form">
      <div class="two"><label class="fld">Repositorio (usuario/repo)<input name="ghRepo" value="${esc(c.ghRepo || '')}" placeholder="miusuario/pizzeria-datos"></label><label class="fld">Rama<input name="ghBranch" value="${esc(c.ghBranch || 'main')}"></label></div>
      <label class="fld">Archivo<input name="ghPath" value="${esc(c.ghPath || 'data/pizzeria.json')}"></label>
      <label class="fld">Token (fine-grained, Contents: read & write, solo ese repo)<input name="ghToken" type="password" value="${esc(c.ghToken || '')}" autocomplete="off"></label>
      ${st.ghErr ? `<div class="alert warn">${esc(st.ghErr)}</div>` : ''}<button class="btn primary">Guardar y respaldar</button></form></section>
      <section class="card"><h4>${I('refresh-cw')} Datos y dispositivos</h4><div class="stack">
      <button class="btn" data-act="syncnow">Sincronizar ahora ${DB.pending() ? `(${DB.pending()} pendientes)` : ''}</button>
      <button class="btn" data-act="pushall">Subir todo a Sheets/GitHub</button><button class="btn" data-act="pullall">Descargar todo de Sheets/GitHub</button>
      <button class="btn" data-act="devlink">${I('link')} Copiar enlace para conectar otro dispositivo</button>
      <button class="btn" data-act="export">${I('download')} Exportar respaldo (.json)</button>
      <label class="btn" for="impf">${I('upload')} Importar respaldo</label><input id="impf" type="file" accept=".json" hidden>
      <button class="btn danger" data-act="reset">Borrar datos de este dispositivo</button></div>
      <p class="muted">Última sincronización: ${st.last ? new Date(st.last).toLocaleTimeString('es-BO') : '—'}</p></section></div>`;
  },
  after() {
    $('#sform').addEventListener('submit', e => { e.preventDefault(); const f = e.target;
      DB.put('settings', Object.assign(DB.settings(), { nombre: f.nombre.value.trim(), moneda: f.moneda.value.trim() || 'Bs', mesas: +f.mesas.value || 10, tel: f.tel.value.trim(), direccion: f.direccion.value.trim(), pie: f.pie.value.trim() })); toast('Guardado', 'ok'); App.render(); });
    $('#cform2').addEventListener('submit', async e => { e.preventDefault(); const f = e.target;
      DB.saveCfg({ sheetsUrl: f.sheetsUrl.value.trim(), sheetsKey: f.sheetsKey.value.trim() });
      if (!DB.cfg.sheetsUrl) { toast('Desconectado de Sheets'); return App.render(); }
      try { await DB.testSheets(); toast('Conexión correcta', 'ok'); DB.since = 0; DB.sync(); } catch (x) { toast(x.message, 'err'); } setTimeout(() => App.render(), 600); });
    $('#gform2').addEventListener('submit', async e => { e.preventDefault(); const f = e.target;
      DB.saveCfg({ ghRepo: f.ghRepo.value.trim(), ghBranch: f.ghBranch.value.trim() || 'main', ghPath: f.ghPath.value.trim() || 'data/pizzeria.json', ghToken: f.ghToken.value.trim() });
      await DB.sync({ gh: true, force: true }); toast(DB.status.gh === 'ok' ? 'GitHub conectado' : 'Error: ' + DB.status.ghErr, DB.status.gh === 'ok' ? 'ok' : 'err'); App.render(); });
    $('#impf').addEventListener('change', async e => { try { DB.importJSON(await e.target.files[0].text()); toast('Respaldo importado', 'ok'); App.render(); } catch (x) { toast(x.message, 'err'); } });
  }
};
Actions.go = d => App.go(d.v);
Actions.syncnow = async () => { toast('Sincronizando…'); await DB.sync({ gh: true }); toast(DB.status.sheets === 'err' || DB.status.gh === 'err' ? 'Hubo errores, revisa Ajustes' : 'Sincronizado', DB.status.sheets === 'err' ? 'err' : 'ok'); App.render(); };
Actions.pushall = async () => { if (!await confirmDlg('Se enviarán todos los datos de este dispositivo. ¿Continuar?')) return; DB.markAllDirty(); await DB.sync({ gh: true, force: true }); toast('Listo', 'ok'); App.render(); };
Actions.pullall = async () => { await DB.pullAll(); toast('Datos descargados', 'ok'); App.render(); };
Actions.export = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([DB.exportJSON()], { type: 'application/json' })); a.download = 'pizzeria-respaldo-' + dkey(Date.now()) + '.json'; a.click(); };
Actions.reset = async () => { if (await confirmDlg('Se borrarán los datos locales (lo no sincronizado se pierde). ¿Seguro?', 'Borrar', true)) { DB.resetLocal(); toast('Datos locales restablecidos'); App.logout(); } };
Actions.devlink = () => { const c = DB.cfg, o = { sheetsUrl: c.sheetsUrl, sheetsKey: c.sheetsKey }; copyTxt(location.href.split('#')[0] + '#cfg=' + btoa(JSON.stringify(o))); };
Actions.showscript = async () => {
  let code = 'No se pudo cargar backend/Code.gs'; try { code = await (await fetch('backend/Code.gs')).text(); } catch (e) {}
  openModal(`<h3>Código para Google Apps Script</h3><ol class="steps"><li>Crea una hoja de Google Sheets nueva → <b>Extensiones → Apps Script</b>.</li><li>Pega este código (reemplaza todo) y cambia la <b>CLAVE</b>.</li>
    <li><b>Implementar → Nueva implementación → Aplicación web</b>: ejecutar como <i>Yo</i>, acceso <i>Cualquier persona</i>. Autoriza los permisos.</li><li>Copia la URL (/exec) y la clave en Ajustes.</li></ol>
    <textarea id="scode" readonly rows="10">${esc(code)}</textarea><div class="row end"><button class="btn" data-act="copycode">Copiar código</button><button class="btn primary" data-act="mclose">Cerrar</button></div>`, 'wide');
};
Actions.copycode = () => copyTxt($('#scode').value);
