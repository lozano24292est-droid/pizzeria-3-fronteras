/* ============ Pedidos: Mesera / Delivery / Mostrador + Cocina ============ */
const POS = { tipo: null, mesa: null, cliente: '', tel: '', dir: '', cart: [], cat: 'all', q: '', edit: null, nota: '' };
const ESTADOS = { nuevo: ['Nuevo', 'b-red'], preparando: ['Preparando', 'b-yellow'], listo: ['¡Listo!', 'b-green'], entregado: ['Entregado', 'b-gray'], cancelado: ['Cancelado', 'b-dark'] };
const TIPOS = { mesa: ['Mesa', 'utensils'], llevar: ['Para llevar', 'package'], delivery: ['Delivery', 'bike'] };
const orderTotal = o => o.items.reduce((a, i) => a + i.p * i.q, 0);
const openOrders = () => DB.list('orders').filter(o => o.pago !== 'pagado' && o.estado !== 'cancelado');
const orderLabel = o => o.tipo === 'mesa' ? 'Mesa ' + o.mesa : (o.cliente || TIPOS[o.tipo][0]);

function nextNum(tipo) {
  const px = { mesa: 'M', llevar: 'L', delivery: 'D' }[tipo], t0 = startOfDay(Date.now());
  const n = DB.all('orders').filter(o => o.num && o.num[0] === px && o.creadoEn >= t0).length + 1;
  return px + '-' + pad(n);
}
function posReset(keepCtx) {
  POS.cart = []; POS.nota = ''; POS.edit = null; POS.q = ''; POS.cat = 'all';
  if (!keepCtx) { POS.mesa = null; POS.cliente = ''; POS.tel = ''; POS.dir = ''; }
}
function posTipo() {
  if (App.user.rol === 'delivery') return 'delivery';
  return POS.tipo && POS.tipo !== 'delivery' ? POS.tipo : 'mesa';
}
const cartTotal = () => POS.cart.reduce((a, i) => a + i.p * i.q, 0);
const cartCount = () => POS.cart.reduce((a, i) => a + i.q, 0);

