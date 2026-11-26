/* ============ Caja: cobros, historial, balances, gastos/cierre, QR/cuenta ============ */
const METODOS = { efectivo: ['Efectivo', 'banknote'], qr: ['QR', 'smartphone'], transferencia: ['Transferencia', 'landmark'] };
const CAJA = { filtro: 'todos', q: '', per: 'dia', ref: Date.now(), histDay: dkey(Date.now()), pay: null };

// ---------- Por cobrar ----------
Views.cobrar = {
  title: 'Cobrar', live: true,
  render() {
    const q = CAJA.q.trim().toLowerCase();
    const l = openOrders().filter(o => (CAJA.filtro === 'todos' || o.tipo === CAJA.filtro) &&
      (!q || (o.num + ' ' + orderLabel(o) + ' ' + (o.tel || '')).toLowerCase().includes(q))).sort((a, b) => a.creadoEn - b.creadoEn);
    const sum = openOrders().reduce((a, o) => a + o.total, 0);
    const f = (k, t) => `<button class="chip ${CAJA.filtro === k ? 'on' : ''}" data-act="cfil" data-k="${k}">${t}</button>`;
    return `<h2 class="pt">Por cobrar <span class="badge b-red">${openOrders().length}</span><small class="muted"> · ${fmt(sum)} pendientes</small></h2>
      <input class="search" id="cq" placeholder="Buscar por número, mesa, cliente o teléfono" value="${esc(CAJA.q)}">
      <div class="chips">${f('todos', 'Todos')}${f('mesa', I('utensils') + ' Mesas')}${f('llevar', I('package') + ' Llevar')}${f('delivery', I('bike') + ' Delivery')}</div>
      <div class="ogrid">${l.map(o => orderCard(o, `<button class="btn sm danger" data-act="xcancel" data-id="${o.id}">Anular</button>
        <button class="btn primary" data-act="pay" data-id="${o.id}">${I('hand-coins')} Cobrar</button>`)).join('') || '<p class="empty">' + I('party-popper') + ' No hay pedidos por cobrar</p>'}</div>`;
  },
  after() { const q = $('#cq'); if (q) q.addEventListener('input', () => { CAJA.q = q.value; const p = q.selectionStart; App.render(); const n = $('#cq'); n.focus(); n.setSelectionRange(p, p); }); }
};
Actions.cfil = d => { CAJA.filtro = d.k; App.render(); };
Actions.xcancel = async d => {
  const r = await ask('Motivo de la anulación', { placeholder: 'Ej: cliente se fue', ok: 'Anular pedido' }); if (r === null) return;
  const o = DB.get('orders', d.id); o.estado = 'cancelado'; o.cancelPor = App.user.n; o.cancelMotivo = r; DB.put('orders', o); App.render();
};

