/**
 * MIDOSIS · Registro familiar (versión 14)
 * Script para una Planilla de Google: guarda cada dosis (con carbohidratos), hipoglicemia, colación y
 * cambio de dosis; avisa por mail y con notificaciones al celular (Firebase) a la familia.
 * Desde la versión 12: tabla de alimentos (hoja "COMIDAS" desde la v13), qué comió y foto del plato (en la carpeta
 * compartida de Drive que pegues en CARPETA_FOTOS_LINK, o en "MIDOSIS fotos" al lado de la planilla).
 * Las hipoglicemias quedan en rojo, el mail dice HIPO bien grande y a los 15 minutos de cada ingesta
 * llega otro aviso para volver a medir.
 * Desde la versión 14: Mamá y Papá (clave de lectura) pueden corregir o anular registros, cambiar las dosis fijas
 * y agregar alimentos; fotos de los alimentos (hoja "COMIDAS fotos"); aviso de la segunda dosis por comida alta
 * en grasa (a las 2 horas) a todos los celulares anotados, también al de Juane.
 *
 * Instalación: ver INSTRUCCIONES.md
 *   1. Cambiá las dos claves de abajo por palabras tuyas, distintas entre sí.
 *   2. Para los avisos al celular, pegá los datos de Firebase (FIREBASE_WEB, FIREBASE_VAPID, FIREBASE_CUENTA).
 *   3. Ejecutá la función "configurar" (crea las hojas y pide permisos, incluido Drive para las fotos).
 *   4. Implementar > Nueva implementación > Aplicación web
 *      Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario
 */

// Clave para GUARDAR dosis: solo la usa el teléfono del usuario principal.
var CLAVE_ESCRITURA = 'cambiar-clave-principal';
// Clave de la FAMILIA: lee el registro y, desde la versión 14, corrige registros, cambia dosis fijas y agrega alimentos.
var CLAVE_LECTURA = 'cambiar-clave-familia';

// ===== Avisos al celular (Firebase Cloud Messaging). Si quedan en null, solo se mandan mails. =====
// Firebase → Configuración del proyecto → General → Tus apps → app web → "Configuración" (el objeto firebaseConfig)
var FIREBASE_WEB = null;    // ej: { apiKey: '...', authDomain: '...', projectId: '...', messagingSenderId: '...', appId: '...' }
// Firebase → Configuración del proyecto → Cloud Messaging → Certificados push web → "Par de claves" (la clave pública)
var FIREBASE_VAPID = null;  // ej: 'BExxxx...'
// Firebase → Configuración del proyecto → Cuentas de servicio → "Generar nueva clave privada": pegá el JSON entero
var FIREBASE_CUENTA = null; // ej: { "type": "service_account", "project_id": "...", "private_key": "...", "client_email": "...", ... }

// ===== Fotos del plato (versión 12) =====
// Pegá entre las comillas el link de la carpeta compartida de Drive donde querés las fotos
// (en Drive: clic derecho en la carpeta → Compartir → Copiar vínculo). Así la familia las ve con el mismo acceso.
// Si lo dejás vacío (''), se crea la carpeta "MIDOSIS fotos" al lado de la planilla.
var CARPETA_FOTOS_LINK = '';

var HOJA_REGISTRO = 'Registro';
var HOJA_FAMILIA = 'Familia';
var HOJA_AVISOS = 'Avisos';
var HOJA_ALIMENTOS = 'COMIDAS';
var HOJA_ALIMENTOS_VIEJA = 'Alimentos'; // nombre de la versión 12: se renombra sola
var CARPETA_FOTOS = 'MIDOSIS fotos';
var HOJA_FOTOS_ALIM = 'COMIDAS fotos';
var COL_FOTOS_ALIM = ['ID del alimento (no tocar)', 'Versión', 'Miniatura (no tocar)', 'Por', 'Modificado'];
var ARCHIVO_FOTOS_INICIALES = 'MIDOSIS-fotos-comidas-v14.json';
var GRASA_MS_MAX = 6 * 60 * 60 * 1000;
var COL_ALIM = ['ID (no tocar)', 'Alimento', 'Medida (g o unidad)', 'Cantidad de referencia', 'Carbohidratos (g)', 'Grupo', 'Fuente', 'Modificado', 'Por'];
var HIPO_MS = 15 * 60 * 1000;
// Columnas nuevas siempre al final, para no mover las filas viejas (12–15: versión 9; 16: versión 10; 17–18: versión 12; 19–20: versión 14)
// Desde la versión 10, "RAPI bolo" es la RAPI por carbohidratos.
var COLUMNAS = ['ID', 'Fecha', 'Hora', 'Momento', 'Glicemia (mg/dL)', 'NPH (U)', 'RAPI bolo (U)',
                'RAPI corrección (U)', 'RAPI total (U)', 'Fuera de horario', 'Registrado',
                'Tipo', 'Tendencia', 'Detalle', 'Usuario', 'Carbohidratos (g)', 'Comida', 'Foto', 'Correcciones', 'Anulado'];
var COL_CORR = 19, COL_ANUL = 20;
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
    av.appendRow(['Celular', 'Token (no tocar)', 'Alta', 'Último aviso', 'Rol']);
    av.setFrozenRows(1);
    av.getRange(1, 1, 1, 5).setFontWeight('bold');
  } else if (String(av.getRange(1, 5).getValue() || '') !== 'Rol') av.getRange(1, 5).setValue('Rol').setFontWeight('bold');
  hojaAlimentos_();
  hojaFotosAlim_();
  // Fuerza el pedido de permisos (mail, Drive para las fotos, conexiones externas y temporizadores)
  MailApp.getRemainingDailyQuota();
  carpetaFotos_();
  if (firebaseListo_()) { UrlFetchApp.getRequest('https://oauth2.googleapis.com/token'); ScriptApp.getProjectTriggers(); }
  // Versión 14: si subiste el archivo de fotos de la guía Roche a la carpeta de fotos, se cargan ahora
  try { var n = cargarFotosComidas(); if (n) Logger.log('Fotos de alimentos cargadas: ' + n); } catch (e) { Logger.log(e.message); }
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
  if (p.accion === 'alimentos') { var al = leerAlimentos_(); return json_({ ok: true, alimentos: al.alimentos, invalidas: al.invalidas }); }
  if (p.accion === 'fotosAlim') return json_(fotosAlim_(String(p.ids || '').split(',')));
  // Versión 14: un día puntual (para navegar días anteriores en REGISTRO)
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(p.fecha || ''))) return json_({ ok: true, version: 14, fecha: p.fecha, registros: leer_(0, String(p.fecha)) });
  var dias = Math.min(Math.max(parseInt(p.dias, 10) || 7, 1), 90);
  var tabla = { alimentos: [], invalidas: [] };
  try { tabla = leerAlimentos_(); } catch (err) { }
  return json_({ ok: true, version: 14, registros: leer_(dias), config: leerConfig_(), alimentos: tabla.alimentos, alimInvalidas: tabla.invalidas });
}