function productCards() {
  const q = POS.q.trim().toLowerCase();
  const ps = DB.list('products').filter(p => (POS.cat === 'all' || p.c === POS.cat) && (!q || p.n.toLowerCase().includes(q)));
  if (!ps.length) return '<p class="empty">Sin productos</p>';
  return ps.map(p => {
    const min = Math.min(...p.s.map(x => x.p)), multi = p.s.length > 1;
    return `<button class="pcard ${p.on ? '' : 'off'}" ${p.on ? '' : 'disabled'} data-act="padd" data-id="${p.id}">
      <span class="pe">${esc(p.e || '🍕')}</span><b>${esc(p.n)}</b>${p.desc ? `<small>${esc(p.desc)}</small>` : ''}
      <span class="pp">${p.on ? (multi ? 'desde ' : '') + fmt(min) : 'Agotado'}</span></button>`;
  }).join('');
}
function ctxHTML() {
  const t = posTipo();
  if (t === 'mesa') {
    const mesas = +DB.settings().mesas || 10, occ = {};
    openOrders().filter(o => o.tipo === 'mesa').forEach(o => occ[o.mesa] = o.id);
    return `<div class="mesas">${Array.from({ length: mesas }, (_, i) => String(i + 1)).map(m =>
      `<button class="mesa ${POS.mesa === m ? 'sel' : ''} ${occ[m] ? 'occ' : ''}" data-act="mesa" data-m="${m}" title="${occ[m] ? 'Ocupada' : 'Libre'}">${m}</button>`).join('')}</div>
      <small class="muted"><i class="sdot err"></i> rojo = mesa ocupada (se agrega al pedido abierto)</small>`;
  }
  return `<div class="two"><label class="fld">${t === 'delivery' ? 'Cliente' : 'Nombre'}<input id="pcli" value="${esc(POS.cliente)}" placeholder="Nombre del cliente"></label>
    ${t === 'delivery' ? `<label class="fld">Teléfono<input id="ptel" inputmode="tel" value="${esc(POS.tel)}" placeholder="7xxxxxxx"></label>` : '<span></span>'}</div>
    ${t === 'delivery' ? `<label class="fld">Dirección / referencia<input id="pdir" value="${esc(POS.dir)}"></label>` : ''}`;
}
function cartHTML() {
  const t = posTipo(), ed = POS.edit && DB.get('orders', POS.edit);
  const ctx = `<div class="ctxline">${t === 'mesa' ? (POS.mesa ? I('utensils') + ' <b>Mesa ' + esc(POS.mesa) + '</b>' : '<span class="neg">' + I('triangle-alert') + ' Elige una mesa arriba</span>') : I('user') + ' <b>' + esc(POS.cliente || 'Sin nombre') + '</b>' + (POS.tel ? ' · ' + I('phone') + ' ' + esc(POS.tel) : '')}</div>`;
  const lines = POS.cart.map((i, k) => `<div class="cl"><div class="cl-n"><b>${esc(i.n)}</b>${i.s ? ` <span class="tag">${esc(i.s)}</span>` : ''}
      ${i.nota ? `<div class="note">${I('notebook-pen')} ${esc(i.nota)}</div>` : ''}</div>
    <div class="qty"><button data-act="cq" data-k="${k}" data-d="-1">−</button><span>${i.q}</span><button data-act="cq" data-k="${k}" data-d="1">+</button></div>
    <div class="cl-p">${fmt(i.p * i.q)}</div><button class="ico" data-act="cnote" data-k="${k}" title="Nota" aria-label="Nota">${I('notebook-pen')}</button></div>`).join('');
  const prev = ed ? `<div class="edit-banner">${I('plus')} Agregando a pedido <b>${esc(ed.num)}</b> (${fmt(orderTotal(ed))} ya pedidos)
      <details><summary>Ver lo ya pedido</summary>${ed.items.map(i => `<div class="muted">${i.q}× ${esc(i.n)} ${esc(i.s || '')}</div>`).join('')}</details></div>` : '';
  return `<div class="cart-h"><h3>${I('receipt')} Pedido · ${I(TIPOS[t][1])} ${TIPOS[t][0]}</h3><button class="ico cart-close" data-act="cart-close" aria-label="Cerrar">${I('x')}</button></div>
    ${ctx}${prev}
    <div class="clines">${lines || '<p class="empty">Toca los productos para agregarlos</p>'}</div>
    <label class="fld">Nota general<input id="pnota" value="${esc(POS.nota)}" placeholder="Ej: sin cebolla, para ya…"></label>
    <div class="ctotal"><span>Total</span><b>${fmt(cartTotal() + (ed ? orderTotal(ed) : 0))}</b></div>
    <div class="row"><button class="btn ghost" data-act="cclear" ${POS.cart.length ? '' : 'disabled'}>Vaciar</button>
    <button class="btn primary grow" data-act="csend" ${POS.cart.length ? '' : 'disabled'}>${ed ? 'Agregar al pedido' : t === 'delivery' ? 'Generar pedido' : 'Enviar a cocina'}</button></div>`;
}
function posRefresh() {
  const c = $('#cart'); if (c) c.innerHTML = cartHTML();
  const x = $('#pctx'); if (x && posTipo() === 'mesa') x.innerHTML = ctxHTML();
  const g = $('#pgrid'); if (g && !g.dataset.keep) g.innerHTML = productCards();
  const f = $('#cfab'); if (f) { f.innerHTML = `${I('shopping-cart')} ${cartCount()} · <b>${fmt(cartTotal())}</b>`; f.classList.toggle('hide', !cartCount()); }
}

