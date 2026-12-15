'use strict'

/*
 * Prueba de la actualización múltiple de tarifas (controllers/sm/tarifas_actualizacion.js) con los
 * controladores reales contra la BD local. Todo va en una transacción que se deshace al terminar
 * (entorno de test/fabricacion): la BD queda como estaba, y se comprueba con recuentos y sumas de control.
 *
 *   node backend/test/tarifas_actualizacion/run.js
 *
 * Requiere los scripts sql/sqlTarifasActualizacion 01-04 aplicados.
 */

const path = require('path');
const stream = require('stream');
const E = require('../fabricacion/lib/entorno');
const JSZip = require(path.join(E.BACKEND, 'node_modules', 'jszip'));
const Excel = require(path.join(E.BACKEND, 'node_modules', 'exceljs'));

let fallos = 0;
function ok(condicion, texto) {
  console.log((condicion ? '  OK    ' : '  FALLO ') + texto);
  if (!condicion) fallos++;
}

const FOTO = `
  select (select count(*) from SOL_TARIFAS_SIMULATE) t, (select count(*) from SOL_TARIFAS_SIMULATE_LINES) l,
         (select count(*) from SOL_TARIFAS_SIMULATE_TABLE) tb,
         (select checksum_agg(binary_checksum(*)) from SOL_TARIFAS_SIMULATE_TABLE) ck_mapa,
         (select checksum_agg(binary_checksum(idrow, mapa_fecha, preciom2, criterio, preciomontaje)) from SOL_TARIFAS_SIMULATE) ck_cab,
         (select checksum_agg(binary_checksum(id, precio)) from SOL_TARIFAS_SIMULATE_LINES) ck_lin,
         (select count(*) from SOL_TARIFAS_ACT) act, (select count(*) from SOL_TARIFAS_TEJIDO_EQUIV) equiv`;

/* Respuesta de express que guarda lo que se escribe (para el ZIP, que va por pipe) */
function respuestaStream() {
  const s = new stream.PassThrough();
  const trozos = [];
  s.on('data', c => trozos.push(c));
  s._status = 200; s._headers = {};
  s.status = function (c) { this._status = c; return this; };
  s.setHeader = function (k, v) { this._headers[String(k).toLowerCase()] = v; };
  s.send = function (d) { this._data = d; this.end(); return this; };
  s.headersSent = false;
  s.terminado = new Promise(r => s.on('end', () => r(Buffer.concat(trozos))));
  s.resume();
  return s;
}