function doPost(e) {
  var datos;
  try { datos = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'formato' }); }
  if (!datos || (datos.clave !== CLAVE_ESCRITURA && datos.clave !== CLAVE_LECTURA)) return json_({ ok: false, error: 'clave' });
  var principal = datos.clave === CLAVE_ESCRITURA;
  if (datos.accion === 'suscribir') return json_(suscribir_(datos.token, datos.nombre, principal ? 'principal' : 'familia'));
  if (datos.accion === 'desuscribir') return json_(desuscribir_(datos.token));
  if (datos.accion === 'probar_aviso') return json_(probarAviso_(datos.token));
  if (datos.accion === 'probar') return json_({ ok: true, rol: principal ? 'principal' : 'familia', avisos: firebaseListo_(), version: 14 });
  // Versión 14: lo que también puede hacer la familia (Mamá y Papá)
  if (datos.accion === 'config') return json_(guardarConfig_(datos.config));
  if (datos.accion === 'alimentos') return json_(aplicarAlimentos_(datos.ops));
  if (datos.accion === 'fotoAlim') return json_(guardarFotoAlim_(datos));
  if (datos.accion === 'editar') return json_(editar_(datos));
  if (datos.accion === 'alarma') { if (!principal) return json_({ ok: false, error: 'clave' }); return json_(alarmaHipo_(datos.id)); }
  if (datos.accion === 'grasaListo') {
    if (!principal) return json_({ ok: false, error: 'clave' });
    guardarGrasaPend_(grasaPend_().filter(function (x) { return x.id !== String(datos.id || ''); }));
    return json_({ ok: true });
  }
  if (datos.accion === 'foto') { if (!principal) return json_({ ok: false, error: 'clave' }); return json_(guardarFoto_(datos)); }
  var r = datos.registro;
  var err = validar_(r);
  if (err) return json_({ ok: false, error: err });
  // La familia no registra dosis, HIPO ni colaciones: solo cambios (de dosis fijas o de alimentos)
  if (!principal && r.tipo !== 'ajuste') return json_({ ok: false, error: 'clave' });

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var hoja = hojaRegistro_();
    if (existe_(hoja, r.id)) return json_({ ok: true, duplicado: true });
    hoja.appendRow([r.id, r.fecha, r.hora, r.momento, r.glicemia === null ? '' : r.glicemia, r.nph, r.bolo, r.correccion, r.rapi,
                    r.fueraHorario ? 'SI' : 'NO', new Date(), TIPOS[r.tipo], TENDENCIAS[r.tendencia] || '',
                    r.detalle, r.usuario, r.ch === null ? '' : r.ch, r.comida, r.foto]);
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
  try { seguirGrasa_(r); } catch (err4) { }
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
  if (r.ch !== null && !entero_(r.ch)) return 'ch';
  if (r.ch !== null && r.tipo !== 'dosis' && r.tipo !== 'colacion') return 'ch';
  if (r.usuario.length > 40) return 'usuario';
  r.comida = String(r.comida || '');
  if (r.comida.length > 600) return 'comida';
  r.foto = String(r.foto || '');
  if (r.foto && !urlFoto_(r.foto)) return 'foto';
  r.fotoPend = r.fotoPend === true;
  if ((r.comida || r.foto || r.fotoPend) && r.tipo !== 'dosis' && r.tipo !== 'colacion') return 'comida';
  var nums = ['nph', 'bolo', 'correccion', 'rapi'];
  for (var i = 0; i < nums.length; i++) if (!entero_(r[nums[i]])) return nums[i];
  // Versión 14: comida alta en grasa (70 % ahora y el resto a las 2 horas) y su segunda dosis
  r.parte2 = r.parte2 === true;
  if (r.parte2 && (r.tipo !== 'dosis' || !/^[A-Za-z0-9-]{8,64}$/.test(String(r.de || '')))) return 'parte2';
  if (r.grasa !== undefined && r.grasa !== null && r.grasa !== '') {
    var gz = r.grasa;
    if (r.tipo !== 'dosis' || typeof gz !== 'object' || typeof gz.fin !== 'number' || !isFinite(gz.fin) || !entero_(gz.u) || gz.u < 1 || gz.u > 50) return 'grasa';
    r.grasa = { fin: Math.round(gz.fin), u: gz.u };
  } else r.grasa = null;
  if (r.parte2 && (r.glicemia === null || r.glicemia === undefined || r.glicemia === '')) r.glicemia = null;
  if (r.tipo === 'ajuste') {
    if (r.glicemia !== null && r.glicemia !== undefined && r.glicemia !== '') return 'glicemia';
    r.glicemia = null;
    if (!r.detalle) return 'detalle';
    if (!r.usuario) return 'usuario';
  } else if (!(r.parte2 && r.glicemia === null) && !entero_(r.glicemia)) return 'glicemia';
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

