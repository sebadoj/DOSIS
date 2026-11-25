/**
 * MIDOSIS · Registro familiar (versión 10)
 * Script para una Planilla de Google: guarda cada dosis (con carbohidratos), hipoglicemia, colación y
 * cambio de dosis; avisa por mail y con notificaciones al celular (Firebase) a la familia.
 * Las hipoglicemias quedan en rojo, el mail dice HIPO bien grande y a los 15 minutos de cada ingesta
 * llega otro aviso para volver a medir.
 *
 * Instalación: ver INSTRUCCIONES.md
 *   1. Cambiá las dos claves de abajo por palabras tuyas, distintas entre sí.
 *   2. Para los avisos al celular, pegá los datos de Firebase (FIREBASE_WEB, FIREBASE_VAPID, FIREBASE_CUENTA).
 *   3. Ejecutá la función "configurar" (crea las hojas y pide permisos).
 *   4. Implementar > Nueva implementación > Aplicación web
 *      Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario
 */

// Clave para GUARDAR dosis: solo la usa el teléfono del usuario principal.
var CLAVE_ESCRITURA = 'cambiar-clave-principal';
// Clave para LEER el registro: la usan los teléfonos de la familia.
var CLAVE_LECTURA = 'cambiar-clave-familia';

// ===== Avisos al celular (Firebase Cloud Messaging). Si quedan en null, solo se mandan mails. =====
// Firebase → Configuración del proyecto → General → Tus apps → app web → "Configuración" (el objeto firebaseConfig)
var FIREBASE_WEB = null;    // ej: { apiKey: '...', authDomain: '...', projectId: '...', messagingSenderId: '...', appId: '...' }
// Firebase → Configuración del proyecto → Cloud Messaging → Certificados push web → "Par de claves" (la clave pública)
var FIREBASE_VAPID = null;  // ej: 'BExxxx...'
// Firebase → Configuración del proyecto → Cuentas de servicio → "Generar nueva clave privada": pegá el JSON entero
var FIREBASE_CUENTA = null; // ej: { "type": "service_account", "project_id": "...", "private_key": "...", "client_email": "...", ... }

var HOJA_REGISTRO = 'Registro';
var HOJA_FAMILIA = 'Familia';
var HOJA_AVISOS = 'Avisos';
var HIPO_MS = 15 * 60 * 1000;
// Columnas nuevas siempre al final, para no mover las filas viejas (12–15: versión 9; 16: versión 10)
// Desde la versión 10, "RAPI bolo" es la RAPI por carbohidratos.
var COLUMNAS = ['ID', 'Fecha', 'Hora', 'Momento', 'Glicemia (mg/dL)', 'NPH (U)', 'RAPI bolo (U)',
                'RAPI corrección (U)', 'RAPI total (U)', 'Fuera de horario', 'Registrado',
                'Tipo', 'Tendencia', 'Detalle', 'Usuario', 'Carbohidratos (g)'];
var TIPOS = { dosis: 'Dosis', hipo: 'HIPO', colacion: 'Colación', ajuste: 'Cambio de dosis' };
var TENDENCIAS = { sube: '↑ Sube rápido', sube45: '↗ Sube', estable: '→ Estable', baja45: '↘ Baja', baja: '↓ Baja rápido' };
var GLICEMIA_BAJA = 70;
var ROJO_FONDO = '#f8d4d1';
var ROJO_LETRA = '#a3150c';