Views.pos = {
  title: 'Nuevo pedido',
  render() {
    const role = App.user.rol, t = posTipo();
    if (!POS.tipo) POS.tipo = t;
    const cats = DB.list('categories').sort((a, b) => a.o - b.o);
    const sw = role === 'delivery' ? '' : `<div class="seg"><button class="${t === 'mesa' ? 'on' : ''}" data-act="ptipo" data-t="mesa">${I('utensils')} Mesa</button>
      <button class="${t === 'llevar' ? 'on' : ''}" data-act="ptipo" data-t="llevar">${I('package')} Para llevar</button>
      ${role === 'caja' || role === 'admin' ? `<button class="${t === 'delivery' ? 'on' : ''}" data-act="ptipo" data-t="delivery">${I('bike')} Delivery</button>` : ''}</div>`;
    return `<div class="pos"><section class="pos-menu">${role === 'delivery' ? '<div class="hint">' + I('bike') + ' Registra el pedido y pasa por <b>caja</b> para pagar y recoger.</div>' : sw}
      <div id="pctx" class="pctx">${ctxHTML()}</div>
      <input class="search" id="pq" placeholder="Buscar producto…" value="${esc(POS.q)}">
      <div class="chips"><button class="chip ${POS.cat === 'all' ? 'on' : ''}" data-act="pcat" data-c="all">Todo</button>
      ${cats.map(c => `<button class="chip ${POS.cat === c.id ? 'on' : ''}" data-act="pcat" data-c="${c.id}">${esc(c.e)} ${esc(c.n)}</button>`).join('')}</div>
      <div class="pgrid" id="pgrid">${productCards()}</div></section>
      <aside class="pos-cart" id="cart">${cartHTML()}</aside></div>
      <button class="fab ${cartCount() ? '' : 'hide'}" id="cfab" data-act="cart-open">${I('shopping-cart')} ${cartCount()} · <b>${fmt(cartTotal())}</b></button>`;
  },
  after() {
    const q = $('#pq'); if (q) q.addEventListener('input', () => { POS.q = q.value; $('#pgrid').innerHTML = productCards(); });
    $('.pos').addEventListener('input', e => {
      const m = { pcli: 'cliente', ptel: 'tel', pdir: 'dir', pnota: 'nota' }[e.target.id]; if (m) { POS[m] = e.target.value; const cl = $('.ctxline'); if (cl && posTipo() !== 'mesa') cl.innerHTML = I('user') + ' <b>' + esc(POS.cliente || 'Sin nombre') + '</b>' + (POS.tel ? ' · ' + I('phone') + ' ' + esc(POS.tel) : ''); }
    });
  }
};
Actions.ptipo = d => { POS.tipo = d.t; POS.mesa = null; POS.edit = null; App.render(); };
Actions.pcat = d => { POS.cat = d.c; $$('.chips .chip').forEach(b => b.classList.toggle('on', b.dataset.c === d.c)); $('#pgrid').innerHTML = productCards(); };
Actions.mesa = d => {
  POS.mesa = d.m; const o = openOrders().find(x => x.tipo === 'mesa' && x.mesa === d.m); POS.edit = o ? o.id : null; posRefresh();
};
Actions['cart-open'] = () => $('#cart').classList.add('open');
Actions['cart-close'] = () => $('#cart').classList.remove('open');
Actions.padd = d => {
  const p = DB.get('products', d.id); if (!p) return;
  if (p.s.length > 1) {
    openModal(`<h3>${esc(p.e)} ${esc(p.n)}</h3><p class="muted">Elige el tamaño</p><div class="sizes">${p.s.map((s, i) =>
      `<button class="btn big" data-act="padd2" data-id="${p.id}" data-i="${i}"><span>${esc(s.n)}</span><b>${fmt(s.p)}</b></button>`).join('')}</div>
      <label class="fld">Nota (opcional)<input id="snota" placeholder="Ej: sin cebolla"></label>`, 'narrow');
  } else addLine(p, 0, '');
};
Actions.padd2 = d => { const n = ($('#snota') || {}).value || ''; closeModal(); addLine(DB.get('products', d.id), +d.i, n.trim()); };
function addLine(p, i, nota) {
  const s = p.s[i], ex = POS.cart.find(l => l.pid === p.id && l.s === s.n && (l.nota || '') === nota);
  if (ex) ex.q++; else POS.cart.push({ pid: p.id, n: p.n, s: s.n, p: s.p, q: 1, nota });
  posRefresh();
}
Actions.cq = d => { const l = POS.cart[+d.k]; l.q += +d.d; if (l.q <= 0) POS.cart.splice(+d.k, 1); posRefresh(); };
Actions.cnote = async d => { const l = POS.cart[+d.k]; const v = await ask('Nota para ' + l.n, { value: l.nota || '' }); if (v !== null) { l.nota = v.trim(); posRefresh(); } };
Actions.cclear = async () => { if (await confirmDlg('¿Vaciar el pedido actual?')) { POS.cart = []; posRefresh(); } };
Actions.csend = () => {
  const t = posTipo(), u = App.user;
  if (t === 'mesa' && !POS.mesa) return toast('Elige una mesa', 'err');
  if (t !== 'mesa' && !POS.cliente.trim()) return toast('Escribe el nombre del cliente', 'err');
  if (t === 'delivery' && !POS.tel.trim()) return toast('Escribe el teléfono del cliente', 'err');
  const items = POS.cart.map(i => ({ ...i }));
  let o = POS.edit && DB.get('orders', POS.edit);
  if (o) {
    items.forEach(n => { const e = o.items.find(x => x.pid === n.pid && x.s === n.s && (x.nota || '') === (n.nota || '')); if (e) e.q += n.q; else o.items.push(n); });
    o.total = orderTotal(o); if (POS.nota) o.nota = ((o.nota ? o.nota + ' | ' : '') + POS.nota); o.estado = 'nuevo'; o.extra = Date.now();
    DB.put('orders', o); toast('Agregado al pedido ' + o.num, 'ok'); posReset(); App.render(); return;
  }
  o = { id: DB.uid('o'), num: nextNum(t), tipo: t, mesa: t === 'mesa' ? POS.mesa : '', cliente: POS.cliente.trim(), tel: POS.tel.trim(), dir: POS.dir.trim(),
    items, total: cartTotal(), estado: 'nuevo', pago: 'pendiente', nota: POS.nota.trim(), creadoPor: u.n, creadoId: u.id, creadoEn: Date.now() };
  DB.put('orders', o); posReset();
  if (t === 'delivery') {
    openModal(`<div class="done"><div class="big-ok">${I('circle-check')}</div><h2>Pedido ${esc(o.num)}</h2><p class="bignum">${fmt(o.total)}</p>
      <p>Pasa por <b>caja</b> para <b>pagar y recoger</b>.</p><button class="btn primary" data-act="mclose">Entendido</button></div>`, 'narrow');
  } else toast('Pedido ' + o.num + ' enviado', 'ok');
  App.render();
};
Actions.mclose = () => closeModal();