/** dias > 0: los últimos días. fecha 'YYYY-MM-DD': solo ese día. */
function leer_(dias, fecha) {
  var hoja = hojaRegistro_();
  var n = hoja.getLastRow();
  if (n < 2) return [];
  var corte = '';
  if (!fecha) {
    var limite = new Date();
    limite.setHours(0, 0, 0, 0);
    limite.setDate(limite.getDate() - (dias - 1));
    corte = Utilities.formatDate(limite, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var filas = hoja.getRange(2, 1, n - 1, COLUMNAS.length).getDisplayValues();
  var out = [];
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    if (!f[0]) continue;
    if (fecha ? f[1] !== fecha : f[1] < corte) continue;
    out.push(filaObj_(f));
  }
  return out;
}

function filaObj_(f) {
  return { id: f[0], fecha: f[1], hora: f[2], momento: f[3], glicemia: f[4] === '' ? null : Number(f[4]), nph: Number(f[5]),
           bolo: Number(f[6]), correccion: Number(f[7]), rapi: Number(f[8]), fueraHorario: f[9] === 'SI',
           tipo: codigo_(TIPOS, f[11]) || 'dosis', tendencia: codigo_(TENDENCIAS, f[12]), detalle: f[13] || '', usuario: f[14] || '',
           ch: (f[15] === '' || f[15] === undefined) ? null : Number(f[15]),
           comida: f[16] || '', foto: urlFoto_(f[17]) ? f[17] : '',
           correcciones: String(f[COL_CORR - 1] || ''), anulado: String(f[COL_ANUL - 1] || '') === 'SI' };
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
    if (r.grasa) {
      var tg = 'Comida alta en grasa: segunda dosis de ' + r.grasa.u + ' U de RAPI a las ' + hhmm_(r.grasa.fin) + '.';
      lineas.push(tg); filas.push('<span style="font-size:18px;color:#b4600a"><b>' + esc_(tg) + '</b></span>');
    }
    if (r.comida) { lineas.push('Comió: ' + r.comida); filas.push('<span style="font-size:17px"><b>Comió:</b> ' + esc_(r.comida) + '</span>'); }
  } else if (r.tipo === 'hipo') {
    asunto = 'MIDOSIS · HIPO · ' + r.detalle + ' ' + r.hora + ' · ' + gl;
    lineas = ['HIPOGLICEMIA · ' + r.detalle, r.fecha + ' a las ' + r.hora, 'Glicemia: ' + gl];
    filas = ['<b>' + esc_(r.detalle) + '</b>', '<b>Glicemia:</b> ' + esc_(gl)];
  } else if (r.tipo === 'colacion') {
    asunto = 'MIDOSIS · ' + (hipo ? 'HIPO · ' : '') + 'Colación ' + r.hora + ' · ' + gl;
    lineas = ['Colación · ' + r.fecha + ' a las ' + r.hora, 'Comió: ' + r.detalle, 'Glicemia: ' + gl];
    filas = ['<b>Comió:</b> ' + esc_(r.detalle), '<b>Glicemia:</b> ' + esc_(gl)];
    if (r.ch !== null) { lineas.push('Carbohidratos: ' + r.ch + ' g'); filas.push('<b>Carbohidratos:</b> ' + r.ch + ' g'); }
    if (r.comida && r.comida !== r.detalle) { lineas.push('Detalle: ' + r.comida); filas.push('<span style="font-size:17px"><b>Detalle:</b> ' + esc_(r.comida) + '</span>'); }
  } else {
    asunto = 'MIDOSIS · ' + r.momento + ' · por ' + r.usuario + ' · ' + r.hora;
    lineas = [r.momento + ' · ' + r.fecha + ' a las ' + r.hora, 'Lo hizo: ' + r.usuario].concat(r.detalle.split(' · '));
    filas = ['<b>Lo hizo:</b> ' + esc_(r.usuario)].concat(r.detalle.split(' · ').map(function (t) { return esc_(t); }));
  }
  if (hipo) lineas.unshift('HIPO');
  if (r.tipo !== 'hipo' && r.glicemia !== null && r.glicemia < GLICEMIA_BAJA) lineas.push('ATENCIÓN: glicemia baja.');
  if (r.glicemia !== null && r.glicemia > 400) lineas.push('ATENCIÓN: glicemia mayor a 400 mg/dL.');
  if (r.tipo === 'hipo' && r.detalle === 'Ya está bien') lineas.push('Ya está bien: glicemia arriba de 80 y subiendo.');
  var titulo = (r.tipo === 'dosis' || r.tipo === 'ajuste') ? r.momento : (r.tipo === 'hipo' ? 'Hipoglicemia' : TIPOS[r.tipo]);
  // Foto del plato: va dentro del mail (y con link a Drive)
  var inline = null, fotoHtml = '';
  if (r.foto) {
    lineas.push('Foto del plato: ' + r.foto);
    try { var blob = fotoBlob_(r.foto); if (blob) inline = { plato: blob }; } catch (e0) { inline = null; }
    fotoHtml = '<p style="font-size:17px;margin:12px 0 6px"><b>Foto del plato:</b></p>' +
      (inline ? '<img src="cid:plato" alt="Foto del plato" style="max-width:100%;border-radius:14px;display:block;margin:0 0 6px">' : '') +
      '<p style="margin:0 0 6px"><a href="' + esc_(r.foto) + '">Abrir la foto en Drive</a></p>';
  } else if (r.fotoPend) {
    lineas.push('La foto del plato se está subiendo: va a quedar en la planilla (columna Foto).');
    fotoHtml = '<p style="color:#555">La foto del plato se está subiendo: va a quedar en la planilla (columna Foto).</p>';
  }
  var html = '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5">' +
    (hipo ? '<div style="background:#c0322b;color:#ffffff;font-size:64px;font-weight:900;letter-spacing:6px;text-align:center;padding:18px 10px;border-radius:14px;margin:0 0 16px">HIPO</div>' : '') +
    '<h2 style="margin:0 0 8px' + (hipo ? ';color:#c0322b' : '') + '">' + esc_(titulo) + ' · ' + esc_(r.hora) + '</h2>' +
    '<p style="margin:0 0 12px;color:#555">' + esc_(r.fecha) + '</p>' +
    filas.map(function (f) { return '<p style="font-size:22px;margin:0 0 6px">' + f + '</p>'; }).join('') +
    (r.fueraHorario ? '<p style="color:#b4600a;font-weight:bold">Registrado fuera del horario habitual.</p>' : '') +
    (r.tipo === 'hipo' && r.detalle === 'Ya está bien' ? '<p style="color:#12805c;font-weight:bold;font-size:20px">Ya está bien: glicemia arriba de 80 y subiendo.</p>' : '') +
    (r.glicemia !== null && r.glicemia > 400 ? '<p style="color:#b4600a;font-weight:bold">ATENCIÓN: glicemia mayor a 400 mg/dL.</p>' : '') +
    fotoHtml +
    '<p style="color:#777;font-size:13px;margin-top:18px">Aviso automático de MIDOSIS. Información solo de registro, no reemplaza la indicación médica.</p></div>';
  var enviados = 0;
  for (var i = 0; i < mails.length; i++) {
    try {
      var m = { to: mails[i], subject: asunto, body: lineas.join('\n'), htmlBody: html, name: 'MIDOSIS' };
      if (inline) m.inlineImages = inline;
      MailApp.sendEmail(m);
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
  // Versión 14: gana el cambio más nuevo (lo puede hacer el celular de Juane o el de Mamá/Papá)
  var previa = leerConfig_();
  var atPrev = (previa && typeof previa.at === 'number') ? previa.at : 0;
  var at = (typeof c.at === 'number' && isFinite(c.at) && c.at > 0 && c.at < Date.now() + 864e5) ? Math.round(c.at) : 0;
  if (atPrev && at < atPrev) return { ok: false, error: 'vieja', config: previa };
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
                 version: String(c.version || '').slice(0, 10), at: at || Date.now(), por: String(c.por || '').replace(/[<>]/g, '').slice(0, 30) };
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
    h.appendRow(['Celular', 'Token (no tocar)', 'Alta', 'Último aviso', 'Rol']);
    h.setFrozenRows(1);
  }
  return h;
}