/** Ejecutar una vez desde el editor: crea las hojas con sus encabezados. */
function configurar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var reg = ss.getSheetByName(HOJA_REGISTRO) || ss.insertSheet(HOJA_REGISTRO);
  if (reg.getLastRow() === 0) {
    reg.appendRow(COLUMNAS);
    reg.setFrozenRows(1);
  }
  encabezados_(reg);
  var fam = ss.getSheetByName(HOJA_FAMILIA) || ss.insertSheet(HOJA_FAMILIA);
  if (fam.getLastRow() === 0) {
    fam.appendRow(['Nombre', 'Mail', 'Recibe mails (SI/NO)']);
    fam.setFrozenRows(1);
    fam.getRange(1, 1, 1, 3).setFontWeight('bold');
    fam.appendRow(['Ejemplo', 'nombre@ejemplo.com', 'NO']);
  }
  var av = ss.getSheetByName(HOJA_AVISOS) || ss.insertSheet(HOJA_AVISOS);
  if (av.getLastRow() === 0) {
    av.appendRow(['Celular', 'Token (no tocar)', 'Alta', 'Último aviso']);
    av.setFrozenRows(1);
    av.getRange(1, 1, 1, 4).setFontWeight('bold');
  }
  // Fuerza el pedido de permisos (mail, conexiones externas y temporizadores) en la primera ejecución
  MailApp.getRemainingDailyQuota();
  if (firebaseListo_()) { UrlFetchApp.getRequest('https://oauth2.googleapis.com/token'); ScriptApp.getProjectTriggers(); }
}

/** Si la planilla es de una versión anterior, agrega los encabezados nuevos al final. */
function encabezados_(hoja) {
  var actuales = hoja.getRange(1, 1, 1, COLUMNAS.length).getValues()[0];
  var falta = false;
  for (var i = 0; i < COLUMNAS.length; i++) if (String(actuales[i] || '') !== COLUMNAS[i]) falta = true;
  if (falta) hoja.getRange(1, 1, 1, COLUMNAS.length).setValues([COLUMNAS]);
  hoja.getRange(1, 1, 1, COLUMNAS.length).setFontWeight('bold');
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var clave = String(p.clave || '');
  if (!clave || (clave !== CLAVE_LECTURA && clave !== CLAVE_ESCRITURA)) {
    return json_({ ok: false, error: 'clave' });
  }
  if (p.accion === 'probar') return json_({ ok: true, rol: clave === CLAVE_ESCRITURA ? 'principal' : 'familia', avisos: firebaseListo_() });
  if (p.accion === 'config_avisos') {
    return json_({ ok: true, firebase: firebaseListo_() ? { config: FIREBASE_WEB, vapidKey: FIREBASE_VAPID } : null });
  }
  var dias = Math.min(Math.max(parseInt(p.dias, 10) || 7, 1), 90);
  return json_({ ok: true, registros: leer_(dias), config: leerConfig_() });
}

function doPost(e) {
  var datos;
  try { datos = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'formato' }); }
  if (!datos || (datos.clave !== CLAVE_ESCRITURA && datos.clave !== CLAVE_LECTURA)) return json_({ ok: false, error: 'clave' });
  // Los celulares de la familia (clave de lectura) solo pueden anotarse para recibir avisos
  if (datos.accion === 'suscribir') return json_(suscribir_(datos.token, datos.nombre));
  if (datos.accion === 'desuscribir') return json_(desuscribir_(datos.token));
  if (datos.accion === 'probar_aviso') return json_(probarAviso_(datos.token));
  if (datos.clave !== CLAVE_ESCRITURA) return json_({ ok: false, error: 'clave' });
  if (datos.accion === 'probar') return json_({ ok: true, rol: 'principal', avisos: firebaseListo_() });
  if (datos.accion === 'config') return json_(guardarConfig_(datos.config));
  if (datos.accion === 'alarma') return json_(alarmaHipo_(datos.id));
  var r = datos.registro;
  var err = validar_(r);
  if (err) return json_({ ok: false, error: err });

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var hoja = hojaRegistro_();
    if (existe_(hoja, r.id)) return json_({ ok: true, duplicado: true });
    hoja.appendRow([r.id, r.fecha, r.hora, r.momento, r.glicemia === null ? '' : r.glicemia, r.nph, r.bolo, r.correccion, r.rapi,
                    r.fueraHorario ? 'SI' : 'NO', new Date(), TIPOS[r.tipo], TENDENCIAS[r.tendencia] || '',
                    r.detalle, r.usuario, r.ch === null ? '' : r.ch]);
    // Fecha y hora como texto, para que la planilla no las cambie de formato
    var fila = hoja.getLastRow();
    hoja.getRange(fila, 2, 1, 2).setNumberFormat('@').setValues([[r.fecha, r.hora]]);
    // Hipoglicemias en rojo
    if (esHipo_(r)) {
      hoja.getRange(fila, 1, 1, COLUMNAS.length).setBackground(ROJO_FONDO).setFontColor(ROJO_LETRA).setFontWeight('bold');
    }
  } finally {
    lock.releaseLock();
  }
  var enviados = avisar_(r);
  var push = 0;
  try { push = avisarCelulares_(r); } catch (err2) { /* el registro y el mail ya quedaron */ }
  try { seguirHipo_(r); } catch (err3) { }
  return json_({ ok: true, mails: enviados, avisos: push });
}