// ---------- Modal de cobro ----------
Actions.pay = d => {
  const o = DB.get('orders', d.id); CAJA.pay = { id: o.id, metodo: 'efectivo', recibido: '', desc: 0, img: '' }; payModal();
};
function payTotal() { const o = DB.get('orders', CAJA.pay.id); return Math.max(0, o.total - (+CAJA.pay.desc || 0)); }
function payModal() {
  const o = DB.get('orders', CAJA.pay.id), p = CAJA.pay, s = DB.settings(), tot = payTotal();
  const m = openModal(`<h3>Cobrar ${esc(o.num)} · ${esc(orderLabel(o))}</h3>
    <ul class="items compact">${o.items.map(i => `<li><b>${i.q}×</b> ${esc(i.n)} ${esc(i.s || '')} <span class="r">${fmt(i.p * i.q)}</span></li>`).join('')}</ul>
    <div class="two"><label class="fld">Descuento (${esc(cur())})<input id="pdesc" type="number" min="0" step="0.5" value="${p.desc || ''}" inputmode="decimal"></label>
    <div class="ctotal"><span>A cobrar</span><b id="ptot">${fmt(tot)}</b></div></div>
    <div class="seg full">${Object.entries(METODOS).map(([k, v]) => `<button class="${p.metodo === k ? 'on' : ''}" data-act="pmet" data-k="${k}">${I(v[1])} ${v[0]}</button>`).join('')}</div>
    <div id="pbody">${payBody()}</div>
    <div class="row end"><button class="btn ghost" data-act="mclose">Cancelar</button><button class="btn primary" id="pconf" data-act="pconf">${I('check')} Confirmar cobro</button></div>`, 'wide');
  $('#pdesc', m).addEventListener('input', e => { p.desc = +e.target.value || 0; $('#ptot').textContent = fmt(payTotal()); calcCambio(); });
  bindPay();
}
function payBody() {
  const p = CAJA.pay, s = DB.settings(), tot = payTotal();
  if (p.metodo === 'efectivo') return `<label class="fld">Monto recibido<input id="prec" type="number" inputmode="decimal" step="0.5" value="${p.recibido}" placeholder="0.00" autofocus></label>
    <div class="chips">${[tot, 10, 20, 50, 100, 200].filter((v, i, a) => v > 0 && a.indexOf(v) === i).map(v => `<button class="chip" data-act="prapido" data-v="${v}">${v === tot ? 'Exacto' : v}</button>`).join('')}</div>
    <div class="ctotal cambio"><span>Cambio</span><b id="pcamb">${fmt(Math.max(0, (+p.recibido || 0) - tot))}</b></div>`;
  const acc = s.cuenta ? `<div class="acct"><div><small>${esc(s.banco || 'Banco')} ${esc(s.tipoCuenta || '')}</small><b>${esc(s.cuenta)}</b><small>${esc(s.titular || '')}</small></div>
      <button class="btn sm" data-act="copyacc">Copiar</button></div>` : '<p class="muted">Configura la cuenta en “QR / Cuenta”.</p>';
  return `<div class="payinfo">${s.qr ? `<img class="qrimg" src="${esc(s.qr)}" alt="QR de pago">` : '<div class="qrimg ph">Sin QR<br><small>Súbelo en “QR / Cuenta”</small></div>'}${acc}</div>
    <div class="uploader"><label class="btn" for="pfile">${I('camera')} ${p.img ? 'Cambiar comprobante' : 'Subir / tomar foto del comprobante'}</label>
    <input id="pfile" type="file" accept="image/*" capture="environment" hidden>${p.img ? `<img class="proof" src="${esc(p.img)}" alt="Comprobante">` : `<small class="muted">${s.exigirComp !== false ? 'Obligatorio' : 'Opcional'}</small>`}</div>`;
}
function calcCambio() { const c = $('#pcamb'), r = $('#prec'); if (c && r) c.textContent = fmt(Math.max(0, (+r.value || 0) - payTotal())); }
function bindPay() {
  const r = $('#prec'); if (r) r.addEventListener('input', () => { CAJA.pay.recibido = r.value; calcCambio(); });
  const f = $('#pfile'); if (f) f.addEventListener('change', async () => {
    if (!f.files[0]) return; const b = $('#pconf'); b.disabled = true; b.textContent = 'Subiendo foto…';
    try { CAJA.pay.img = await storeImage(f.files[0], 'comp_' + CAJA.pay.id + '_' + Date.now()); $('#pbody').innerHTML = payBody(); bindPay(); }
    catch (e) { toast(e.message, 'err'); } b.disabled = false; b.innerHTML = I('check') + ' Confirmar cobro';
  });
}
Actions.pmet = d => { CAJA.pay.metodo = d.k; $$('.seg.full button').forEach(b => b.classList.toggle('on', b.dataset.k === d.k)); $('#pbody').innerHTML = payBody(); bindPay(); };
Actions.prapido = d => { CAJA.pay.recibido = d.v; $('#prec').value = d.v; calcCambio(); };
Actions.copyacc = () => copyTxt(DB.settings().cuenta || '');
Actions.pconf = () => {
  const p = CAJA.pay, o = DB.get('orders', p.id), tot = payTotal(), s = DB.settings();
  if (p.metodo === 'efectivo' && (+p.recibido || 0) < tot) return toast('El monto recibido es menor al total', 'err');
  if (p.metodo !== 'efectivo' && s.exigirComp !== false && !p.img) return toast('Sube el comprobante de pago', 'err');
  Object.assign(o, { pago: 'pagado', metodo: p.metodo, desc: +p.desc || 0, cobrado: tot, recibido: p.metodo === 'efectivo' ? +p.recibido : tot,
    cambio: p.metodo === 'efectivo' ? +p.recibido - tot : 0, comprobante: p.img || '', pagadoEn: Date.now(), pagadoPor: App.user.n });
  DB.put('orders', o);
  openModal(`<div class="done"><div class="big-ok">${I('circle-check')}</div><h2>Cobrado ${fmt(tot)}</h2>${o.cambio > 0 ? `<p class="bignum">Cambio: ${fmt(o.cambio)}</p>` : ''}
    <div class="row center"><button class="btn" data-act="reprint" data-id="${o.id}">${I('printer')} Ticket</button><button class="btn primary" data-act="mclose">Listo</button></div></div>`, 'narrow');
  App.render();
};
Actions.reprint = d => printTicket(DB.get('orders', d.id));