function tokenValido_(t) { return typeof t === 'string' && t.length >= 20 && t.length <= 4096 && /^[A-Za-z0-9_:\-]+$/.test(t); }

function suscribir_(token, nombre, rol) {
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
        if (String(filas[i][1]) === token) { h.getRange(i + 2, 1).setValues([[nombre]]); h.getRange(i + 2, 5).setValue(rol || 'familia'); return { ok: true, ya: true }; }
      }
    }
    h.appendRow([nombre, token, new Date(), '', rol || 'familia']);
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

/** todos=true: también el celular de Juane (solo para la segunda dosis por grasa). Si no, solo la familia. */
function tokens_(todos) {
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_AVISOS);
  if (!h || h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, 5).getValues()
    .filter(function (f) { return todos || String(f[4] || '') !== 'principal'; })
    .map(function (f) { return String(f[1]); }).filter(tokenValido_);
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
    if (r.grasa) partes.push('Alta en grasa: ' + r.grasa.u + ' U más a las ' + hhmm_(r.grasa.fin));
    if (r.comida) partes.push('Comió: ' + (r.comida.length > 90 ? r.comida.slice(0, 88) + '…' : r.comida));
    return { titulo: (esHipo_(r) ? 'HIPO · ' : 'MIDOSIS · ') + r.momento + ' ' + r.hora, cuerpo: partes.filter(function (x) { return x; }).join(' · ') };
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
  return { titulo: 'MIDOSIS · ' + r.momento, cuerpo: 'Por ' + r.usuario + ': ' + r.detalle };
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


// ===================== Comida alta en grasa: aviso de la segunda dosis (versión 14) =====================
// Al registrar la primera dosis (70 %), queda pendiente el aviso de la segunda a las 2 horas.
// Si antes llega el registro de la segunda dosis, el aviso se cancela.
function grasaPend_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('GRASA_PEND') || '[]'); } catch (e) { return []; }
}
function guardarGrasaPend_(l) { PropertiesService.getScriptProperties().setProperty('GRASA_PEND', JSON.stringify(l.slice(-10))); }

function seguirGrasa_(r) {
  if (r.tipo !== 'dosis') return;
  if (r.parte2) { guardarGrasaPend_(grasaPend_().filter(function (p) { return p.id !== r.de; })); return; }
  if (!r.grasa) return;
  var fin = r.grasa.fin;
  if (fin < Date.now() - 60000 || fin > Date.now() + GRASA_MS_MAX) return;
  var l = grasaPend_().filter(function (p) { return p.id !== r.id; });
  l.push({ id: r.id, fin: fin, u: r.grasa.u, momento: r.momento, hora: r.hora });
  guardarGrasaPend_(l);
  if (firebaseListo_()) programarGrasa_(fin);
}

function programarGrasa_(fin) {
  var ya = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'revisarGrasa'; });
  if (ya) return;
  ScriptApp.newTrigger('revisarGrasa').timeBased().after(Math.max(fin - Date.now(), 60000)).create();
}

/** Lo llama el temporizador. No cambiarle el nombre. */
function revisarGrasa() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'revisarGrasa') ScriptApp.deleteTrigger(t); });
  var ahora = Date.now(), quedan = [];
  grasaPend_().forEach(function (p) {
    if (p.fin <= ahora + 30000) avisoGrasa_(p); else quedan.push(p);
  });
  guardarGrasaPend_(quedan);
  if (quedan.length && firebaseListo_()) programarGrasa_(Math.min.apply(null, quedan.map(function (p) { return p.fin; })));
}

function avisoGrasa_(p) {
  if (!firebaseListo_()) return 0;
  return enviarFcm_(tokens_(true), {
    titulo: 'MIDOSIS · Segunda dosis de RAPI', cuerpo: p.momento + ' de las ' + p.hora + ' (alta en grasa): ahora van ' + p.u + ' U de RAPI.',
    tipo: 'grasa2', hipo: '0', tag: 'midosis-grasa-' + p.id, id: p.id, fin: String(p.fin), u: String(p.u) }, true).enviados;
}