function entero_(n) { return typeof n === 'number' && isFinite(n) && n >= 0 && n <= 999 && Math.floor(n) === n; }

function validar_(r) {
  if (!r || typeof r !== 'object') return 'registro';
  // Registros de la versión 8 no traen tipo: son dosis
  if (r.tipo === undefined || r.tipo === null || r.tipo === '') r.tipo = 'dosis';
  if (!TIPOS.hasOwnProperty(r.tipo)) return 'tipo';
  if (!/^[A-Za-z0-9-]{8,64}$/.test(String(r.id || ''))) return 'id';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.fecha || ''))) return 'fecha';
  if (!/^\d{2}:\d{2}$/.test(String(r.hora || ''))) return 'hora';
  if (!r.momento || String(r.momento).length > 40) return 'momento';
  r.tendencia = String(r.tendencia || '');
  if (r.tendencia && !TENDENCIAS.hasOwnProperty(r.tendencia)) return 'tendencia';
  r.detalle = String(r.detalle || '');
  r.usuario = String(r.usuario || '');
  if (r.detalle.length > 600) return 'detalle';
  if (r.ch === undefined || r.ch === '') r.ch = null;
  if (r.ch !== null && (!entero_(r.ch) || r.ch > 500)) return 'ch';
  if (r.ch !== null && r.tipo !== 'dosis' && r.tipo !== 'colacion') return 'ch';
  if (r.usuario.length > 40) return 'usuario';
  var nums = ['nph', 'bolo', 'correccion', 'rapi'];
  for (var i = 0; i < nums.length; i++) if (!entero_(r[nums[i]])) return nums[i];
  if (r.tipo === 'ajuste') {
    if (r.glicemia !== null && r.glicemia !== undefined && r.glicemia !== '') return 'glicemia';
    r.glicemia = null;
    if (!r.detalle) return 'detalle';
    if (!r.usuario) return 'usuario';
  } else if (!entero_(r.glicemia)) return 'glicemia';
  if (r.tipo !== 'dosis' && (r.nph || r.bolo || r.correccion || r.rapi)) return 'dosis';
  if (r.tipo === 'colacion' && !r.detalle) return 'detalle';
  if (r.tipo === 'hipo' && !r.detalle) return 'detalle';
  if (r.bolo + r.correccion !== r.rapi) return 'suma';
  return '';
}

function esHipo_(r) {
  return r.tipo === 'hipo' || (typeof r.glicemia === 'number' && r.glicemia < GLICEMIA_BAJA);
}

function hojaRegistro_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(HOJA_REGISTRO);
  if (!h) { configurar(); h = ss.getSheetByName(HOJA_REGISTRO); }
  else if (String(h.getRange(1, COLUMNAS.length).getValues()[0][0] || '') !== COLUMNAS[COLUMNAS.length - 1]) encabezados_(h);
  return h;
}

