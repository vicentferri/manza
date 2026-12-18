'use strict'

/*
 * Prueba de la actualización múltiple de tarifas (controllers/sm/tarifas_actualizacion.js) con los
 * controladores reales contra la BD local. Todo va en una transacción que se deshace al terminar
 * (entorno de test/fabricacion): la BD queda como estaba, y se comprueba con recuentos y sumas de control.
 *
 *   node backend/test/tarifas_actualizacion/run.js
 *
 * Requiere los scripts sql/sqlTarifasActualizacion 01-04 y 07 aplicados.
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
    /* 3008 es la «tarifa sin mapa previo» de la prueba: desde que la BD local se copió de PROD tiene mapa,
       así que se le quita aquí (dentro de la transacción). El detalle del registro se cuenta antes del lote */
    await E.q(`delete from SOL_TARIFAS_SIMULATE_TABLE where idrow = 3008`);
    const detalleAntes = await E.valor(`select count(*) from SOL_TARIFAS_SIMULATE_LOG
                                        where evento in ('CAMBIO TARIFA', 'ARTICULO AÑADIDO', 'ARTICULO QUITADO', 'CAMBIO ARTICULO', 'CAMBIO MANO DE OBRA')`);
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
    ok(a.actualizadas + a.sin_cambios === 7 && a.excluidas === 2 && a.errores === 0,
      `7 actualizadas o sin cambios, 2 excluidas, 0 errores: ${a.actualizadas}+${a.sin_cambios}/${a.excluidas}/${a.errores}`);
    /* sqlTarifasControl: fecha, usuario y lote en las tarifas procesadas, nada en las excluidas */
    const ctl = await E.filas(`select idrow, act_fecha, act_usuario, act_id, firma_fecha from SOL_TARIFAS_SIMULATE where idrow in (${ids.join(',')})`);
    const conAct = ctl.filter(t => t.act_id === actId && t.act_fecha && t.act_usuario === interno.idrow).map(t => t.idrow);
    ok(conAct.length === 7 && conAct.indexOf(2588) === -1 && conAct.indexOf(2991) === -1, 'control: 7 tarifas con fecha, usuario y lote de la actualización');
    const logAct = await E.valor(`select count(*) from SOL_TARIFAS_SIMULATE_LOG where act_id = @a and evento = 'ACTUALIZACION MULTIPLE' and usuario = @u`, { a: actId, u: interno.idrow });
    ok(logAct === 7, 'control: 7 eventos ACTUALIZACION MULTIPLE en el registro');
    /* sqlTarifasControl/02: la actualización múltiple no apunta el detalle de cada precio */
    const detalle = await E.valor(`select count(*) from SOL_TARIFAS_SIMULATE_LOG
                                   where evento in ('CAMBIO TARIFA', 'ARTICULO AÑADIDO', 'ARTICULO QUITADO', 'CAMBIO ARTICULO', 'CAMBIO MANO DE OBRA')`);
    ok(detalle === detalleAntes, 'control: sin detalle de cambios en el registro (solo la línea resumen)');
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

    /* ---------- Cambio de artículos (script 07): 2295 contrapeso visto → 2294 oculto ---------- */
    console.log('Cambio de artículos');
    const conVisto = (await E.filas(`select top 2 idrow from SOL_TARIFAS_SIMULATE_LINES where articulo = 2295
                                     and idrow not in (${ids.join(',')}) order by idrow`)).map(f => f.idrow);
    const sinVisto = (await E.filas(`select top 1 s.idrow from SOL_TARIFAS_SIMULATE s where s.tipoproducto = 1
                                     and not exists (select 1 from SOL_TARIFAS_SIMULATE_LINES l where l.idrow = s.idrow and l.articulo in (2294, 2295))
                                     order by s.idrow`))[0].idrow;
    const idsArt = conVisto.concat([sinVisto]);
    r = await E.llamar(C.articulos, { body: { ids: [2295, 2294, 'x', 2295] }, user: usuario });
    ok(r.status === 200 && r.data.length === 2 && r.data.every(a => a.tipocalculo_nombre === 'Metro Lineal' && a.en_tarifas > 0),
      'datos de los artículos elegidos (2, Metro Lineal): ' + (r.data || []).map(a => a.articulo + ' ' + a.tipocalculo_nombre));
    /* Por código de Solupyme: exacto (los ceros cuentan), sin mayúsculas ni espacios de los bordes; admite comas dentro */
    const conComa = await E.valor(`select top 1 COD_SOLUPYME from ARTICULOS where COD_SOLUPYME like '%,%' order by IDROW`);
    const conEspacio = await E.valor(`select top 1 ltrim(rtrim(COD_SOLUPYME)) from ARTICULOS where ltrim(rtrim(COD_SOLUPYME)) like '%[a-z] %' order by IDROW`);
    r = await E.llamar(C.articulos, { body: { codigos: [' 00220 ', '00001', '220', '00220', conComa, conEspacio.toLowerCase(), ''] }, user: usuario });
    const porCodigo = (r.data || []).map(a => a.cod_solupyme.trim());
    ok(r.status === 200 && r.data.length === 4 && r.data[0].articulo === 2294 && r.data[1].articulo === 2295,
      'por código: 00220 y 00001 (2295 y 2294), «220» no, repetido una vez: ' + porCodigo.join(' | '));
    ok(porCodigo.indexOf(conComa.trim()) >= 0 && porCodigo.indexOf(conEspacio) >= 0, 'por código: con coma (' + conComa + ') y con espacio en minúsculas (' + conEspacio + ')');
    const base = { tipo: 'ARTICULOS', idrows: idsArt };
    r = await E.llamar(C.validar, { body: Object.assign({}, base, { quitar: [], anadir: [] }), user: usuario });
    ok(r.status === 400 && /al menos un artículo/.test(r.data.message), 'sin artículos → 400');
    r = await E.llamar(C.validar, { body: Object.assign({}, base, { quitar: [2295], anadir: [2295] }), user: usuario });
    ok(r.status === 400 && /mismo artículo/.test(r.data.message), 'el mismo para quitar y añadir → 400');
    r = await E.llamar(C.validar, { body: Object.assign({}, base, { quitar: [2295], anadir: [2294, 6529], solo_sustituir: true }), user: usuario });
    ok(r.status === 400 && /exactamente un artículo/.test(r.data.message), 'solo sustituir con 2 a añadir → 400');
    r = await E.llamar(C.validar, { body: Object.assign({}, base, { quitar: [999999999], anadir: [2294] }), user: usuario });
    ok(r.status === 400 && /no existe/.test(r.data.message), 'artículo inexistente → 400');
    r = await E.llamar(C.validar, { body: Object.assign({}, base, { quitar: [2295], anadir: [2294], solo_sustituir: true }), user: usuario });
    ok(r.status === 200 && r.data.tarifas.length === 3 && r.data.articulos.length === 2, 'revisión: 3 tarifas y los 2 artículos');
    const cambian = r.data.tarifas.filter(t => !t.excluida && t.quitar === 1 && t.anadir === 1).map(t => t.idrow).sort();
    ok(JSON.stringify(cambian) === JSON.stringify(conVisto.slice().sort()), 'cambian las que tienen el 2295: ' + cambian);
    const sv = r.data.tarifas.find(t => t.idrow === sinVisto);
    ok(sv && !sv.excluida && sv.quitar === 0 && sv.anadir === 0 && /No tiene 2295/.test(sv.avisos), 'la que no lo tiene: nada que hacer, con aviso');
    ok(r.data.lineas.length === 4 && r.data.lineas.filter(l => l.accion === 'A').every(l => l.articulo === 2294),
      'vista previa: 2 líneas quitadas y 2 añadidas');

    r = await E.llamar(C.crear, { body: Object.assign({}, base, { nombre: 'Prueba backend: contrapeso oculto', quitar: [2295], anadir: [2294], solo_sustituir: true }), user: usuario });
    ok(r.status === 200 && r.data.act_id > 0, 'cambio de artículos creado (act_id ' + (r.data && r.data.act_id) + ')');
    const artId = r.data.act_id;
    const t1 = Date.now();
    do {
      await new Promise(res2 => setTimeout(res2, 300));
      est = await E.llamar(C.estado, { params: { id: artId }, user: usuario });
    } while ((est.data.actualizacion.en_proceso || est.data.actualizacion.pendientes > 0) && Date.now() - t1 < 120000);
    const b = est.data.actualizacion;
    ok(b.tipo === 'ARTICULOS' && b.solo_sustituir === true && est.data.articulos.length === 2, 'estado: tipo, «solo sustituir» y artículos');
    ok(b.estado === 'TERMINADA' && b.actualizadas === 2 && b.sin_cambios === 1 && b.errores === 0,
      `2 actualizadas y 1 sin cambios: ${b.actualizadas}/${b.sin_cambios}/${b.excluidas}/${b.errores}`);
    const quedan = await E.filas(`select idrow, articulo from SOL_TARIFAS_SIMULATE_LINES where idrow in (${idsArt.join(',')}) and articulo in (2294, 2295)`);
    ok(quedan.length === 2 && quedan.every(l => l.articulo === 2294 && conVisto.indexOf(l.idrow) >= 0), 'las tarifas tienen ahora el 2294 y no el 2295');
    r = await E.llamar(C.detalle, { params: { id: artId, idrow: conVisto[0] }, user: usuario });
    ok(r.status === 200 && r.data.tarifa.tipo === 'ARTICULOS' && r.data.antigua.length === 28 && r.data.nueva.length === 28, 'detalle: tipo y mapas antiguo y nuevo');
    ok(r.data.lineas.length === 2 && r.data.lineas[0].accion === 'Q' && r.data.lineas[1].accion === 'A' && r.data.lineas[1].precio_nuevo > 0,
      'detalle: línea quitada y añadida con su precio');
    r = await E.llamar(C.detalle, { params: { id: artId, idrow: sinVisto }, user: usuario });
    ok(r.status === 200 && r.data.tarifa.estado === 'SIN CAMBIOS' && r.data.nueva.length === 0, 'sin cambios: el mapa no se ha tocado (no hay mapa nuevo)');
    r = await E.llamar(C.historial, { params: { idrow: conVisto[0] }, user: usuario });
    ok(r.data.some(h => h.act_id === artId && h.tipo === 'ARTICULOS' && h.quitadas === 1 && h.anadidas === 1), 'historial con el tipo y las líneas');
    const res2 = respuestaStream();
    await C.zip({ params: { id: artId }, user: usuario }, res2);
    const zip2 = await JSZip.loadAsync(await res2.terminado);
    const nombres2 = Object.keys(zip2.files).filter(n => !n.endsWith('/'));
    const tarifasZip2 = [...new Set(nombres2.map(n => n.split('/')[1]))];
    ok(tarifasZip2.length === 2, 'ZIP: solo las 2 que cambian (' + tarifasZip2.length + ')');
    const txt2 = await zip2.file(nombres2.find(n => /Articulos.txt$/.test(n))).async('string');
    ok(/Quitado\t00220/.test(txt2) && /Añadido\t00001/.test(txt2), 'Articulos.txt con la línea quitada y la añadida');
    console.log(txt2.replace(/^﻿/, '').split('\r\n').slice(0, 8).map(l => '  | ' + l).join('\n'));
  });

  const despues = (await E.filas(FOTO))[0];
  ok(JSON.stringify(antes) === JSON.stringify(despues), 'BD igual que antes: ' + JSON.stringify(despues));

  await E.cerrar();
  console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo OK');
  process.exit(fallos ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