// ===================== Corregir o anular un registro (versión 14: Juane, Mamá y Papá) =====================
// datos: { id, cambios: {hora, glicemia, tendencia, ch, nph, bolo, correccion, rapi, detalle, comida}, anular: true/false, por }
function editar_(d) {
  var id = String(d.id || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return { ok: false, error: 'id' };
  var por = String(d.por || '').replace(/[<>]/g, '').trim().slice(0, 30);
  if (!por) return { ok: false, error: 'usuario' };
  var cambios = (d.cambios && typeof d.cambios === 'object') ? d.cambios : {};
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var r, antes, textos = [];
  try {
    var hoja = hojaRegistro_();
    var n = hoja.getLastRow();
    if (n < 2) return { ok: false, error: 'no-existe' };
    var ids = hoja.getRange(2, 1, n - 1, 1).getValues();
    var fila = -1;
    for (var i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === id) { fila = i + 2; break; }
    if (fila < 0) return { ok: false, error: 'no-existe' };
    var f = hoja.getRange(fila, 1, 1, COLUMNAS.length).getDisplayValues()[0];
    antes = filaObj_(f);
    if (antes.tipo === 'ajuste') return { ok: false, error: 'tipo' };
    r = JSON.parse(JSON.stringify(antes));
    var campos = ['hora', 'glicemia', 'tendencia', 'ch', 'nph', 'bolo', 'correccion', 'rapi', 'detalle', 'comida'];
    campos.forEach(function (k) { if (cambios.hasOwnProperty(k)) r[k] = cambios[k]; });
    if (r.tipo === 'dosis' && /2ª dosis/.test(r.momento) && r.glicemia === null) { r.parte2 = true; r.de = 'md-parte-uno'; }
    r.foto = antes.foto; r.fotoPend = false;
    var err = validar_(r);
    if (err) return { ok: false, error: err };
    var nombres = { hora: 'hora', glicemia: 'glicemia', tendencia: 'tendencia', ch: 'CH', nph: 'NPH', bolo: 'RAPI por CH', correccion: 'corrección', rapi: 'RAPI total', detalle: 'detalle', comida: 'comida' };
    campos.forEach(function (k) {
      var a = antes[k], b = r[k];
      if (k === 'tendencia') { a = TENDENCIAS[a] || '—'; b = TENDENCIAS[b] || '—'; }
      if (String(a === null ? '—' : a) !== String(b === null ? '—' : b)) textos.push(nombres[k] + ' ' + (a === null || a === '' ? '—' : a) + ' → ' + (b === null || b === '' ? '—' : b));
    });
    var anular = d.anular === true, reactivar = d.anular === false && antes.anulado;
    if (anular && !antes.anulado) textos.push('ANULADO');
    if (reactivar) textos.push('vuelve a valer');
    if (!textos.length) return { ok: true, igual: true, registro: antes };
    var tz = Session.getScriptTimeZone();
    var nota = Utilities.formatDate(new Date(), tz, 'yyyyMMdd HH:mm') + ' ' + por + ': ' + textos.join(', ');
    var previas = String(f[COL_CORR - 1] || '');
    var todas = (previas ? previas + '\n' : '') + nota;
    if (todas.length > 2000) todas = todas.slice(todas.length - 2000);
    hoja.getRange(fila, 3).setNumberFormat('@').setValue(r.hora);
    hoja.getRange(fila, 5, 1, 5).setValues([[r.glicemia === null ? '' : r.glicemia, r.nph, r.bolo, r.correccion, r.rapi]]);
    hoja.getRange(fila, 13, 1, 2).setValues([[TENDENCIAS[r.tendencia] || '', r.detalle]]);
    hoja.getRange(fila, 16, 1, 2).setValues([[r.ch === null ? '' : r.ch, r.comida]]);
    hoja.getRange(fila, COL_CORR).setValue(todas);
    var anulado = anular || (antes.anulado && !reactivar);
    hoja.getRange(fila, COL_ANUL).setValue(anulado ? 'SI' : '');
    var rango = hoja.getRange(fila, 1, 1, COLUMNAS.length);
    if (anulado) rango.setFontLine('line-through').setFontColor('#888888');
    else {
      rango.setFontLine('none');
      if (esHipo_(r)) rango.setBackground(ROJO_FONDO).setFontColor(ROJO_LETRA).setFontWeight('bold');
      else rango.setBackground(null).setFontColor(null).setFontWeight('normal');
    }
    r = filaObj_(hoja.getRange(fila, 1, 1, COLUMNAS.length).getDisplayValues()[0]);
  } finally {
    lock.releaseLock();
  }
  try { avisarCorreccion_(antes, r, por, textos); } catch (e2) { }
  return { ok: true, registro: r };
}

function avisarCorreccion_(antes, r, por, textos) {
  var titulo = 'MIDOSIS · Corrección · ' + antes.momento + ' ' + antes.fecha.slice(8, 10) + '/' + antes.fecha.slice(5, 7) + ' ' + antes.hora;
  var cuerpo = 'Por ' + por + ': ' + textos.join(', ');
  var mails = destinatarios_();
  mails.forEach(function (m) {
    try {
      MailApp.sendEmail({ to: m, subject: titulo, name: 'MIDOSIS', body: cuerpo + '\n\nAviso automático de MIDOSIS.',
        htmlBody: '<div style="font-family:Arial,sans-serif;font-size:17px;line-height:1.5"><h2 style="margin:0 0 8px">Corrección de un registro</h2>' +
          '<p><b>' + esc_(antes.momento) + '</b> · ' + esc_(antes.fecha) + ' ' + esc_(antes.hora) + '</p><p><b>Lo corrigió:</b> ' + esc_(por) + '</p>' +
          textos.map(function (t) { return '<p style="margin:0 0 4px">' + esc_(t) + '</p>'; }).join('') +
          '<p style="color:#777;font-size:13px;margin-top:18px">Aviso automático de MIDOSIS.</p></div>' });
    } catch (e) { }
  });
  if (firebaseListo_()) enviarFcm_(tokens_(), { titulo: titulo, cuerpo: cuerpo, tipo: 'correccion', hipo: '0', tag: 'midosis-corr-' + antes.id, id: antes.id }, false);
}


// ===================== Tabla de alimentos (hoja "COMIDAS") =====================
// La carga el usuario principal desde MIDOSIS o cualquiera a mano en la hoja. Una fila por alimento:
//   Alimento | Medida (g o unidad) | Cantidad de referencia | Carbohidratos (g) | Grupo | Fuente
//   ej: Arroz blanco cocido | g | 100 | 28      ·      Pan francés | unidad | 1 | 30
// La columna ID la completa el script (no tocarla). Las filas incompletas no se usan y MIDOSIS avisa cuáles son.
function hojaAlimentos_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(HOJA_ALIMENTOS);
  if (!h) {
    var vieja = ss.getSheetByName(HOJA_ALIMENTOS_VIEJA);
    if (vieja) { vieja.setName(HOJA_ALIMENTOS); h = vieja; } else h = ss.insertSheet(HOJA_ALIMENTOS);
  }
  if (h.getLastRow() > 0) {
    // Hoja de la versión 12 (sin Grupo ni Fuente): se suman las dos columnas antes de "Modificado"
    var hdr = h.getRange(1, 1, 1, 9).getValues()[0];
    if (String(hdr[5]) === 'Modificado') {
      h.insertColumnsAfter(5, 2);
      h.getRange(1, 6, 1, 2).setValues([['Grupo', 'Fuente']]).setFontWeight('bold');
    }
  }
  if (h.getLastRow() === 0) {
    h.getRange(1, 1, 1, COL_ALIM.length).setValues([COL_ALIM]).setFontWeight('bold');
    h.setFrozenRows(1);
    h.getRange(1, 1).setNote('Lo completa el script. No lo cambies ni lo borres.');
    h.getRange(1, 3).setNote('Escribí g (por gramos) o unidad (por unidad: un pan, una banana, una galletita).');
    h.getRange(1, 4).setNote('Gramos o unidades de la referencia. Ej: 100 (g) o 1 (unidad). Una decimal como máximo.');
    h.getRange(1, 5).setNote('Gramos de carbohidratos que tiene esa cantidad de referencia. Una decimal como máximo.');
    h.getRange(1, 6).setNote('Opcional. Ej: Frutas, Verduras, Panes y galletitas.');
    h.getRange(1, 7).setNote('Opcional. De dónde sale el valor: nutricionista, guía Roche, etiqueta del paquete…');
  }
  return h;
}