function existe_(hoja, id) {
  var n = hoja.getLastRow();
  if (n < 2) return false;
  var desde = Math.max(2, n - 499);
  var ids = hoja.getRange(desde, 1, n - desde + 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return true;
  return false;
}

function leer_(dias) {
  var hoja = hojaRegistro_();
  var n = hoja.getLastRow();
  if (n < 2) return [];
  var limite = new Date();
  limite.setHours(0, 0, 0, 0);
  limite.setDate(limite.getDate() - (dias - 1));
  var tz = Session.getScriptTimeZone();
  var corte = Utilities.formatDate(limite, tz, 'yyyy-MM-dd');
  var filas = hoja.getRange(2, 1, n - 1, COLUMNAS.length).getDisplayValues();
  var out = [];
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    if (!f[0] || f[1] < corte) continue;
    out.push({ id: f[0], fecha: f[1], hora: f[2], momento: f[3], glicemia: f[4] === '' ? null : Number(f[4]), nph: Number(f[5]),
               bolo: Number(f[6]), correccion: Number(f[7]), rapi: Number(f[8]), fueraHorario: f[9] === 'SI',
               tipo: codigo_(TIPOS, f[11]) || 'dosis', tendencia: codigo_(TENDENCIAS, f[12]), detalle: f[13] || '', usuario: f[14] || '',
               ch: (f[15] === '' || f[15] === undefined) ? null : Number(f[15]) });
  }
  return out;
}

function codigo_(mapa, texto) {
  for (var k in mapa) if (mapa.hasOwnProperty(k) && mapa[k] === texto) return k;
  return '';
}

function destinatarios_() {
  var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_FAMILIA);
  if (!hoja || hoja.getLastRow() < 2) return [];
  var filas = hoja.getRange(2, 1, hoja.getLastRow() - 1, 3).getValues();
  var mails = [];
  for (var i = 0; i < filas.length; i++) {
    var mail = String(filas[i][1] || '').trim();
    var si = String(filas[i][2] || '').trim().toUpperCase();
    if (mail && /@/.test(mail) && (si === 'SI' || si === 'SÍ')) mails.push(mail);
  }
  return mails;
}

