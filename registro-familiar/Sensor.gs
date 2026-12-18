/**
 * MIDOSIS · Sensor.gs (versión 27)
 * Trae la glucosa del FreeStyle desde LibreLinkUp, la guarda en la hoja GLUCOSA, se la da a la app (pestaña SENSOR
 * y registros) y manda las alarmas de glucosa a cada celular según lo que cada uno eligió.
 *
 * Va como archivo aparte, al lado de Codigo.gs (versión 27). Si ya tenías el Sensor beta1, reemplazalo entero por este.
 *
 * Antes de usarlo, cargar en Configuración del proyecto > Propiedades de la secuencia de comandos:
 *   LIBRE_MAIL      mail de la cuenta de LibreLinkUp
 *   LIBRE_CLAVE     clave de esa cuenta
 * NO escribir el mail ni la clave en este archivo.
 *
 * Funciones para ejecutar a mano:
 *   libreProbar    prueba la conexión y muestra la última lectura. No guarda nada.
 *   libreActivar   crea la hoja GLUCOSA y guarda solo, cada 5 minutos.
 *   libreApagar    deja de guardar. No borra datos.
 * Encender y apagar también se puede desde la app: SENSOR > Recepción de datos.
 */

var LIBRE = {
  HOJA: 'GLUCOSA',
  COLUMNAS: ['Hora sensor', 'mg/dL', 'Tendencia', 'Recibido', 'Origen', 'Nota'],
  CADA_MIN: 5,
  SERVIDOR: 'https://api.libreview.io',
  PRODUCTO: 'llu.android',
  VERSION: '4.16.0',        // Si Abbott exige una mas nueva, se cambia aca.
  JUNTO_MIN: 4,             // En la hoja, una lectura cada 4 min o más (la última, al minuto, va aparte).
  HUECO_MIN: 7,             // Un punto del historial entra solo si no hay otra lectura a menos de 7 min.
  VIEJA_MIN: 15,            // Con una lectura más vieja que esto no se evalúan baja, alta ni flechas.
  FILAS_REVISAR: 600,
  FLECHAS: { 1: '↓', 2: '↘', 3: '→', 4: '↗', 5: '↑' },
  CODIGOS: { 1: 'baja', 2: 'baja45', 3: 'estable', 4: 'sube45', 5: 'sube' }
};

/* ---------- Funciones para ejecutar a mano ---------- */

function libreProbar() {
  var inicio = Date.now();
  libreProps_().deleteProperty('LIBRE_PAUSA');
  var d = libreTraer_();
  var zona = Session.getScriptTimeZone();
  var texto = ['CONEXION OK'];
  texto.push('Servidor: ' + (libreProps_().getProperty('LIBRE_SERVIDOR') || LIBRE.SERVIDOR));
  if (d.actual) {
    texto.push('Ultima lectura: ' + d.actual.valor + ' mg/dL ' + d.actual.flecha + (d.actual.nota ? ' (' + d.actual.nota + ')' : ''));
    texto.push('Hora del sensor: ' + Utilities.formatDate(d.actual.hora, zona, 'yyyy-MM-dd HH:mm'));
    texto.push('Antiguedad: ' + Math.round((Date.now() - d.actual.hora.getTime()) / 60000) + ' min');
  } else {
    texto.push('La cuenta responde, pero no hay una lectura actual.');
  }
  texto.push('Puntos de historial: ' + d.historial.length);
  texto.push('Tardo: ' + Math.round((Date.now() - inicio) / 100) / 10 + ' s');
  Logger.log(texto.join('\n'));
  return texto.join('\n');
}

function libreActivar() {
  libreEncender_('la planilla');
  Logger.log('ACTIVADO: guarda cada ' + LIBRE.CADA_MIN + ' min en la hoja ' + LIBRE.HOJA + '.');
}

function libreApagar() {
  libreApagar_('la planilla');
  Logger.log('APAGADO. Los datos de la hoja ' + LIBRE.HOJA + ' quedan como estan.');
}