// ---------- Mis pedidos (mesera / delivery / admin) ----------
function orderCard(o, extra) {
  const e = ESTADOS[o.estado] || ESTADOS.nuevo;
  return `<article class="ocard ${o.estado === 'listo' ? 'ready' : ''}"><header><b class="onum">${esc(o.num)}</b><span class="badge ${e[1]}">${e[0]}</span>
    <span class="badge ${o.pago === 'pagado' ? 'b-green' : 'b-gray'}">${o.pago === 'pagado' ? 'Pagado' : 'Por cobrar'}</span><span class="muted r">${hhmm(o.creadoEn)} · ${ago(o.creadoEn)}</span></header>
    <div class="who">${I(TIPOS[o.tipo][1])} <b>${esc(orderLabel(o))}</b> ${o.tel ? `· ${I('phone')} ${esc(o.tel)}` : ''} ${o.dir ? `· ${I('map-pin')} ${esc(o.dir)}` : ''} <span class="muted">· ${esc(o.creadoPor || '')}</span></div>
    <ul class="items">${o.items.map(i => `<li><b>${i.q}×</b> ${esc(i.n)} ${i.s ? `<span class="tag">${esc(i.s)}</span>` : ''} ${i.nota ? `<em>${I('notebook-pen')} ${esc(i.nota)}</em>` : ''}</li>`).join('')}</ul>
    ${o.nota ? `<div class="note">${I('notebook-pen')} ${esc(o.nota)}</div>` : ''}
    <footer><b class="tot">${fmt(o.total - (o.desc || 0))}</b><div class="acts">${extra || ''}</div></footer></article>`;
}
Views.mine = {
  title: 'Pedidos', live: true,
  render() {
    const u = App.user, all = u.rol === 'admin';
    const t0 = startOfDay(Date.now()) - 86400000;
    const list = DB.list('orders').filter(o => (all || o.creadoId === u.id) && o.estado !== 'cancelado' && (o.pago !== 'pagado' || o.creadoEn > t0)).sort((a, b) => b.creadoEn - a.creadoEn);
    const ready = list.filter(o => o.estado === 'listo' && o.pago !== 'pagado');
    return `<h2 class="pt">Mis pedidos</h2>${ready.length ? `<div class="alert ok">${I('bell')} ${ready.length} pedido(s) listo(s) para servir: ${ready.map(o => '<b>' + esc(o.num) + '</b>').join(', ')}</div>` : ''}
      <div class="ogrid">${list.map(o => orderCard(o, `
        ${o.pago !== 'pagado' && o.tipo === 'mesa' ? `<button class="btn sm" data-act="oadd" data-id="${o.id}">${I('plus')} Agregar</button>` : ''}
        ${o.estado === 'listo' || o.estado === 'preparando' ? `<button class="btn sm primary" data-act="oest" data-id="${o.id}" data-e="entregado">Entregado</button>` : ''}
        ${o.pago !== 'pagado' && o.estado === 'nuevo' ? `<button class="btn sm danger" data-act="ocancel" data-id="${o.id}">Cancelar</button>` : ''}`)).join('') || '<p class="empty">No tienes pedidos activos</p>'}</div>`;
  }
};
Actions.oadd = d => { const o = DB.get('orders', d.id); posReset(); POS.tipo = 'mesa'; POS.mesa = o.mesa; POS.edit = o.id; App.go('pos'); };
Actions.oest = d => { const o = DB.get('orders', d.id); o.estado = d.e; DB.put('orders', o); App.render(); };
Actions.ocancel = async d => {
  if (!await confirmDlg('¿Cancelar este pedido?', 'Sí, cancelar', true)) return;
  const o = DB.get('orders', d.id); o.estado = 'cancelado'; o.cancelPor = App.user.n; DB.put('orders', o); App.render();
};

// ---------- Cocina ----------
Views.cocina = {
  title: 'Cocina', live: true,
  render() {
    const os = DB.list('orders').filter(o => o.estado !== 'cancelado' && o.pago !== 'pagado' || (o.estado === 'listo' && o.pago === 'pagado' && Date.now() - o.creadoEn < 3600000));
    const col = (e, title, btn) => {
      const l = os.filter(o => o.estado === e).sort((a, b) => (a.extra || a.creadoEn) - (b.extra || b.creadoEn));
      return `<section class="kcol"><h3>${title} <span class="badge ${ESTADOS[e][1]}">${l.length}</span></h3>${l.map(o => orderCard(o, btn ? `<button class="btn primary" data-act="oest" data-id="${o.id}" data-e="${btn[0]}">${btn[1]}</button>` : '')).join('') || '<p class="empty">—</p>'}</section>`;
    };
    return `<h2 class="pt">Cocina</h2><div class="kitchen">${col('nuevo', I('sparkles') + ' Nuevos', ['preparando', 'Empezar'])}${col('preparando', I('flame') + ' Preparando', ['listo', 'Listo'])}${col('listo', I('circle-check') + ' Listos', null)}</div>`;
  }
};