function avisar_(r) {
  var mails = destinatarios_();
  if (!mails.length) return 0;
  var hipo = esHipo_(r);
  var tend = TENDENCIAS[r.tendencia] || '';
  var gl = r.glicemia === null ? '' : r.glicemia + ' mg/dL' + (tend ? ' ' + tend : '');
  var asunto, lineas = [], filas = [];
  if (r.tipo === 'dosis') {
    asunto = 'MIDOSIS · ' + (hipo ? 'HIPO · ' : '') + r.momento + ' ' + r.hora + ' · NPH ' + r.nph + ' U · RAPI ' + r.rapi + ' U';
    var parte = r.ch !== null ? 'carbohidratos ' + r.bolo : 'bolo ' + r.bolo;
    lineas = [r.momento + ' · ' + r.fecha + ' a las ' + r.hora, 'Glicemia: ' + gl];
    filas = ['<b>Glicemia:</b> ' + esc_(gl)];
    if (r.ch !== null) { lineas.push('Carbohidratos: ' + r.ch + ' g'); filas.push('<b>Carbohidratos:</b> ' + r.ch + ' g'); }
    lineas.push('NPH: ' + r.nph + ' U', 'RAPI: ' + r.rapi + ' U (' + parte + ' + corrección ' + r.correccion + ')');
    filas.push('<b>NPH:</b> ' + r.nph + ' U',
               '<b>RAPI:</b> ' + r.rapi + ' U <span style="font-size:16px;color:#555">(' + parte + ' + corrección ' + r.correccion + ')</span>');
    if (r.fueraHorario) lineas.push('Registrado fuera del horario habitual.');
  } else if (r.tipo === 'hipo') {
    asunto = 'MIDOSIS · HIPO · ' + r.detalle + ' ' + r.hora + ' · ' + gl;
    lineas = ['HIPOGLICEMIA · ' + r.detalle, r.fecha + ' a las ' + r.hora, 'Glicemia: ' + gl];
    filas = ['<b>' + esc_(r.detalle) + '</b>', '<b>Glicemia:</b> ' + esc_(gl)];
  } else if (r.tipo === 'colacion') {
    asunto = 'MIDOSIS · ' + (hipo ? 'HIPO · ' : '') + 'Colación ' + r.hora + ' · ' + gl;
    lineas = ['Colación · ' + r.fecha + ' a las ' + r.hora, 'Comió: ' + r.detalle, 'Glicemia: ' + gl];
    filas = ['<b>Comió:</b> ' + esc_(r.detalle), '<b>Glicemia:</b> ' + esc_(gl)];
    if (r.ch !== null) { lineas.push('Carbohidratos: ' + r.ch + ' g'); filas.push('<b>Carbohidratos:</b> ' + r.ch + ' g'); }
  } else {
    asunto = 'MIDOSIS · Cambio de dosis · por ' + r.usuario + ' · ' + r.hora;
    lineas = ['Cambio de dosis · ' + r.fecha + ' a las ' + r.hora, 'Lo hizo: ' + r.usuario].concat(r.detalle.split(' · '));
    filas = ['<b>Lo hizo:</b> ' + esc_(r.usuario)].concat(r.detalle.split(' · ').map(function (t) { return esc_(t); }));
  }
  if (hipo) lineas.unshift('HIPO');
  if (r.tipo !== 'hipo' && r.glicemia !== null && r.glicemia < GLICEMIA_BAJA) lineas.push('ATENCIÓN: glicemia baja.');
  if (r.glicemia !== null && r.glicemia > 400) lineas.push('ATENCIÓN: glicemia mayor a 400 mg/dL.');
  if (r.tipo === 'hipo' && r.detalle === 'Ya está bien') lineas.push('Ya está bien: glicemia arriba de 80 y subiendo.');
  var titulo = r.tipo === 'dosis' ? r.momento : (r.tipo === 'hipo' ? 'Hipoglicemia' : TIPOS[r.tipo]);
  var html = '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5">' +
    (hipo ? '<div style="background:#c0322b;color:#ffffff;font-size:64px;font-weight:900;letter-spacing:6px;text-align:center;padding:18px 10px;border-radius:14px;margin:0 0 16px">HIPO</div>' : '') +
    '<h2 style="margin:0 0 8px' + (hipo ? ';color:#c0322b' : '') + '">' + esc_(titulo) + ' · ' + esc_(r.hora) + '</h2>' +
    '<p style="margin:0 0 12px;color:#555">' + esc_(r.fecha) + '</p>' +
    filas.map(function (f) { return '<p style="font-size:22px;margin:0 0 6px">' + f + '</p>'; }).join('') +
    (r.fueraHorario ? '<p style="color:#b4600a;font-weight:bold">Registrado fuera del horario habitual.</p>' : '') +
    (r.tipo === 'hipo' && r.detalle === 'Ya está bien' ? '<p style="color:#12805c;font-weight:bold;font-size:20px">Ya está bien: glicemia arriba de 80 y subiendo.</p>' : '') +
    (r.glicemia !== null && r.glicemia > 400 ? '<p style="color:#b4600a;font-weight:bold">ATENCIÓN: glicemia mayor a 400 mg/dL.</p>' : '') +
    '<p style="color:#777;font-size:13px;margin-top:18px">Aviso automático de MIDOSIS. Información solo de registro, no reemplaza la indicación médica.</p></div>';
  var enviados = 0;
  for (var i = 0; i < mails.length; i++) {
    try {
      MailApp.sendEmail({ to: mails[i], subject: asunto, body: lineas.join('\n'), htmlBody: html, name: 'MIDOSIS' });
      enviados++;
    } catch (err) { /* si un mail falla, el registro igual queda guardado */ }
  }
  return enviados;
}

function esc_(s) {
  return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}