function libreEncender_(quien) {
  var p = libreProps_();
  p.deleteProperty('LIBRE_PAUSA');
  libreGuardarLecturas_(libreTraer_());   // Si la conexion falla, corta aca y no activa nada.
  libreBorrarDisparador_();
  ScriptApp.newTrigger('libreGuardar').timeBased().everyMinutes(LIBRE.CADA_MIN).create();
  p.deleteProperty('LIBRE_ERROR');
  p.setProperty('LIBRE_CONSULTA', String(Date.now()));
  p.setProperty('LIBRE_ACTIVO', JSON.stringify({ si: true, por: quien, t: Date.now() }));
}

function libreApagar_(quien) {
  libreBorrarDisparador_();
  libreProps_().setProperty('LIBRE_ACTIVO', JSON.stringify({ si: false, por: quien, t: Date.now() }));
}

/* ---------- Lo que corre solo cada 5 minutos ---------- */

/** Lo llama el temporizador. No cambiarle el nombre. */
function libreGuardar() { return librePasada_(45000); }

/** Una vuelta completa: consulta a Abbott, guarda y revisa las alarmas. minMs: no repetir si hubo otra hace menos. */
function librePasada_(minMs) {
  var p = libreProps_(), nuevas = 0;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return 0;
  try {
    if (Date.now() - Number(p.getProperty('LIBRE_CONSULTA') || 0) < minMs) return 0;
    p.setProperty('LIBRE_CONSULTA', String(Date.now()));
  } finally { lock.releaseLock(); }

  var pausa = p.getProperty('LIBRE_PAUSA');
  if (!(pausa && (pausa === 'SI' || Date.now() < Number(pausa)))) {
    try {
      nuevas = libreGuardarLecturas_(libreTraer_());
      p.deleteProperty('LIBRE_ERROR');
    } catch (e) {
      p.setProperty('LIBRE_ERROR', JSON.stringify({ t: Date.now(), msg: String(e.message || e).slice(0, 300) }));
      Logger.log('SENSOR: ' + e.message);
    }
  }
  // Aunque la consulta falle, se revisan las alarmas: ahi se detecta que faltan datos.
  try { glucosaVigilar_(); } catch (e2) { Logger.log('ALARMAS: ' + e2.message); }
  return nuevas;
}