// ---------- Historial ----------
Views.hist = {
  title: 'Historial',
  render() {
    const a = new Date(CAJA.histDay + 'T00:00:00').getTime(), b = a + 86400000;
    const l = DB.list('orders').filter(o => (o.pagadoEn >= a && o.pagadoEn < b) || (o.estado === 'cancelado' && o.creadoEn >= a && o.creadoEn < b)).sort((x, y) => (y.pagadoEn || y.creadoEn) - (x.pagadoEn || x.creadoEn));
    return `<h2 class="pt">Historial</h2><div class="row"><input type="date" id="hd" value="${CAJA.histDay}"><span class="muted">${l.length} movimientos</span></div>
      <div class="tablewrap"><table class="tbl"><thead><tr><th>#</th><th>Hora</th><th>Detalle</th><th>Método</th><th class="r">Total</th><th></th></tr></thead><tbody>
      ${l.map(o => `<tr class="${o.estado === 'cancelado' ? 'dead' : ''}"><td><b>${esc(o.num)}</b></td><td>${hhmm(o.pagadoEn || o.creadoEn)}</td>
        <td>${I(TIPOS[o.tipo][1])} ${esc(orderLabel(o))}<div class="muted">${o.items.map(i => i.q + '× ' + esc(i.n)).join(', ')}</div></td>
        <td>${o.estado === 'cancelado' ? 'Anulado' : (METODOS[o.metodo] ? I(METODOS[o.metodo][1]) + ' ' : '') + (METODOS[o.metodo] || ['-'])[0]}</td>
        <td class="r">${fmt(o.cobrado != null ? o.cobrado : o.total)}</td>
        <td class="nw">${o.comprobante ? `<button class="ico" data-act="proof" data-id="${o.id}" title="Comprobante" aria-label="Comprobante">${I('receipt')}</button>` : ''}<button class="ico" data-act="reprint" data-id="${o.id}" title="Ticket" aria-label="Ticket">${I('printer')}</button>
        ${App.user.rol === 'admin' ? `<button class="ico" data-act="odel" data-id="${o.id}" title="Eliminar" aria-label="Eliminar">${I('trash-2')}</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Sin movimientos</td></tr>'}</tbody></table></div>`;
  },
  after() { $('#hd').addEventListener('change', e => { CAJA.histDay = e.target.value || dkey(Date.now()); App.render(); }); }
};
Actions.proof = d => { const o = DB.get('orders', d.id); openModal(`<h3>Comprobante ${esc(o.num)}</h3><img class="proof big" src="${esc(o.comprobante)}" alt=""><div class="row end"><a class="btn" target="_blank" rel="noopener" href="${esc(o.comprobante)}">Abrir</a><button class="btn primary" data-act="mclose">Cerrar</button></div>`, 'wide'); };
Actions.odel = async d => { if (await confirmDlg('¿Eliminar este pedido definitivamente? Afecta los balances.', 'Eliminar', true)) { DB.del('orders', d.id); App.render(); } };

// ---------- Balances ----------
function periodRange(kind, ref) {
  const d = new Date(ref); d.setHours(0, 0, 0, 0); const y = d.getFullYear(), m = d.getMonth(); let a, b, label;
  if (kind === 'dia') { a = d; b = new Date(y, m, d.getDate() + 1); label = d.toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  if (kind === 'semana') { const o = (d.getDay() + 6) % 7; a = new Date(y, m, d.getDate() - o); b = new Date(y, m, d.getDate() - o + 7); label = 'Semana ' + dlong(a) + ' – ' + dlong(b - 1); }
  if (kind === 'quincena') { const f = d.getDate() <= 15; a = new Date(y, m, f ? 1 : 16); b = f ? new Date(y, m, 16) : new Date(y, m + 1, 1); label = (f ? '1ª' : '2ª') + ' quincena · ' + a.toLocaleDateString('es-BO', { month: 'long', year: 'numeric' }); }
  if (kind === 'mes') { a = new Date(y, m, 1); b = new Date(y, m + 1, 1); label = a.toLocaleDateString('es-BO', { month: 'long', year: 'numeric' }); }
  return { a: +a, b: +b, label };
}
function periodShift(kind, ref, dir) {
  const d = new Date(ref); d.setHours(12, 0, 0, 0); const y = d.getFullYear(), m = d.getMonth(), dd = d.getDate();
  if (kind === 'dia') return +new Date(y, m, dd + dir, 12); if (kind === 'semana') return +new Date(y, m, dd + 7 * dir, 12);
  if (kind === 'mes') return +new Date(y, m + dir, 1, 12);
  const f = dd <= 15; return dir > 0 ? (f ? +new Date(y, m, 16, 12) : +new Date(y, m + 1, 1, 12)) : (f ? +new Date(y, m - 1, 16, 12) : +new Date(y, m, 1, 12));
}
function stats(a, b) {
  const os = DB.list('orders').filter(o => o.pago === 'pagado' && o.estado !== 'cancelado' && o.pagadoEn >= a && o.pagadoEn < b);
  const ex = DB.list('expenses').filter(e => e.ts >= a && e.ts < b);
  const S = { os, ex, ventas: 0, egresos: 0, met: { efectivo: 0, qr: 0, transferencia: 0 }, tipo: { mesa: 0, llevar: 0, delivery: 0 }, dias: {}, prod: {}, emp: {}, desc: 0 };
  os.forEach(o => { const v = o.cobrado != null ? o.cobrado : o.total; S.ventas += v; S.met[o.metodo] = (S.met[o.metodo] || 0) + v; S.tipo[o.tipo] += v; S.desc += o.desc || 0;
    const k = dkey(o.pagadoEn); S.dias[k] = (S.dias[k] || 0) + v; S.emp[o.creadoPor || '-'] = (S.emp[o.creadoPor || '-'] || 0) + v;
    o.items.forEach(i => { const n = i.n + (i.s ? ' ' + i.s : ''); S.prod[n] = (S.prod[n] || 0) + i.q; }); });
  ex.forEach(e => S.egresos += +e.monto || 0);
  S.neto = S.ventas - S.egresos; S.ticket = os.length ? S.ventas / os.length : 0; return S;
}
const bars = (obj, fmtV, max) => {
  const e = Object.entries(obj).filter(x => x[1] > 0), m = max || Math.max(1, ...e.map(x => x[1]));
  return e.length ? e.map(([k, v]) => `<div class="bar"><span class="bl">${k.includes('|') ? I(k.split('|')[0]) + ' ' + esc(k.split('|')[1]) : esc(k)}</span><div class="bt"><i style="width:${Math.max(3, v / m * 100)}%"></i></div><span class="bv">${fmtV(v)}</span></div>`).join('') : '<p class="empty">Sin datos</p>';
};
Views.balance = {
  title: 'Balances',
  render() {
    const R = periodRange(CAJA.per, CAJA.ref), S = stats(R.a, R.b);
    const tabs = [['dia', 'Diario'], ['semana', 'Semanal'], ['quincena', 'Quincenal'], ['mes', 'Mensual']];
    const dias = {}; const days = Math.round((R.b - R.a) / 86400000);
    if (days > 1) for (let i = 0; i < days; i++) { const t = new Date(R.a); t.setDate(t.getDate() + i); dias[dkey(t)] = S.dias[dkey(t)] || 0; }
    const top = Object.entries(S.prod).sort((a, b) => b[1] - a[1]).slice(0, 8);
    return `<h2 class="pt">Balances</h2><div class="seg">${tabs.map(t => `<button class="${CAJA.per === t[0] ? 'on' : ''}" data-act="bper" data-k="${t[0]}">${t[1]}</button>`).join('')}</div>
      <div class="pnav"><button class="btn sm" data-act="bnav" data-d="-1" aria-label="Anterior">${I('chevron-left')}</button><b class="plabel">${esc(R.label)}</b><button class="btn sm" data-act="bnav" data-d="1" aria-label="Siguiente">${I('chevron-right')}</button><button class="btn sm ghost" data-act="bnav" data-d="0">Hoy</button></div>
      <div class="kpis"><div class="kpi green"><small>Ventas</small><b>${fmt(S.ventas)}</b></div><div class="kpi red"><small>Gastos</small><b>${fmt(S.egresos)}</b></div>
      <div class="kpi yellow"><small>Balance neto</small><b>${fmt(S.neto)}</b></div><div class="kpi"><small>Pedidos · ticket prom.</small><b>${S.os.length} · ${fmt(S.ticket)}</b></div></div>
      <div class="cards2"><section class="card"><h4>Por método de pago</h4>${bars({ 'banknote|Efectivo': S.met.efectivo, 'smartphone|QR': S.met.qr, 'landmark|Transferencia': S.met.transferencia }, fmt)}</section>
      <section class="card"><h4>Por tipo de pedido</h4>${bars({ 'utensils|Mesa': S.tipo.mesa, 'package|Llevar': S.tipo.llevar, 'bike|Delivery': S.tipo.delivery }, fmt)}</section>
      ${days > 1 ? `<section class="card wide"><h4>Ventas por día</h4><div class="vbars">${Object.entries(dias).map(([k, v]) => { const mx = Math.max(1, ...Object.values(dias)); return `<div class="vb" title="${k}: ${fmt(v)}"><i style="height:${v / mx * 100}%"></i><span>${k.slice(8)}</span></div>`; }).join('')}</div></section>` : ''}
      <section class="card"><h4>Más vendidos</h4>${bars(Object.fromEntries(top), v => v + ' u.')}</section>
      <section class="card"><h4>Ventas por empleado</h4>${bars(S.emp, fmt)}</section></div>
      ${S.desc ? `<p class="muted">Descuentos otorgados: ${fmt(S.desc)}</p>` : ''}`;
  }
};
Actions.bper = d => { CAJA.per = d.k; App.render(); };
Actions.bnav = d => { CAJA.ref = +d.d === 0 ? Date.now() : periodShift(CAJA.per, CAJA.ref, +d.d); App.render(); };

// ---------- Gastos y cierre de caja ----------
Views.gastos = {
  title: 'Gastos y cierre',
  render() {
    const R = periodRange('dia', Date.now()), S = stats(R.a, R.b), fecha = dkey(Date.now());
    const gEf = S.ex.filter(e => (e.metodo || 'efectivo') === 'efectivo').reduce((a, e) => a + (+e.monto || 0), 0);
    const cierre = DB.list('cierres').find(c => c.fecha === fecha);
    const hist = DB.list('cierres').sort((a, b) => b.ts - a.ts).slice(0, 10);
    return `<h2 class="pt">Gastos y cierre de caja</h2><div class="cards2">
      <section class="card"><h4>Registrar gasto</h4><form id="gform" class="form"><label class="fld">Concepto<input name="c" required placeholder="Ej: gas, harina, pasaje"></label>
      <div class="two"><label class="fld">Monto<input name="m" type="number" step="0.5" min="0" required inputmode="decimal"></label>
      <label class="fld">Sale de<select name="t"><option value="efectivo">Efectivo de caja</option><option value="otro">Otro medio</option></select></label></div>
      <button class="btn primary">Guardar gasto</button></form></section>
      <section class="card"><h4>Gastos de hoy · ${fmt(S.egresos)}</h4><ul class="items compact">${S.ex.map(e => `<li>${hhmm(e.ts)} ${esc(e.c)} <span class="r">${fmt(e.monto)} <button class="ico" data-act="gdel" data-id="${e.id}" aria-label="Eliminar">${I('trash-2')}</button></span></li>`).join('') || '<li class="muted">Sin gastos</li>'}</ul></section>
      <section class="card wide"><h4>Cierre del día ${fecha}</h4>
      <div class="kpis"><div class="kpi"><small>Ventas en efectivo</small><b>${fmt(S.met.efectivo)}</b></div><div class="kpi"><small>Gastos en efectivo</small><b>${fmt(gEf)}</b></div>
      <div class="kpi"><small>QR + Transferencia</small><b>${fmt(S.met.qr + S.met.transferencia)}</b></div></div>
      ${cierre ? `<div class="alert ok">Cierre guardado por ${esc(cierre.user)}: esperado ${fmt(cierre.esperado)} · contado ${fmt(cierre.contado)} · diferencia <b>${fmt(cierre.dif)}</b></div>` : ''}
      <form id="cform" class="form"><div class="two"><label class="fld">Fondo inicial de caja<input name="f" type="number" step="0.5" value="${cierre ? cierre.fondo : 0}" inputmode="decimal"></label>
      <label class="fld">Efectivo contado<input name="c" type="number" step="0.5" required inputmode="decimal"></label></div>
      <p class="muted">Esperado = fondo + ventas en efectivo − gastos en efectivo = <b id="esp">${fmt(S.met.efectivo - gEf)}</b></p>
      <label class="fld">Nota<input name="n" placeholder="Opcional"></label><button class="btn primary">Guardar cierre del día</button></form></section>
      <section class="card wide"><h4>Cierres anteriores</h4><ul class="items compact">${hist.map(c => `<li>${esc(c.fecha)} · esperado ${fmt(c.esperado)} · contado ${fmt(c.contado)} · <b class="${c.dif < 0 ? 'neg' : ''}">dif ${fmt(c.dif)}</b> <span class="muted">${esc(c.user)} ${esc(c.nota || '')}</span></li>`).join('') || '<li class="muted">—</li>'}</ul></section></div>`;
  },
  after() {
    const R = periodRange('dia', Date.now()), S = stats(R.a, R.b), gEf = S.ex.filter(e => (e.metodo || 'efectivo') === 'efectivo').reduce((a, e) => a + (+e.monto || 0), 0);
    $('#gform').addEventListener('submit', e => { e.preventDefault(); const f = new FormData(e.target);
      DB.put('expenses', { id: DB.uid('g'), c: f.get('c').trim(), monto: +f.get('m'), metodo: f.get('t'), ts: Date.now(), user: App.user.n }); toast('Gasto guardado', 'ok'); App.render(); });
    const cf = $('#cform'), upd = () => { $('#esp').textContent = fmt((+cf.f.value || 0) + S.met.efectivo - gEf); };
    cf.f.addEventListener('input', upd); upd();
    cf.addEventListener('submit', e => { e.preventDefault(); const esp = (+cf.f.value || 0) + S.met.efectivo - gEf, con = +cf.c.value, fecha = dkey(Date.now());
      const ex = DB.list('cierres').find(c => c.fecha === fecha) || { id: DB.uid('k') };
      DB.put('cierres', Object.assign(ex, { fecha, fondo: +cf.f.value || 0, esperado: esp, contado: con, dif: con - esp, nota: cf.n.value, user: App.user.n, ts: Date.now() })); toast('Cierre guardado', 'ok'); App.render(); });
  }
};
Actions.gdel = async d => { if (await confirmDlg('¿Eliminar este gasto?', 'Eliminar', true)) { DB.del('expenses', d.id); App.render(); } };

// ---------- QR / Cuenta ----------
Views.cobro = {
  title: 'QR / Cuenta',
  render() {
    const s = DB.settings();
    return `<h2 class="pt">QR y cuenta de cobro</h2><div class="cards2"><section class="card center"><h4>Lo que ve el cliente</h4>
      ${s.qr ? `<img class="qrimg big" src="${esc(s.qr)}" alt="QR">` : '<div class="qrimg big ph">Aún no hay QR</div>'}
      <div class="acct col"><small>${esc(s.banco || 'Banco')} ${esc(s.tipoCuenta || '')}</small><b>${esc(s.cuenta || '— sin cuenta —')}</b><small>${esc(s.titular || '')}</small>${s.notaCobro ? `<small>${esc(s.notaCobro)}</small>` : ''}</div>
      ${s.cuenta ? '<button class="btn" data-act="copyacc">Copiar número de cuenta</button>' : ''}</section>
      <section class="card"><h4>Editar</h4><form id="qform" class="form"><label class="fld">Banco<input name="banco" value="${esc(s.banco || '')}" placeholder="Ej: Banco Unión"></label>
      <div class="two"><label class="fld">Tipo<input name="tipoCuenta" value="${esc(s.tipoCuenta || '')}" placeholder="Caja de ahorro"></label><label class="fld">N.º de cuenta<input name="cuenta" value="${esc(s.cuenta || '')}"></label></div>
      <label class="fld">Titular<input name="titular" value="${esc(s.titular || '')}"></label><label class="fld">Nota para el cliente<input name="notaCobro" value="${esc(s.notaCobro || '')}" placeholder="Ej: enviar comprobante por WhatsApp"></label>
      <div class="uploader"><label class="btn" for="qrfile">${I('camera')} Subir imagen del QR</label><input id="qrfile" type="file" accept="image/*" hidden>${s.qr ? '<button type="button" class="btn sm danger" data-act="qrdel">Quitar QR</button>' : ''}</div>
      <label class="chk"><input type="checkbox" name="exigirComp" ${s.exigirComp !== false ? 'checked' : ''}> Exigir comprobante en pagos QR / transferencia</label>
      <button class="btn primary">Guardar</button></form></section></div>`;
  },
  after() {
    $('#qform').addEventListener('submit', e => { e.preventDefault(); const f = e.target, s = DB.settings();
      DB.put('settings', Object.assign(s, { banco: f.banco.value.trim(), tipoCuenta: f.tipoCuenta.value.trim(), cuenta: f.cuenta.value.trim(), titular: f.titular.value.trim(), notaCobro: f.notaCobro.value.trim(), exigirComp: f.exigirComp.checked }));
      toast('Guardado', 'ok'); App.render(); });
    $('#qrfile').addEventListener('change', async e => { if (!e.target.files[0]) return; try {
      const s = DB.settings(); s.qr = DB.cfg.sheetsUrl ? await storeImage(e.target.files[0], 'qr_' + Date.now()) : await compressImage(e.target.files[0], 700, 42000);
      DB.put('settings', s); toast('QR guardado', 'ok'); App.render(); } catch (x) { toast(x.message, 'err'); } });
  }
};
Actions.qrdel = () => { const s = DB.settings(); s.qr = ''; DB.put('settings', s); App.render(); };