// ===================== Ajustes compartidos (los publica el usuario principal) =====================
function guardarConfig_(c) {
  if (!c || typeof c !== 'object') return { ok: false, error: 'config' };
  var r10 = c.ratio10, low = c.low, nph = c.nph || {}, bands = c.bands;
  if (!entero_(r10) || r10 < 1 || r10 > 50) return { ok: false, error: 'config' };
  if (!entero_(low)) return { ok: false, error: 'config' };
  if (!entero_(nph.desayuno) || !entero_(nph.dormir) || nph.desayuno > 50 || nph.dormir > 50) return { ok: false, error: 'config' };
  if (!Array.isArray(bands) || !bands.length || bands.length > 40) return { ok: false, error: 'config' };
  for (var i = 0; i < bands.length; i++) {
    var b = bands[i];
    if (!b || !entero_(b.from) || !entero_(b.to) || !entero_(b.units) || b.from > b.to) return { ok: false, error: 'config' };
  }
  var limpio = { ratio10: r10, low: low, nph: { desayuno: nph.desayuno, dormir: nph.dormir },
                 bands: bands.map(function (b) { return { from: b.from, to: b.to, units: b.units }; }),
                 version: String(c.version || '').slice(0, 10), at: new Date().toISOString() };
  PropertiesService.getScriptProperties().setProperty('CONFIG', JSON.stringify(limpio));
  return { ok: true };
}

function leerConfig_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('CONFIG') || 'null'); } catch (e) { return null; }
}

// ===================== Avisos al celular (Firebase Cloud Messaging HTTP v1) =====================
function firebaseListo_() {
  return !!(FIREBASE_WEB && FIREBASE_WEB.projectId && FIREBASE_VAPID && FIREBASE_CUENTA && FIREBASE_CUENTA.private_key && FIREBASE_CUENTA.client_email);
}

function hojaAvisos_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(HOJA_AVISOS);
  if (!h) {
    h = ss.insertSheet(HOJA_AVISOS);
    h.appendRow(['Celular', 'Token (no tocar)', 'Alta', 'Último aviso']);
    h.setFrozenRows(1);
  }
  return h;
}

function tokenValido_(t) { return typeof t === 'string' && t.length >= 20 && t.length <= 4096 && /^[A-Za-z0-9_:\-]+$/.test(t); }

function suscribir_(token, nombre) {
  if (!firebaseListo_()) return { ok: false, error: 'sin-firebase' };
  if (!tokenValido_(token)) return { ok: false, error: 'token' };
  nombre = String(nombre || 'Celular').replace(/[<>]/g, '').slice(0, 30) || 'Celular';
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var h = hojaAvisos_();
    var n = h.getLastRow();
    if (n >= 2) {
      var filas = h.getRange(2, 1, n - 1, 2).getValues();
      for (var i = 0; i < filas.length; i++) {
        if (String(filas[i][1]) === token) { h.getRange(i + 2, 1).setValues([[nombre]]); return { ok: true, ya: true }; }
      }
    }
    h.appendRow([nombre, token, new Date(), '']);
  } finally { lock.releaseLock(); }
  return { ok: true };
}

function desuscribir_(token) {
  var h = hojaAvisos_();
  var n = h.getLastRow();
  for (var i = n; i >= 2; i--) if (String(h.getRange(i, 2).getValues()[0][0]) === String(token)) h.deleteRow(i);
  return { ok: true };
}

function probarAviso_(token) {
  if (!firebaseListo_()) return { ok: false, error: 'sin-firebase' };
  if (!tokenValido_(token)) return { ok: false, error: 'token' };
  var res = enviarFcm_([token], { titulo: 'MIDOSIS · Aviso de prueba', cuerpo: 'Si ves esto, los avisos llegan a este celular.', tipo: 'prueba', tag: 'midosis-prueba' });
  return res.enviados ? { ok: true } : { ok: false, error: res.error || 'fcm' };
}

function b64url_(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ''); }

function tokenFcm_() {
  var cache = CacheService.getScriptCache();
  var t = cache.get('fcm_acceso');
  if (t) return t;
  var ahora = Math.floor(Date.now() / 1000);
  var cab = b64url_(Utilities.newBlob(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).getBytes());
  var cuerpo = b64url_(Utilities.newBlob(JSON.stringify({
    iss: FIREBASE_CUENTA.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600 })).getBytes());
  var firma = b64url_(Utilities.computeRsaSha256Signature(cab + '.' + cuerpo, FIREBASE_CUENTA.private_key));
  var resp = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: cab + '.' + cuerpo + '.' + firma } });
  var j = JSON.parse(resp.getContentText() || '{}');
  if (!j.access_token) throw new Error('No se pudo autorizar Firebase: ' + resp.getContentText());
  cache.put('fcm_acceso', j.access_token, 3000);
  return j.access_token;
}