function numAlim_(v) {
  if (typeof v === 'number') return v;
  var t = String(v === null || v === undefined ? '' : v).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return NaN;
  return parseFloat(t);
}
function dec1_(x) { return isFinite(x) && Math.abs(x * 10 - Math.round(x * 10)) < 1e-6; }
function medida_(v) {
  var t = String(v || '').trim().toLowerCase();
  if (/^(g|gr|grs|gramo|gramos)$/.test(t)) return 'g';
  if (/^(u|un|unid|unid\.|unidad|unidades)$/.test(t)) return 'u';
  return '';
}
// Mismas reglas que MIDOSIS (en décimas para no tener errores de coma flotante)
function motivoAlim_(n, t, b, c) {
  if (!n) return 'falta el alimento';
  if (n.length > 60) return 'nombre muy largo';
  if (!t) return 'la medida tiene que ser g o unidad';
  if (!isFinite(b) || b <= 0) return 'falta la cantidad de referencia';
  if (!isFinite(c) || c < 0) return 'faltan los carbohidratos';
  if (!dec1_(b) || !dec1_(c)) return 'una decimal como máximo';
  var b10 = Math.round(b * 10), c10 = Math.round(c * 10);
  if (t === 'g' && (b10 < 10 || b10 > 50000)) return 'la cantidad tiene que ser de 1 a 5000 g';
  if (t === 'u' && (b10 < 1 || b10 > 1000)) return 'la cantidad tiene que ser de 0,1 a 100 unidades';
  if (c10 > 10000) return 'los carbohidratos tienen que ser de 0 a 1000 g';
  if (t === 'g' && c10 > b10) return 'tiene más carbohidratos que su peso';
  return '';
}
function txtAlim_(v, max) { return String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').replace(/[<>]/g, '').trim().slice(0, max); }
function idAlimValido_(id) { return /^[A-Za-z0-9_-]{4,40}$/.test(String(id || '')); }

function leerAlimentos_() {
  var h = hojaAlimentos_();
  var n = h.getLastRow();
  if (n < 2) return { alimentos: [], invalidas: [] };
  var filas = h.getRange(2, 1, n - 1, 9).getValues();
  var out = [], inval = [], faltaId = [], vistos = {};
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    var nombre = String(f[1] === null || f[1] === undefined ? '' : f[1]).replace(/\s+/g, ' ').trim();
    if (!nombre && String(f[2]).trim() === '' && String(f[3]).trim() === '' && String(f[4]).trim() === '') continue; // fila vacía
    var t = medida_(f[2]), b = numAlim_(f[3]), c = numAlim_(f[4]);
    var motivo = motivoAlim_(nombre, t, b, c);
    if (motivo) { inval.push({ fila: i + 2, motivo: motivo }); continue; }
    var id = String(f[0] || '').trim();
    if (!idAlimValido_(id) || vistos[id]) { id = 'al-' + Utilities.getUuid().replace(/-/g, '').slice(0, 12); faltaId.push([i + 2, id]); }
    vistos[id] = true;
    out.push({ id: id, n: nombre, t: t, b: Math.round(b * 10) / 10, c: Math.round(c * 10) / 10,
               g: txtAlim_(f[5], 40), f: txtAlim_(f[6], 120),
               m: (f[7] instanceof Date) ? f[7].getTime() : 0 }); // cuándo la cambió MIDOSIS (versión 14)
  }
  // Versión 14: cada alimento con foto lleva la versión de su foto (la miniatura se pide aparte, solo si cambió)
  try {
    var fv = versionesFotosAlim_();
    out.forEach(function (it) { if (fv[it.id]) it.fv = fv[it.id]; });
  } catch (e) { }
  if (faltaId.length) {
    var lock = LockService.getScriptLock();
    if (lock.tryLock(10000)) {
      try { faltaId.forEach(function (x) { h.getRange(x[0], 1).setValue(x[1]); }); } finally { lock.releaseLock(); }
    }
  }
  return { alimentos: out, invalidas: inval };
}