async function main() {
  const bd = await E.conectar({});
  console.log('BD: ' + bd);
  const C = E.controlador('sm/tarifas_actualizacion');
  /* El token solo trae el email: se usa el de un usuario interno cualquiera */
  const interno = (await E.filas(`select top 1 IDROW as idrow, EMAIL as email from USERS
                                  where isnull(EMAIL, '') <> '' order by IDROW`))[0];
  const usuario = { email: interno.email };

  const antes = (await E.filas(FOTO))[0];

  await E.enTransaccion(async () => {
    /* Equivalencias de prueba (el Excel real aún no está) */
    await E.q(`delete from SOL_TARIFAS_TEJIDO_EQUIV where tejido in (10, 71, 252)`);
    await E.q(`insert into SOL_TARIFAS_TEJIDO_EQUIV (tejido, nombre_antiguo, nombre_maestro)
               values (10, 'HELIOS 5%', 'HELIOS 5'), (71, 'IBIZA 380', 'IBIZA 380'), (252, 'HONEYCOMB', 'HONEYCOMB OPACO')`);
    const ids = [5159, 2129, 2603, 3008, 2991, 1452, 2588, 1226, 5061];

    console.log('Validar');
    /* Actualización por lista: resolver solo dice qué idrow existen, sin repetidos */
    let r = await E.llamar(C.resolver, { body: { idrows: ['x'] }, user: usuario });
    ok(r.status === 400, 'resolver sin idrow válidos → 400');
    r = await E.llamar(C.resolver, { body: { idrows: [ids[0], ids[0], 999999999, ids[1]] }, user: usuario });
    ok(r.status === 200 && r.data.tarifas.length === 2 && r.data.tarifas.every(t => t.nombre !== undefined && t.tipoproducto !== undefined),
      'resolver: 2 encontradas (repetida una vez, 999999999 no existe): ' + (r.data.tarifas || []).map(t => t.idrow));

    r = await E.llamar(C.validar, { body: { idrows: [] }, user: usuario });
    ok(r.status === 400, 'sin tarifas → 400');
    r = await E.llamar(C.validar, { body: { idrows: ids.concat([5159, 'x']) }, user: usuario });
    ok(r.status === 200 && r.data.tarifas.length === ids.length, 'una fila por tarifa, sin repetidas ni basura (' + (r.data.tarifas || []).length + ')');
    const excl = r.data.tarifas.filter(t => t.excluida).map(t => t.idrow).sort();
    ok(JSON.stringify(excl) === JSON.stringify([2588, 2991]), 'excluidas 2588 (criterio 0) y 2991 (criterio 240): ' + excl);
    const minuto = (await E.filas(`select valor from SOL_TEJIDOS_PARAMETROS where clave = 'PRECIO_MINUTO_MONTAJE'`))[0].valor;
    ok(Number(r.data.precio_minuto_montaje) === Number(minuto), 'precio minuto de montaje del maestro (' + minuto + ')');
    ok(r.data.lineas.length > 0 && r.data.lineas.every(l => excl.indexOf(l.idrow) === -1), 'vista previa de líneas solo de las que se actualizan (' + r.data.lineas.length + ')');
    const t2129 = r.data.tarifas.find(t => t.idrow === 2129);
    ok(t2129 && /sin fecha/.test(t2129.avisos || ''), 'aviso de mapa sin fecha en 2129');

    console.log('Crear');
    /* sqlTarifasControl: 1226 firmada antes del lote (la actualización cambia su criterio: pierde la firma) */
    await E.q(`update SOL_TARIFAS_SIMULATE set firma_fecha = getdate(), firma_usuario = @u where idrow = 1226`, { u: interno.idrow });
    r = await E.llamar(C.crear, { body: { nombre: 'ab', idrows: ids }, user: usuario });
    ok(r.status === 400, 'nombre corto → 400: ' + (r.data && r.data.message));
    r = await E.llamar(C.crear, { body: { nombre: 'Prueba backend: 10/12', idrows: ids }, user: usuario });
    ok(r.status === 200 && r.data.act_id > 0, 'creada (act_id ' + (r.data && r.data.act_id) + ')');
    const actId = r.data.act_id;
    const guardado = await E.valor(`select usuario from SOL_TARIFAS_ACT where id = ${Number(actId)}`);
    ok(guardado === interno.idrow, 'guarda el usuario del token (por su email)');

    /* Se procesa en segundo plano: esperar a que termine */
    let est;
    const t0 = Date.now();
    do {
      await new Promise(res => setTimeout(res, 300));
      est = await E.llamar(C.estado, { params: { id: actId }, user: usuario });
    } while ((est.data.actualizacion.en_proceso || est.data.actualizacion.pendientes > 0) && Date.now() - t0 < 120000);
    const a = est.data.actualizacion;
    console.log(`  (proceso: ${Date.now() - t0} ms)`);
    ok(a.estado === 'TERMINADA', 'estado TERMINADA: ' + a.estado);
    ok(a.actualizadas === 7 && a.excluidas === 2 && a.errores === 0, `7 actualizadas, 2 excluidas, 0 errores: ${a.actualizadas}/${a.excluidas}/${a.errores}`);
    /* sqlTarifasControl: fecha, usuario y lote en las tarifas procesadas, nada en las excluidas */
    const ctl = await E.filas(`select idrow, act_fecha, act_usuario, act_id, firma_fecha from SOL_TARIFAS_SIMULATE where idrow in (${ids.join(',')})`);
    const conAct = ctl.filter(t => t.act_id === actId && t.act_fecha && t.act_usuario === interno.idrow).map(t => t.idrow);
    ok(conAct.length === 7 && conAct.indexOf(2588) === -1 && conAct.indexOf(2991) === -1, 'control: 7 tarifas con fecha, usuario y lote de la actualización');
    const logAct = await E.valor(`select count(*) from SOL_TARIFAS_SIMULATE_LOG where act_id = @a and evento = 'ACTUALIZACION MULTIPLE' and usuario = @u`, { a: actId, u: interno.idrow });
    ok(logAct === 7, 'control: 7 eventos ACTUALIZACION MULTIPLE en el registro');
    /* sqlTarifasControl/02: la actualización múltiple no apunta el detalle de cada precio */
    const detalle = await E.valor(`select count(*) from SOL_TARIFAS_SIMULATE_LOG
                                   where evento in ('CAMBIO TARIFA', 'ARTICULO AÑADIDO', 'ARTICULO QUITADO', 'CAMBIO ARTICULO', 'CAMBIO MANO DE OBRA')`);
    ok(detalle === 0, 'control: sin detalle de cambios en el registro (solo la línea resumen)');
    ok(!ctl.find(t => t.idrow === 1226).firma_fecha, 'control: 1226 pierde la firma al actualizarse');
    r = await E.llamar(C.crear, { body: { nombre: 'Prueba backend: 10/12', idrows: ids }, user: usuario });
    ok(r.status === 400 && /nombre/.test(r.data.message), 'nombre repetido → 400');

    console.log('Historial y detalle');
    r = await E.llamar(C.historial, { params: { idrow: 2991 }, user: usuario });
    ok(r.data.some(h => h.act_id === actId && h.estado === 'EXCLUIDA' && /240/.test(h.motivo)), 'historial de una excluida con su motivo');
    r = await E.llamar(C.detalle, { params: { id: actId, idrow: 1226 }, user: usuario });
    ok(r.status === 200 && r.data.antigua.length === 28 && r.data.nueva.length === 28, 'detalle 1226: 28 filas antigua y nueva');
    ok(r.data.columnas.length === 29 && r.data.columnas[0].ancho === 0.4 && r.data.columnas[28].ancho === 6, 'columnas 0,40 a 6,00 m');
    ok(r.data.tarifa.criterio_ant === 250 && r.data.tarifa.criterio_nuevo === 320, 'criterio 250 → 320 copiado del maestro');
    ok(r.data.lineas.length === r.data.tarifa.lineas_cambiadas && r.data.lineas.length > 0, 'artículos cambiados: ' + r.data.lineas.length);
    r = await E.llamar(C.detalle, { params: { id: actId, idrow: 3008 }, user: usuario });
    ok(r.data.antigua.length === 0 && r.data.nueva.length === 28, 'tarifa sin mapa previo: solo nueva');
    r = await E.llamar(C.detalle, { params: { id: actId, idrow: 1452 }, user: usuario });
    ok(r.data.columnas.length === 59 && r.data.nueva.length === 1, 'línea blanca: 59 columnas (hasta 12 m) y una fila');

    console.log('ZIP');
    const res = respuestaStream();
    await C.zip({ params: { id: actId }, user: usuario }, res);
    const buf = await res.terminado;
    const zip = await JSZip.loadAsync(buf);
    const nombres = Object.keys(zip.files).sort();
    const raiz = 'Prueba backend 10 12/';
    ok(nombres[0] === raiz, 'carpeta principal con el nombre limpio: ' + nombres[0]);
    const carpetas = nombres.filter(n => n !== raiz && n.endsWith('/'));
    const tarifasZip = [...new Set(nombres.filter(n => !n.endsWith('/')).map(n => n.split('/')[1]))];
    ok(tarifasZip.length === 7, '7 subcarpetas (las excluidas no): ' + tarifasZip.length);
    ok(tarifasZip.every(n => / - \d+$/.test(n)), 'subcarpetas «nombre - idrow»');
    const de3008 = nombres.filter(n => / - 3008\//.test(n)).map(n => n.split('/').pop()).sort();
    ok(JSON.stringify(de3008) === JSON.stringify(['Articulos.txt', 'Nueva.xlsx']), 'sin mapa previo: solo Nueva y txt');
    const ruta1226 = nombres.find(n => / - 1226\/Antigua.xlsx$/.test(n));
    const wb = new Excel.Workbook();
    await wb.xlsx.load(await zip.file(ruta1226).async('nodebuffer'));
    const ws = wb.worksheets[0];
    ok(ws.getCell(4, 2).value === 0.4 && ws.getCell(5, 1).value === 0.6, 'Excel: cabecera de anchos y altos reales');
    const txt = await zip.file(nombres.find(n => / - 1226\/Articulos.txt$/.test(n))).async('string');
    ok(/Código Solupyme/.test(txt) && /Criterio: 250 -> 320/.test(txt), 'txt con artículos y criterio');
    console.log('  ---- Articulos.txt de 1226 (principio) ----');
    console.log(txt.replace(/^﻿/, '').split('\r\n').slice(0, 16).map(l => '  | ' + l).join('\n'));
    void carpetas;
  });

  const despues = (await E.filas(FOTO))[0];
  ok(JSON.stringify(antes) === JSON.stringify(despues), 'BD igual que antes: ' + JSON.stringify(despues));

  await E.cerrar();
  console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo OK');
  process.exit(fallos ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