/** Manda un aviso a cada token. Borra de la hoja los celulares que ya no existen. */
function enviarFcm_(tokens, datos, urgente) {
  if (!tokens.length) return { enviados: 0 };
  var acceso = tokenFcm_();
  var url = 'https://fcm.googleapis.com/v1/projects/' + FIREBASE_WEB.projectId + '/messages:send';
  var data = {};
  for (var k in datos) if (datos.hasOwnProperty(k)) data[k] = String(datos[k]);
  var pedidos = tokens.map(function (t) {
    return { url: url, method: 'post', contentType: 'application/json', muteHttpExceptions: true,
             headers: { Authorization: 'Bearer ' + acceso },
             payload: JSON.stringify({ message: { token: t, data: data,
               webpush: { headers: { Urgency: 'high', TTL: urgente ? '1800' : '21600' } } } }) };
  });
  var resp = UrlFetchApp.fetchAll(pedidos);
  var enviados = 0, muertos = [], error = '';
  for (var i = 0; i < resp.length; i++) {
    var code = resp[i].getResponseCode();
    if (code === 200) { enviados++; continue; }
    var txt = resp[i].getContentText() || '';
    if (code === 404 || /UNREGISTERED|registration-token-not-registered|INVALID_ARGUMENT/.test(txt)) muertos.push(tokens[i]);
    else error = 'fcm-' + code;
  }
  if (muertos.length) muertos.forEach(function (t) { desuscribir_(t); });
  return { enviados: enviados, error: error };
}

function tokens_() {
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_AVISOS);
  if (!h || h.getLastRow() < 2) return [];
  return h.getRange(2, 2, h.getLastRow() - 1, 1).getValues().map(function (f) { return String(f[0]); }).filter(tokenValido_);
}

function hhmm_(ms) {
  return Utilities.formatDate(new Date(ms), Session.getScriptTimeZone(), 'HH:mm');
}

/** Hora (ms) en que la app creó el registro: va dentro del ID (md-<base36>-xxxx). */
function idMs_(id) {
  var m = /^md-([0-9a-z]+)-/.exec(String(id || ''));
  var n = m ? parseInt(m[1], 36) : NaN;
  return (isFinite(n) && n > 1600000000000 && n < 4100000000000) ? n : null;
}

function textoAviso_(r) {
  var tend = TENDENCIAS[r.tendencia] || '';
  var gl = r.glicemia === null ? '' : 'Glicemia ' + r.glicemia + (tend ? ' ' + tend : '');
  if (r.tipo === 'dosis') {
    var partes = [gl];
    if (r.ch !== null) partes.push(r.ch + ' g CH');
    if (r.nph) partes.push('NPH ' + r.nph + ' U');
    partes.push('RAPI ' + r.rapi + ' U' + (r.rapi ? ' (' + (r.ch !== null ? 'CH ' : 'bolo ') + r.bolo + ' + corr. ' + r.correccion + ')' : ''));
    return { titulo: (esHipo_(r) ? 'HIPO · ' : 'MIDOSIS · ') + r.momento + ' ' + r.hora, cuerpo: partes.join(' · ') };
  }
  if (r.tipo === 'hipo') {
    var c = gl;
    if (r.detalle === 'Primera ingesta' || r.detalle === 'Segunda ingesta') {
      var base = idMs_(r.id);
      if (base) c += ' · medir a las ' + hhmm_(base + HIPO_MS);
    }
    return { titulo: 'HIPO · ' + r.detalle + ' ' + r.hora, cuerpo: c };
  }
  if (r.tipo === 'colacion') {
    return { titulo: (esHipo_(r) ? 'HIPO · ' : 'MIDOSIS · ') + 'Colación ' + r.hora,
             cuerpo: 'Comió: ' + r.detalle + (r.ch !== null ? ' (' + r.ch + ' g CH)' : '') + ' · ' + gl };
  }
  return { titulo: 'MIDOSIS · Cambio de dosis', cuerpo: 'Por ' + r.usuario + ': ' + r.detalle };
}