/** Cambios que manda MIDOSIS: [{op:'set', item:{id,n,t,b,c}, por}, {op:'del', id}]. Todo o nada. */
function aplicarAlimentos_(ops) {
  if (!Array.isArray(ops) || ops.length > 500) return { ok: false, error: 'alimento' };
  for (var i = 0; i < ops.length; i++) {
    var op = ops[i];
    if (!op || (op.op !== 'set' && op.op !== 'del')) return { ok: false, error: 'alimento' };
    if (op.op === 'del' && !idAlimValido_(op.id)) return { ok: false, error: 'alimento' };
    if (op.op === 'set') {
      var it = op.item || {};
      if (!idAlimValido_(it.id) || typeof it.b !== 'number' || typeof it.c !== 'number') return { ok: false, error: 'alimento' };
      if (motivoAlim_(String(it.n || '').trim(), (it.t === 'g' || it.t === 'u') ? it.t : '', it.b, it.c)) return { ok: false, error: 'alimento' };
    }
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var h = hojaAlimentos_();
    var n = h.getLastRow();
    var ncol = COL_ALIM.length;
    var filas = n >= 2 ? h.getRange(2, 1, n - 1, ncol).getValues() : [];
    ops.forEach(function (op) {
      var id = op.op === 'del' ? String(op.id) : String(op.item.id);
      var k = -1;
      for (var i = 0; i < filas.length; i++) { if (String(filas[i][0]) === id) { k = i; break; } }
      if (op.op === 'del') { if (k >= 0) filas.splice(k, 1); return; }
      var it = op.item;
      var fila = [id, String(it.n).replace(/\s+/g, ' ').trim(), it.t === 'g' ? 'g' : 'unidad', Math.round(it.b * 10) / 10, Math.round(it.c * 10) / 10,
                  txtAlim_(it.g, 40), txtAlim_(it.f, 120), new Date(), txtAlim_(op.por, 30)];
      if (k >= 0) filas[k] = fila; else filas.push(fila);
    });
    if (n >= 2) h.getRange(2, 1, n - 1, ncol).clearContent();
    if (filas.length) h.getRange(2, 1, filas.length, ncol).setValues(filas);
  } finally {
    lock.releaseLock();
  }
  var al = leerAlimentos_();
  return { ok: true, alimentos: al.alimentos, invalidas: al.invalidas };
}

// ===================== Foto del plato (carpeta "MIDOSIS fotos" al lado de la planilla) =====================
function urlFoto_(u) { return typeof u === 'string' && /^https:\/\/drive\.google\.com\/[A-Za-z0-9_\-\/?=&.]{5,280}$/.test(u); }

function idCarpetaLink_(link) {
  var t = String(link || '').trim();
  var m = /\/folders\/([A-Za-z0-9_-]{10,})/.exec(t) || /[?&]id=([A-Za-z0-9_-]{10,})/.exec(t);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{10,}$/.test(t) ? t : '';
}

function carpetaFotos_() {
  if (String(CARPETA_FOTOS_LINK || '').trim()) {
    var idLink = idCarpetaLink_(CARPETA_FOTOS_LINK);
    var elegida = null;
    try { elegida = idLink ? DriveApp.getFolderById(idLink) : null; } catch (e1) { elegida = null; }
    if (!elegida || elegida.isTrashed()) throw new Error('No encuentro la carpeta de CARPETA_FOTOS_LINK. Copiá de nuevo el link de la carpeta (Compartir → Copiar vínculo) y pegalo entre las comillas.');
    return elegida;
  }
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('CARPETA_FOTOS');
  if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { } }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var padres = DriveApp.getFileById(ss.getId()).getParents();
  var base = padres.hasNext() ? padres.next() : DriveApp.getRootFolder();
  var it = base.getFoldersByName(CARPETA_FOTOS);
  var c = it.hasNext() ? it.next() : base.createFolder(CARPETA_FOTOS);
  props.setProperty('CARPETA_FOTOS', c.getId());
  return c;
}

function guardarFoto_(d) {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(String(d.id || ''))) return { ok: false, error: 'id' };
  var data = String(d.data || '');
  if (data.length < 200 || data.length > 4000000 || !/^[A-Za-z0-9+\/=]+$/.test(data)) return { ok: false, error: 'foto-formato' };
  var bytes;
  try { bytes = Utilities.base64Decode(data); } catch (e) { return { ok: false, error: 'foto-formato' }; }
  if (bytes.length < 100 || (bytes[0] & 255) !== 0xFF || (bytes[1] & 255) !== 0xD8) return { ok: false, error: 'foto-formato' }; // JPEG
  var tz = Session.getScriptTimeZone();
  var fecha = String(d.fecha || '').replace(/-/g, '');
  if (!/^\d{8}$/.test(fecha)) fecha = Utilities.formatDate(new Date(), tz, 'yyyyMMdd');
  var hora = String(d.hora || '').replace(':', '');
  if (!/^\d{4}$/.test(hora)) hora = '0000';
  var mom = String(d.momento || 'Comida').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z ]/g, '').trim().replace(/\s+/g, '-').slice(0, 30) || 'Comida';
  var nombre = fecha + '_' + hora + '_' + mom + '_' + d.id + '.jpg';
  try {
    var carpeta = carpetaFotos_();
    var ya = carpeta.getFilesByName(nombre);
    var file = ya.hasNext() ? ya.next() : carpeta.createFile(Utilities.newBlob(bytes, 'image/jpeg', nombre));
    var url = file.getUrl();
    ponerFotoEnFila_(String(d.id), url);
    return { ok: true, url: url };
  } catch (e2) {
    return { ok: false, error: 'drive' };
  }
}

/** Si el registro ya está en la hoja (la foto llegó después), le pone la dirección en la columna Foto. */
function ponerFotoEnFila_(id, url) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var hoja = hojaRegistro_();
    var n = hoja.getLastRow();
    if (n < 2) return;
    var desde = Math.max(2, n - 499);
    var ids = hoja.getRange(desde, 1, n - desde + 1, 1).getValues();
    var col = COLUMNAS.indexOf('Foto') + 1;
    for (var i = ids.length - 1; i >= 0; i--) {
      if (String(ids[i][0]) === id) { hoja.getRange(desde + i, col).setValue(url); return; }
    }
  } finally { lock.releaseLock(); }
}

