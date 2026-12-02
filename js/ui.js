/* ============ Utilidades de interfaz ============ */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cur = () => DB.settings().moneda || 'Bs';
const fmt = n => cur() + ' ' + (Math.round((Number(n) || 0) * 100) / 100).toFixed(2);
const Views = {}, Actions = {};
const ROLES = { admin: 'Administrador', mesera: 'Mesera', caja: 'Caja', delivery: 'Delivery', cocina: 'Cocina' };
const ROLE_ICON = { admin: 'crown', mesera: 'utensils', caja: 'banknote', delivery: 'bike', cocina: 'chef-hat' };

// ---- fechas ----
const pad = n => String(n).padStart(2, '0');
const dkey = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const hhmm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const dlong = t => new Date(t).toLocaleDateString('es-BO', { weekday: 'short', day: 'numeric', month: 'short' });
const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'ahora' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' m'; };
const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

// ---- toast ----
function toast(msg, kind) {
  const el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.textContent = msg;
  $('#toast-root').appendChild(el); setTimeout(() => el.classList.add('out'), 2600); setTimeout(() => el.remove(), 3000);
}

// ---- modales ----
function openModal(html, cls) {
  closeModal();
  const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="sheet ${cls || ''}" role="dialog" aria-modal="true">${html}</div>`;
  $$('input:not([autocomplete]):not([type=file])', m).forEach(i => { i.autocomplete = 'off'; });
  m.addEventListener('mousedown', e => { if (e.target === m && !m.dataset.lock) closeModal(); });
  $('#modal-root').appendChild(m); document.body.classList.add('noscroll');
  const f = $('[autofocus]', m); if (f) setTimeout(() => f.focus(), 50);
  return m;
}
function closeModal() { $('#modal-root').innerHTML = ''; document.body.classList.remove('noscroll'); }
const modalOpen = () => !!$('#modal-root').firstChild;
document.addEventListener('keydown', e => { if (e.key === 'Escape' && modalOpen() && !$('#modal-root .modal').dataset.lock) closeModal(); });
function ask(title, { value = '', label = '', type = 'text', ok = 'Aceptar', placeholder = '' } = {}) {
  return new Promise(res => {
    openModal(`<h3>${esc(title)}</h3><label class="fld">${esc(label)}<input id="askv" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" autofocus></label>
      <div class="row end"><button class="btn ghost" data-act="ask-no">Cancelar</button><button class="btn primary" data-act="ask-ok">${ok}</button></div>`);
    const fin = v => { closeModal(); res(v); };
    Actions['ask-no'] = () => fin(null); Actions['ask-ok'] = () => fin($('#askv').value);
    $('#askv').addEventListener('keydown', e => { if (e.key === 'Enter') Actions['ask-ok'](); });
  });
}
function confirmDlg(msg, ok = 'Sí, continuar', danger) {
  return new Promise(res => {
    openModal(`<h3>${esc(msg)}</h3><div class="row end"><button class="btn ghost" data-act="cf-no">Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" data-act="cf-ok">${esc(ok)}</button></div>`);
    Actions['cf-no'] = () => { closeModal(); res(false); }; Actions['cf-ok'] = () => { closeModal(); res(true); };
  });
}

// ---- imágenes: comprime a JPEG y reduce hasta que quepa en maxChars ----
function compressImage(file, maxW = 900, maxChars = 42000) {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      let w = maxW, q = 0.7, out = '';
      for (let i = 0; i < 8; i++) {
        const sc = Math.min(1, w / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        out = c.toDataURL('image/jpeg', q);
        if (out.length <= maxChars || !maxChars) break;
        q = Math.max(0.35, q - 0.1); w = Math.round(w * 0.8);
      }
      URL.revokeObjectURL(url); resolve(out);
    };
    img.onerror = () => reject(new Error('No se pudo leer la imagen')); img.src = url;
  });
}
// Sube la imagen a Drive (si hay Sheets configurado); si no, guarda versión pequeña dentro del registro.
async function storeImage(file, name) {
  if (DB.cfg.sheetsUrl && navigator.onLine) {
    try {
      const big = await compressImage(file, 1100, 0);
      const r = await DB.sheetsCall({ action: 'upload', name: name + '.jpg', mime: 'image/jpeg', data: big.split(',')[1] }, true);
      if (r.url) return r.url;
    } catch (e) { console.warn('Drive falló, se guarda local', e); }
  }
  return compressImage(file, 800, 42000);
}

// ---- sonido ----
let actx;
function beep() {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain();
    o.connect(g); g.connect(actx.destination); o.frequency.value = 880; g.gain.setValueAtTime(.2, actx.currentTime); g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + .5); o.start(); o.stop(actx.currentTime + .5); } catch (e) {}
}
const copyTxt = async t => { try { await navigator.clipboard.writeText(t); toast('Copiado'); } catch (e) { prompt('Copia:', t); } };

// ---- ticket de impresión ----
function printTicket(o) {
  const s = DB.settings();
  const lines = o.items.map(i => `<tr><td>${i.q}x ${esc(i.n)}${i.s ? ' (' + esc(i.s) + ')' : ''}</td><td class="r">${(i.p * i.q).toFixed(2)}</td></tr>`).join('');
  $('#ticket').innerHTML = `<div class="tk"><img src="img/logo.webp" alt=""><h2>${esc(s.nombre || '')}</h2><p>${esc(s.direccion || '')} ${esc(s.tel || '')}</p>
    <p><b>Pedido ${esc(o.num)}</b> · ${new Date(o.creadoEn).toLocaleString('es-BO')}</p>
    <p>${o.tipo === 'mesa' ? 'Mesa ' + esc(o.mesa) : esc(o.cliente || '')} ${esc(ROLES[o.tipo] || '')}</p>
    <table>${lines}</table><hr><table><tr><td>Subtotal</td><td class="r">${o.total.toFixed(2)}</td></tr>
    ${o.desc ? `<tr><td>Descuento</td><td class="r">-${o.desc.toFixed(2)}</td></tr>` : ''}
    <tr><td><b>TOTAL ${esc(cur())}</b></td><td class="r"><b>${(o.total - (o.desc || 0)).toFixed(2)}</b></td></tr>
    ${o.metodo ? `<tr><td>Pago</td><td class="r">${esc(o.metodo)}</td></tr>` : ''}</table><p class="c">${esc(s.pie || '')}</p></div>`;
  setTimeout(() => window.print(), 150);
}

// ---- delegación global de eventos ----
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a || a.disabled) return;
  const f = Actions[a.dataset.act]; if (f) { e.preventDefault(); f(a.dataset, a, e); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && modalOpen()) closeModal(); });