function avisarCelulares_(r) {
  if (!firebaseListo_()) return 0;
  var t = textoAviso_(r);
  var hipo = esHipo_(r);
  var base = idMs_(r.id);
  var datos = { titulo: t.titulo, cuerpo: t.cuerpo, tipo: r.tipo, hipo: hipo ? '1' : '0', tag: 'midosis-' + r.id, id: r.id };
  if (r.tipo === 'hipo' && base && (r.detalle === 'Primera ingesta' || r.detalle === 'Segunda ingesta')) {
    datos.paso = r.detalle; datos.fin = String(base + HIPO_MS);
  }
  return enviarFcm_(tokens_(), datos, hipo).enviados;
}

// ===================== HIPO: aviso a los 15 minutos de cada ingesta =====================
// Lo manda el celular del usuario principal al terminar su cuenta (accion "alarma").
// Si ese celular no lo manda (por ejemplo, la app quedó en segundo plano), lo manda un temporizador del script.
function pendientes_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('HIPO_PEND') || '[]'); } catch (e) { return []; }
}
function guardarPendientes_(l) { PropertiesService.getScriptProperties().setProperty('HIPO_PEND', JSON.stringify(l.slice(-20))); }
function enviados15_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('HIPO_ENV') || '[]'); } catch (e) { return []; }
}

function seguirHipo_(r) {
  if (r.tipo !== 'hipo') return;
  if (r.detalle === 'Primera ingesta' || r.detalle === 'Segunda ingesta') {
    var base = idMs_(r.id) || Date.now();
    var fin = base + HIPO_MS;
    if (fin < Date.now() - 60000) return; // llegó tarde (sin internet): ese aviso ya no sirve
    // Cada ingesta reemplaza a la anterior: solo queda pendiente el aviso de la última
    var l = [{ id: r.id, fin: fin, paso: r.detalle, hora: r.hora }];
    guardarPendientes_(l);
    if (firebaseListo_()) programar_(fin);
  } else {
    guardarPendientes_([]); // terminó (ya está bien o control): no hay más avisos pendientes
  }
}

function programar_(fin) {
  var ya = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'revisarHipo'; });
  if (ya) return;
  ScriptApp.newTrigger('revisarHipo').timeBased().after(Math.max(fin - Date.now(), 60000)).create();
}

/** Lo llama el temporizador. No cambiarle el nombre. */
function revisarHipo() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'revisarHipo') ScriptApp.deleteTrigger(t); });
  var ahora = Date.now();
  var quedan = [];
  pendientes_().forEach(function (p) {
    if (p.fin <= ahora + 30000) aviso15_(p); else quedan.push(p);
  });
  guardarPendientes_(quedan);
  if (quedan.length && firebaseListo_()) programar_(Math.min.apply(null, quedan.map(function (p) { return p.fin; })));
}

function alarmaHipo_(id) {
  var p = null;
  var quedan = pendientes_().filter(function (x) { if (x.id === id) { p = x; return false; } return true; });
  guardarPendientes_(quedan);
  if (!p) return { ok: true, nada: true };
  return { ok: true, avisos: aviso15_(p) };
}

function aviso15_(p) {
  var env = enviados15_();
  if (env.indexOf(p.id) >= 0) return 0;
  env.push(p.id);
  PropertiesService.getScriptProperties().setProperty('HIPO_ENV', JSON.stringify(env.slice(-30)));
  if (!firebaseListo_()) return 0;
  return enviarFcm_(tokens_(), {
    titulo: 'HIPO · Pasaron 15 minutos', cuerpo: p.paso + ' de las ' + p.hora + ': hay que medir la glicemia ahora.',
    tipo: 'hipo15', hipo: '1', tag: 'midosis-hipo15-' + p.id, id: p.id }, true).enviados;
}