function libreGuardarLecturas_(d) {
  var p = libreProps_();
  var ult = d.actual;
  d.historial.forEach(function (x) { if (!ult || x.hora > ult.hora) ult = x; });
  var previa = glucosaUltima_();
  if (ult && (!previa || ult.hora.getTime() > previa.t)) {
    p.setProperty('LIBRE_ULTIMA', JSON.stringify({ t: ult.hora.getTime(), v: ult.valor, tr: ult.codigo, nota: ult.nota }));
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return 0;
  try {
    var hoja = libreHoja_();
    var horas = libreHorasGuardadas_(hoja);
    var nuevas = [];
    var cerca = function (ms, min) {
      return horas.some(function (h) { return Math.abs(h - ms) < min * 60000; });
    };
    if (d.actual && !cerca(d.actual.hora.getTime(), LIBRE.JUNTO_MIN)) {
      nuevas.push(libreFila_(d.actual, 'actual'));
      horas.push(d.actual.hora.getTime());
    }
    d.historial.forEach(function (x) {
      if (cerca(x.hora.getTime(), LIBRE.HUECO_MIN)) return;
      nuevas.push(libreFila_(x, 'historial'));
      horas.push(x.hora.getTime());
    });
    if (!nuevas.length) return 0;
    nuevas.sort(function (a, b) { return a[0].getTime() - b[0].getTime(); });
    hoja.getRange(hoja.getLastRow() + 1, 1, nuevas.length, LIBRE.COLUMNAS.length).setValues(nuevas);
    SpreadsheetApp.flush();
    return nuevas.length;
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Para la app: pestaña SENSOR, registros y DATOS ---------- */

function glucosaUltima_() {
  try { return JSON.parse(libreProps_().getProperty('LIBRE_ULTIMA') || 'null'); } catch (e) { return null; }
}

/** GET accion=glucosa&horas=24[&fresco=1]  o  &dias=400  o  &desde=ms (para DATOS) */
function glucosaApi_(q) {
  var p = libreProps_(), act = null, err = null;
  try { act = JSON.parse(p.getProperty('LIBRE_ACTIVO') || 'null'); } catch (e) { }
  var activo = !!(act && act.si);
  if (activo && q.fresco === '1') librePasada_(55000);
  try { err = JSON.parse(p.getProperty('LIBRE_ERROR') || 'null'); } catch (e2) { }
  var dias = Math.min(parseInt(q.dias, 10) || 0, 400);
  var horas = dias ? dias * 24 : Math.min(Math.max(parseInt(q.horas, 10) || 24, 1), 72);
  var desde = Number(q.desde) || 0, hist = null; // Versión 24: solo lo nuevo desde esa hora
  if (desde > 0) horas = Math.min(Math.max(Math.ceil((Date.now() - desde) / 3600000), 1), 400 * 24);
  try { hist = JSON.parse(p.getProperty('LIBRE_HIST') || 'null'); } catch (e3) { }
  var avisos = []; // Versión 25: la app de MIDOSIS pide también los avisos de los registros
  if (q.avisos && typeof avisosDesde_ === 'function') avisos = avisosDesde_(q.avisos);
  return { ok: true, glu: 1, avisos: avisos, version: 27, hist: hist, ahora: Date.now(), activo: activo, por: act ? act.por : '', desde: act ? act.t : 0,
           configurado: !!(p.getProperty('LIBRE_MAIL') && p.getProperty('LIBRE_CLAVE')),
           consulta: Number(p.getProperty('LIBRE_CONSULTA') || 0), error: err, ultima: glucosaUltima_(), lecturas: glucosaLeer_(horas) };
}

/** [[hora en ms, mg/dL], ...] en orden. */
function glucosaLeer_(horas) {
  var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LIBRE.HOJA);
  if (!hoja || hoja.getLastRow() < 2) return [];
  var ult = hoja.getLastRow(), desde = Math.max(2, ult - horas * 16 - 60), corte = Date.now() - horas * 3600000;
  return hoja.getRange(desde, 1, ult - desde + 1, 2).getValues()
    .filter(function (f) { return f[0] instanceof Date && f[0].getTime() >= corte && Number(f[1]) > 0; })
    .map(function (f) { return [f[0].getTime(), Number(f[1])]; })
    .sort(function (a, b) { return a[0] - b[0]; });
}

/** POST accion=recepcion {activar, por}: encender o apagar desde la app. */
function glucosaRecepcion_(d) {
  var por = String(d.por || '').replace(/[<>]/g, '').trim().slice(0, 30) || 'la app';
  if (d.activar === false) { libreApagar_(por); return glucosaApi_({ horas: 24 }); }
  try { libreEncender_(por); } catch (e) { return { ok: false, error: 'libre', msg: String(e.message || e).slice(0, 300) }; }
  return glucosaApi_({ horas: 24 });
}

/* ---------- Versión 24: historial de antes (lo que estaba en los archivos de Drive) ---------- */

/** POST accion=glucosaHistorial {lecturas:[[hora ms, mg/dL], ...], nombre, ultima, por}. Se puede repetir: no duplica. */
function glucosaHistorial_(d) {
  var l = d.lecturas;
  if (!Array.isArray(l) || !l.length || l.length > 5000) return { ok: false, error: 'lecturas' };
  var max = Date.now() + 10 * 60000, min = new Date(2015, 0, 1).getTime();
  for (var i = 0; i < l.length; i++) {
    var x = l[i];
    if (!Array.isArray(x) || typeof x[0] !== 'number' || typeof x[1] !== 'number' || !(x[0] > min && x[0] < max) || !(x[1] >= 20 && x[1] <= 600)) return { ok: false, error: 'lecturas' };
  }
  l = l.slice().sort(function (a, b) { return a[0] - b[0]; });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { ok: false, error: 'ocupada' };
  try {
    var hoja = libreHoja_(), n = hoja.getLastRow(), nuevas = [], j = 0, sep = LIBRE.JUNTO_MIN * 60000;
    var ya = n < 2 ? [] : hoja.getRange(2, 1, n - 1, 1).getValues().map(function (f) { return f[0] instanceof Date ? f[0].getTime() : NaN; })
      .filter(function (t) { return !isNaN(t); }).sort(function (a, b) { return a - b; });
    var previa = -Infinity;
    l.forEach(function (x) {
      while (j < ya.length && ya[j] < x[0] - sep) j++;
      if ((j < ya.length && ya[j] < x[0] + sep) || x[0] - previa < sep) return;
      previa = x[0];
      nuevas.push([new Date(x[0]), Math.round(x[1]), '', new Date(), 'archivo', '']);
    });
    if (nuevas.length) {
      hoja.getRange(n + 1, 1, nuevas.length, LIBRE.COLUMNAS.length).setValues(nuevas);
      // Las de antes van arriba: las lecturas del día se buscan al final de la hoja
      hoja.getRange(2, 1, n - 1 + nuevas.length, LIBRE.COLUMNAS.length).sort(1);
      SpreadsheetApp.flush();
    }
    if (d.ultima) libreProps_().setProperty('LIBRE_HIST', JSON.stringify({ t: Date.now(), nombre: String(d.nombre || '').replace(/[<>]/g, '').slice(0, 80), por: String(d.por || '').replace(/[<>]/g, '').slice(0, 30) }));
    return { ok: true, nuevas: nuevas.length };
  } finally { lock.releaseLock(); }
}

/* ---------- Alarmas de glucosa: cada celular con sus valores (hoja Avisos, columna Alarmas) ---------- */

/** Valores permitidos. La de baja no se puede apagar. 0 = apagada. Igual que en la app. */
function glucosaPrefs_(a) {
  a = a || {};
  var n = function (v, min, max, def) { v = Number(v); return isFinite(v) && Math.floor(v) === v && v >= min && v <= max ? v : def; };
  return { baja: n(a.baja, 70, 100, 70), alta: a.alta === 0 ? 0 : n(a.alta, 150, 400, 250), bajando: a.bajando === 0 ? 0 : 1,
           subiendo: a.subiendo === 1 ? 1 : 0, sinDatos: a.sinDatos === 0 ? 0 : n(a.sinDatos, 15, 120, 30) };
}

function glucosaGuardarAlarmas_(token, a) {
  var h = hojaAvisos_(), n = h.getLastRow();
  if (n < 2) return { ok: false, error: 'sin-celular' };
  var filas = h.getRange(2, 2, n - 1, 1).getValues();
  for (var i = 0; i < filas.length; i++) {
    if (String(filas[i][0]) === String(token)) { h.getRange(i + 2, 6).setValue(JSON.stringify(glucosaPrefs_(a))); return { ok: true }; }
  }
  return { ok: false, error: 'sin-celular' };
}

/**
 * Qué alarmas corresponden ahora. La misma cuenta está en la app (gluEvaluar): si se cambia una, cambiar la otra.
 * p: preferencias · l: última lectura {t, v, tr, nota} · e: cuándo sonó cada una · hipo: hay una HIPO con los 15 minutos corriendo
 */
function glucosaEvaluar_(p, l, e, ahora, hipo) {
  var MIN = 60000, out = [];
  if (!l) return out;
  var edad = ahora - l.t;
  var toca = function (k, cada) { if (ahora - (e[k] || 0) < cada * MIN - 30000) return; e[k] = ahora; out.push(k); };
  if (p.sinDatos && edad >= p.sinDatos * MIN) { if (edad < 12 * 60 * MIN) toca('sinDatos', 120); }
  else e.sinDatos = 0;
  if (edad > 15 * MIN) return out;
  var baja = l.v < p.baja || l.nota === 'LO';
  if (baja) { if (!hipo || l.v < 55 || l.nota === 'LO') toca('baja', 15); }
  else if (l.v >= p.baja + 5) e.baja = 0;
  if (p.alta && (l.v > p.alta || l.nota === 'HI')) toca('alta', 60);
  else if (!p.alta || l.v <= p.alta - 10) e.alta = 0;
  if (p.bajando && l.tr === 'baja' && !baja) toca('bajando', 30);
  if (p.subiendo && l.tr === 'sube' && out.indexOf('alta') < 0) toca('subiendo', 30);
  return out;
}

function glucosaTexto_(k, l, p, principal, ahora) {
  var f = { baja: '↓', baja45: '↘', estable: '→', sube45: '↗', sube: '↑' }[l.tr] || '';
  var v = l.nota === 'LO' ? 'LO (muy baja)' : (l.nota === 'HI' ? 'HI (muy alta)' : String(l.v));
  var min = Math.max(0, Math.round((ahora - l.t) / 60000));
  var cuando = ' · sensor, ' + hhmm_(l.t) + ' (hace ' + min + ' min)';
  if (k === 'sinDatos') return { titulo: 'SIN DATOS del sensor', cuerpo: 'La última lectura fue ' + v + ' a las ' + hhmm_(l.t) + ', hace ' + min + ' min. Las alarmas de MIDOSIS no funcionan hasta que vuelva.' + (principal ? ' Revisá la app del sensor y medí con el dedo si hace falta.' : '') };
  if (k === 'baja') return { titulo: 'BAJA · ' + v + ' ' + f, cuerpo: 'Glucosa menor a ' + p.baja + cuando + '.' + (principal ? ' Abrí MIDOSIS: empezar HIPO o medir con el dedo.' : '') };
  if (k === 'alta') return { titulo: 'ALTA · ' + v + ' ' + f, cuerpo: 'Glucosa mayor a ' + p.alta + cuando + '.' };
  if (k === 'bajando') return { titulo: 'BAJANDO RÁPIDO · ' + v + ' ↓', cuerpo: 'La flecha del sensor baja rápido' + cuando + '.' };
  return { titulo: 'SUBIENDO RÁPIDO · ' + v + ' ↑', cuerpo: 'La flecha del sensor sube rápido' + cuando + '.' };
}

function glucosaVigilar_() {
  if (typeof firebaseListo_ !== 'function' || !firebaseListo_()) return 0;
  var l = glucosaUltima_();
  if (!l) return 0;
  var h = hojaAvisos_(), n = h.getLastRow();
  if (n < 2) return 0;
  var filas = h.getRange(2, 1, n - 1, 6).getValues();
  var ahora = Date.now(), envios = [], estados = {};
  var hipo = pendientes_().some(function (x) { return x.fin > ahora; });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return 0;
  try {
    var prev = {};
    try { prev = JSON.parse(libreProps_().getProperty('LIBRE_AVISADO') || '{}') || {}; } catch (e) { }
    filas.forEach(function (f) {
      var token = String(f[1] || '');
      if (!tokenValido_(token)) return;
      var a = null;
      try { a = JSON.parse(f[5] || 'null'); } catch (e2) { }
      var p = glucosaPrefs_(a), id = token.slice(-12), est = prev[id] || {};
      glucosaEvaluar_(p, l, est, ahora, hipo).forEach(function (k) {
        envios.push({ token: token, k: k, t: glucosaTexto_(k, l, p, String(f[4]) === 'principal', ahora) });
      });
      estados[id] = est;
    });
    libreProps_().setProperty('LIBRE_AVISADO', JSON.stringify(estados));
  } finally { lock.releaseLock(); }
  envios.forEach(function (x) {
    try {
      enviarFcm_([x.token], { titulo: x.t.titulo, cuerpo: x.t.cuerpo, tipo: 'glu', sub: x.k, hipo: '0', tag: 'midosis-glu-' + x.k, v: l.v, t: l.t }, true);
    } catch (e3) { Logger.log('AVISO: ' + e3.message); }
  });
  return envios.length;
}

/* ---------- Conexion con LibreLinkUp ---------- */

function libreTraer_() {
  var r = librePedir_('/llu/connections');
  var lista = r.data || [];
  if (!lista.length) {
    throw new Error('La cuenta entra, pero no sigue a nadie. Falta invitarla desde el celular de Juane y aceptar en LibreLinkUp.');
  }
  var elegido = libreProps_().getProperty('LIBRE_PACIENTE');
  var c = null;
  if (elegido) {
    c = lista.filter(function (x) { return x.patientId === elegido; })[0];
    if (!c) throw new Error('LIBRE_PACIENTE no coincide con ninguna persona seguida por esta cuenta.');
  } else if (lista.length === 1) {
    c = lista[0];
  } else {
    throw new Error('La cuenta sigue a varias personas. Cargar LIBRE_PACIENTE con uno de estos: ' +
      lista.map(function (x) { return x.firstName + ' = ' + x.patientId; }).join(' | '));
  }
  var g = librePedir_('/llu/connections/' + encodeURIComponent(c.patientId) + '/graph').data || {};
  var medida = (g.connection && g.connection.glucoseMeasurement) || c.glucoseMeasurement;
  return {
    actual: librePunto_(medida),
    historial: (g.graphData || []).map(librePunto_).filter(function (p) { return p; })
  };
}

function librePedir_(ruta) {
  var p = libreProps_();
  if (!p.getProperty('LIBRE_TOKEN') || Date.now() > Number(p.getProperty('LIBRE_VENCE') || 0)) libreEntrar_();
  var r = libreHttp_('get', ruta, null, true);
  if (r.codigo === 401) {            // Sesion vencida: se entra de nuevo una sola vez.
    libreEntrar_();
    r = libreHttp_('get', ruta, null, true);
  }
  libreRevisar_(r);
  if (r.json.status !== 0) throw new Error('Respuesta inesperada de Abbott (estado ' + r.json.status + ').');
  return r.json;
}

function libreEntrar_() {
  var p = libreProps_();
  var mail = p.getProperty('LIBRE_MAIL'), clave = p.getProperty('LIBRE_CLAVE');
  if (!mail || !clave) throw new Error('Faltan LIBRE_MAIL y LIBRE_CLAVE en las Propiedades del script.');
  p.deleteProperty('LIBRE_TOKEN');

  for (var i = 0; i < 3; i++) {
    var r = libreHttp_('post', '/llu/auth/login', { email: mail.trim(), password: clave }, false);
    if (r.codigo !== 401) libreRevisar_(r);
    var j = r.json || {}, d = j.data || {};

    if (d.redirect && d.region) {    // La cuenta vive en otra region (Uruguay seria "la").
      if (!/^[a-z0-9]{2,5}$/i.test(d.region)) throw new Error('Region desconocida: ' + d.region);
      p.setProperty('LIBRE_SERVIDOR', 'https://api-' + d.region.toLowerCase() + '.libreview.io');
      continue;
    }
    if (d.message === 'locked') {
      librePausar_(60);
      throw new Error('Abbott bloqueo la cuenta por muchos intentos. Esperar una hora y volver a probar.');
    }
    if (r.codigo === 401 || j.status === 2) {
      p.setProperty('LIBRE_PAUSA', 'SI');   // No insistir: otro intento mal puede bloquear la cuenta.
      throw new Error('Mail o clave incorrectos. Corregir las Propiedades y ejecutar libreProbar.');
    }
    if (d.step) {
      p.setProperty('LIBRE_PAUSA', 'SI');
      throw new Error('Abbott pide aceptar algo (' + (d.step.type || 'terminos') + '). Abrir LibreLinkUp con esta cuenta, aceptar, y ejecutar libreProbar.');
    }
    var t = d.authTicket;
    if (!t || !t.token || !d.user || !d.user.id) throw new Error('Abbott respondio, pero sin sesion (estado ' + j.status + ').');

    var ahora = Date.now();
    var vence = Number(t.expires) * 1000;
    if (!(vence > ahora)) vence = ahora + 24 * 3600000;
    p.setProperties({
      LIBRE_TOKEN: t.token,
      LIBRE_CUENTA: libreSha256_(d.user.id),
      LIBRE_VENCE: String(Math.min(vence, ahora + 30 * 24 * 3600000))
    });
    return;
  }
  throw new Error('Abbott redirige de una region a otra sin terminar.');
}

function libreHttp_(metodo, ruta, cuerpo, conSesion) {
  var p = libreProps_();
  var h = { product: LIBRE.PRODUCTO, version: LIBRE.VERSION, accept: 'application/json', 'cache-control': 'no-cache' };
  if (conSesion) {
    h.Authorization = 'Bearer ' + p.getProperty('LIBRE_TOKEN');
    h['Account-Id'] = p.getProperty('LIBRE_CUENTA');
  }
  var o = { method: metodo, headers: h, muteHttpExceptions: true };
  if (cuerpo) { o.contentType = 'application/json'; o.payload = JSON.stringify(cuerpo); }
  var r = UrlFetchApp.fetch((p.getProperty('LIBRE_SERVIDOR') || LIBRE.SERVIDOR) + ruta, o);
  var json = null;
  try { json = JSON.parse(r.getContentText()); } catch (e) { json = null; }
  return { codigo: r.getResponseCode(), json: json };
}

function libreRevisar_(r) {
  if (r.codigo === 429 || r.codigo === 430) {
    librePausar_(30);
    throw new Error('Abbott pide ir mas despacio (' + r.codigo + '). Pausa de 30 min.');
  }
  if (r.codigo === 403 && r.json) {
    throw new Error('Abbott rechazo el pedido (403, estado ' + r.json.status + '). Puede ser que pida una VERSION mas nueva.');
  }
  if (!r.json) throw new Error('Abbott no respondio datos (' + r.codigo + '). Si es 403, puede estar bloqueando a los servidores de Google.');
  if (r.codigo < 200 || r.codigo >= 300) throw new Error('Error de Abbott: ' + r.codigo);
}

/* ---------- Ayudas ---------- */

function librePunto_(m) {
  if (!m) return null;
  var hora = libreHoraUtc_(m.FactoryTimestamp), valor = Number(m.ValueInMgPerDl);
  if (!hora || !(valor >= 20 && valor <= 600)) return null;
  if (hora.getTime() > Date.now() + 5 * 60000) return null;
  return { hora: hora, valor: Math.round(valor), flecha: LIBRE.FLECHAS[m.TrendArrow] || '', codigo: LIBRE.CODIGOS[m.TrendArrow] || '', nota: m.isLow ? 'LO' : (m.isHigh ? 'HI' : '') };
}

// FactoryTimestamp viene en hora universal: "12/15/2026 10:46:00 AM".
function libreHoraUtc_(t) {
  var x = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2})(?: (AM|PM))?$/i.exec(String(t || '').trim());
  if (!x) return null;
  var h = Number(x[4]);
  if (x[7]) h = (h % 12) + (x[7].toUpperCase() === 'PM' ? 12 : 0);
  return new Date(Date.UTC(Number(x[3]), Number(x[1]) - 1, Number(x[2]), h, Number(x[5]), Number(x[6])));
}

