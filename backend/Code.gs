/**
 * 3 Fronteras Pizza – Backend en Google Apps Script
 * Pegar en: Hoja de cálculo > Extensiones > Apps Script.
 * Implementar > Nueva implementación > Aplicación web
 *   Ejecutar como: Yo      Quién tiene acceso: Cualquier persona
 * Cada colección (users, products, orders...) es una pestaña de la hoja.
 */
const CLAVE = 'CAMBIA-ESTA-CLAVE-123';          // <-- cámbiala y usa la misma en la app
const CARPETA_IMAGENES = 'Pizzeria3Fronteras_Comprobantes';
const COLECCIONES = ['users', 'categories', 'products', 'orders', 'expenses', 'cierres', 'settings'];

function doGet(e) { return responder(e.parameter || {}); }
function doPost(e) {
  let p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) { return salida({ ok: false, error: 'JSON inválido' }); }
  return responder(p);
}
function salida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function responder(p) {
  if (p.key !== CLAVE) return salida({ ok: false, error: 'Clave incorrecta' });
  // Leer no necesita candado: así las consultas periódicas de varios dispositivos no se hacen fila.
  if (p.action === 'pull') { try { return salida(pull(Number(p.since) || 0)); } catch (err) { return salida({ ok: false, error: String(err) }); } }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    if (p.action === 'ping') { asegurarHojas(); return salida({ ok: true, now: Date.now() }); }
    if (p.action === 'push') return salida(push(p.data || {}));
    if (p.action === 'upload') return salida(subir(p));
    return salida({ ok: false, error: 'Acción desconocida' });
  } catch (err) {
    return salida({ ok: false, error: String(err) });
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

function asegurarHojas() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  COLECCIONES.forEach(c => { if (!ss.getSheetByName(c)) { const s = ss.insertSheet(c); s.getRange(1, 1, 1, 3).setValues([['id', '_u', '_s']]); s.setFrozenRows(1); } });
}

// ---- codificación: objetos/arrays -> JSON; textos que empiezan con = + - @ se protegen ----
function aCelda(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  if (typeof v === 'string' && /^[=+\-@]|^[\d.,:\/\- ]+$/.test(v)) return '\u200B' + v; // evita fórmulas y conversión a número/fecha
  return v;
}
function deCelda(v) {
  if (typeof v === 'string') {
    if (v.charAt(0) === '\u200B') return v.slice(1);
    const c = v.charAt(0);
    if (c === '{' || c === '[') { try { return JSON.parse(v); } catch (e) {} }
  }
  return v;
}

function hoja(c) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(c);
  if (!s) { s = ss.insertSheet(c); s.getRange(1, 1, 1, 3).setValues([['id', '_u', '_s']]); s.setFrozenRows(1); }
  return s;
}

function pull(since) {
  // Camino rápido: si nada cambió desde la última subida, responde sin leer las hojas.
  const ver = Number(PropertiesService.getScriptProperties().getProperty('ver')) || 0;
  if (since > 0 && ver > 0 && since >= ver) return { ok: true, data: {}, since: since, now: Date.now() };
  const out = {}; let maxS = since;
  COLECCIONES.forEach(c => {
    const s = hoja(c), vals = s.getDataRange().getValues();
    if (vals.length < 2) return;
    const head = vals[0], iS = head.indexOf('_s'), lista = [];
    for (let r = 1; r < vals.length; r++) {
      const sv = Number(vals[r][iS]) || 0;
      if (sv <= since) continue;
      const rec = {};
      head.forEach((h, i) => { const v = vals[r][i]; if (v !== '' && h) rec[h] = deCelda(v); });
      lista.push(rec); if (sv > maxS) maxS = sv;
    }
    if (lista.length) out[c] = lista;
  });
  return { ok: true, data: out, since: maxS, now: Date.now() };
}

function push(data) {
  const ahora = Date.now();
  Object.keys(data).forEach(c => {
    if (COLECCIONES.indexOf(c) < 0) return;
    const recs = data[c]; if (!recs || !recs.length) return;
    const s = hoja(c), rng = s.getDataRange(), vals = rng.getValues();
    let head = vals[0].filter(String);
    recs.forEach(r => Object.keys(r).forEach(k => { if (head.indexOf(k) < 0) head.push(k); }));
    // normaliza filas al encabezado nuevo
    const filas = [], idx = {};
    for (let i = 1; i < vals.length; i++) {
      const row = vals[0].map((h, j) => ({ h: h, v: vals[i][j] })).reduce((a, x) => { if (x.h) a[x.h] = x.v; return a; }, {});
      filas.push(row); idx[String(row.id)] = filas.length - 1;
    }
    recs.forEach(r => {
      const nuevo = {}; Object.keys(r).forEach(k => nuevo[k] = aCelda(r[k])); nuevo._s = ahora;
      const i = idx[String(r.id)];
      if (i === undefined) { filas.push(nuevo); idx[String(r.id)] = filas.length - 1; }
      else {
        const viejo = filas[i];
        if ((Number(viejo._u) || 0) > (Number(r._u) || 0)) return; // el de la hoja es más nuevo
        filas[i] = nuevo;
      }
    });
    const matriz = [head].concat(filas.map(f => head.map(h => f[h] === undefined ? '' : f[h])));
    s.clearContents();
    s.getRange(1, 1, matriz.length, head.length).setValues(matriz);
    if (s.getFrozenRows() < 1) s.setFrozenRows(1);
  });
  PropertiesService.getScriptProperties().setProperty('ver', String(ahora));
  return { ok: true, now: ahora };
}

function subir(p) {
  const it = DriveApp.getFoldersByName(CARPETA_IMAGENES);
  const carpeta = it.hasNext() ? it.next() : DriveApp.createFolder(CARPETA_IMAGENES);
  const blob = Utilities.newBlob(Utilities.base64Decode(p.data), p.mime || 'image/jpeg', p.name || ('img_' + Date.now() + '.jpg'));
  const f = carpeta.createFile(blob);
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { ok: true, id: f.getId(), url: 'https://drive.google.com/thumbnail?id=' + f.getId() + '&sz=w1200' };
}