function fotoBlob_(url) {
  var m = /\/d\/([A-Za-z0-9_-]+)/.exec(String(url)) || /[?&]id=([A-Za-z0-9_-]+)/.exec(String(url));
  if (!m) return null;
  return DriveApp.getFileById(m[1]).getBlob().setName('plato.jpg');
}


// ===================== Fotos de los alimentos (versión 14, hoja "COMIDAS fotos") =====================
// Una miniatura por alimento (JPEG chico en texto). Las sube cualquiera desde COMIDAS; las iniciales de la guía Roche
// se cargan con cargarFotosComidas() desde el archivo MIDOSIS-fotos-comidas-v14.json subido a la carpeta de fotos.
function hojaFotosAlim_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(HOJA_FOTOS_ALIM);
  if (!h) {
    h = ss.insertSheet(HOJA_FOTOS_ALIM);
    h.getRange(1, 1, 1, COL_FOTOS_ALIM.length).setValues([COL_FOTOS_ALIM]).setFontWeight('bold');
    h.setFrozenRows(1);
    h.getRange(1, 1).setNote('Fotos de la tabla COMIDAS. Las maneja MIDOSIS: no hace falta tocar esta hoja.');
  }
  return h;
}

function miniValida_(data) {
  data = String(data || '');
  if (data.length < 200 || data.length > 48000 || !/^[A-Za-z0-9+\/=]+$/.test(data)) return false;
  try { var b = Utilities.base64Decode(data); return b.length > 100 && (b[0] & 255) === 0xFF && (b[1] & 255) === 0xD8; } catch (e) { return false; }
}

function versionesFotosAlim_() {
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_FOTOS_ALIM);
  var out = {};
  if (!h || h.getLastRow() < 2) return out;
  h.getRange(2, 1, h.getLastRow() - 1, 2).getValues().forEach(function (f) { if (f[0] && f[1]) out[String(f[0])] = String(f[1]); });
  return out;
}

/** Guarda muchas fotos de una vez: lista de {id, data, por}. Pisa las anteriores si pisar=true. */
function ponerFotosAlim_(lista, pisar) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  var hechas = {};
  try {
    var h = hojaFotosAlim_();
    var n = h.getLastRow();
    var pos = {};
    if (n >= 2) h.getRange(2, 1, n - 1, 1).getValues().forEach(function (f, i) { pos[String(f[0])] = i + 2; });
    var nuevas = [];
    lista.forEach(function (x, k) {
      if (pos.hasOwnProperty(x.id) && !pisar) return;
      var v = Date.now().toString(36) + k.toString(36);
      var fila = [x.id, v, x.data, String(x.por || '').replace(/[<>]/g, '').slice(0, 30), new Date()];
      if (pos.hasOwnProperty(x.id)) h.getRange(pos[x.id], 1, 1, COL_FOTOS_ALIM.length).setValues([fila]);
      else { pos[x.id] = -1; nuevas.push(fila); }
      hechas[x.id] = v;
    });
    if (nuevas.length) h.getRange(h.getLastRow() + 1, 1, nuevas.length, COL_FOTOS_ALIM.length).setValues(nuevas);
  } finally { lock.releaseLock(); }
  return hechas;
}

function guardarFotoAlim_(d) {
  var id = String(d.id || '');
  if (!idAlimValido_(id)) return { ok: false, error: 'alimento' };
  if (d.borrar === true) {
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var h = hojaFotosAlim_(), n = h.getLastRow();
      if (n >= 2) {
        var ids = h.getRange(2, 1, n - 1, 1).getValues();
        for (var i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === id) h.deleteRow(i + 2);
      }
    } finally { lock.releaseLock(); }
    return { ok: true, id: id, fv: '' };
  }
  var data = String(d.data || '');
  if (!miniValida_(data)) return { ok: false, error: 'foto-formato' };
  var v = ponerFotosAlim_([{ id: id, data: data, por: d.por }], true);
  return { ok: true, id: id, fv: v[id] };
}

function fotosAlim_(ids) {
  ids = (ids || []).map(function (x) { return String(x).trim(); }).filter(idAlimValido_).slice(0, 40);
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_FOTOS_ALIM);
  var out = {};
  if (!h || h.getLastRow() < 2 || !ids.length) return { ok: true, fotos: out };
  var quiero = {};
  ids.forEach(function (x) { quiero[x] = true; });
  h.getRange(2, 1, h.getLastRow() - 1, 3).getValues().forEach(function (f) {
    var id = String(f[0]);
    if (quiero[id] && f[1] && f[2]) out[id] = { v: String(f[1]), d: String(f[2]) };
  });
  return { ok: true, fotos: out };
}

/** Ejecutar una vez (también lo hace "configurar"): carga las fotos de la guía Roche sin pisar las que ya cargaron ustedes. */
function cargarFotosComidas() {
  var archivo = null;
  try {
    var it = carpetaFotos_().getFilesByName(ARCHIVO_FOTOS_INICIALES);
    if (it.hasNext()) archivo = it.next();
  } catch (e) { }
  if (!archivo) {
    var padres = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId()).getParents();
    if (padres.hasNext()) { var it2 = padres.next().getFilesByName(ARCHIVO_FOTOS_INICIALES); if (it2.hasNext()) archivo = it2.next(); }
  }
  if (!archivo) return 0;
  var j = JSON.parse(archivo.getBlob().getDataAsString());
  if (!j || j.midosis !== 'fotos-comidas' || !j.fotos) throw new Error('El archivo ' + ARCHIVO_FOTOS_INICIALES + ' no es el de MIDOSIS.');
  var lista = [];
  Object.keys(j.fotos).forEach(function (id) { if (idAlimValido_(id) && miniValida_(j.fotos[id])) lista.push({ id: id, data: j.fotos[id], por: 'Guía Roche' }); });
  var hechas = ponerFotosAlim_(lista, false);
  return Object.keys(hechas).length;
}