function libreFila_(p, origen) { return [p.hora, p.valor, p.flecha, new Date(), origen, p.nota]; }

function libreHoja_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(LIBRE.HOJA);
  if (!h) {
    h = ss.insertSheet(LIBRE.HOJA);
    h.getRange(1, 1, 1, LIBRE.COLUMNAS.length).setValues([LIBRE.COLUMNAS]);
    h.setFrozenRows(1);
    h.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
    h.getRange('D:D').setNumberFormat('yyyy-mm-dd hh:mm');
  }
  return h;
}

function libreHorasGuardadas_(hoja) {
  var ult = hoja.getLastRow();
  if (ult < 2) return [];
  var desde = Math.max(2, ult - LIBRE.FILAS_REVISAR + 1);
  return hoja.getRange(desde, 1, ult - desde + 1, 1).getValues()
    .map(function (f) { return f[0] instanceof Date ? f[0].getTime() : NaN; })
    .filter(function (t) { return !isNaN(t); });
}

function libreBorrarDisparador_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'libreGuardar') ScriptApp.deleteTrigger(t);
  });
}

function librePausar_(min) { libreProps_().setProperty('LIBRE_PAUSA', String(Date.now() + min * 60000)); }
function libreProps_() { return PropertiesService.getScriptProperties(); }
function libreSha256_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
