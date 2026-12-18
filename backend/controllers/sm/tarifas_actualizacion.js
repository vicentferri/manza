'use strict'

const sql = require('mssql');
const Excel = require('exceljs');
const archiver = require('archiver');

/*
 * Actualización múltiple de tarifas del generador (pantalla routes/herstellen/tarifasimul-search).
 * Scripts: sql/sqlTarifasActualizacion (01 tablas, 02 equivalencias de tejidos, 03 cálculo y
 * validación, 04 crear / actualizar una tarifa / cerrar). Decisiones en su REGISTRO_CAMBIOS.md.
 *
 * Flujo: validar (solo lee) → crear (alta del lote: excluidas y pendientes) → el lote se procesa
 * en segundo plano, una tarifa por llamada a sp_tarifas_act_tarifa (cada una todo o nada) → cerrar.
 * La pantalla consulta el progreso con GET /tarifas_act/:id. El historial y el ZIP salen de las
 * tablas SOL_TARIFAS_ACT*, así que se pueden consultar y descargar siempre.
 *
 * Dos tipos (SOL_TARIFAS_ACT.tipo, script 07): 'PRECIOS' (la de siempre) y 'ARTICULOS' («Cambio de
 * artículos»: quitar unos artículos y añadir otros; con «Solo sustituir», 1 y 1 y solo donde se quita).
 * Llega en el body como tipo, quitar y anadir (listas de idrow de artículo) y solo_sustituir.
 */

/* Rejilla del mapa por tipo de producto del generador: última columna de ancho (c02 = 0,40 m, +0,20) */
const COLUMNA_MAXIMA = { 1: 30, 2: 30, 3: 30, 4: 60, 5: 15, 7: 7 };
const PRODUCTOS = { 1: 'Enrollable', 2: 'Panel japonés', 3: 'Vertical', 4: 'Línea blanca', 5: 'Noche y día', 7: 'HoneyComb' };

/* Lotes que se están procesando en este proceso de Node */
const enCurso = new Set();

function entero(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
}

/* El token no lleva el id del usuario (services/jwt.js pone sub = user._id, que no existe): se busca
   el usuario interno (USERS) por el email del token */
async function usuarioId(pool, req) {
  const email = String((req.user && req.user.email) || '').trim();
  if (!email) return null;
  const r = await pool.request().input('email', sql.VarChar(200), email)
    .query(`select top 1 IDROW as idrow from dbo.USERS where EMAIL = @email or USERNAME = @email order by IDROW`);
  return r.recordset.length ? r.recordset[0].idrow : null;
}

/* Lista de idrow → XML para los SP (la BD tiene compatibilidad 110: sin OPENJSON) */
function xmlTarifas(lista) {
  if (!Array.isArray(lista)) return null;
  const ids = [...new Set(lista.map(entero).filter(n => n !== null && n > 0))];
  if (!ids.length) return null;
  return ids.map(id => `<t id="${id}"/>`).join('');
}

function columnasDe(tipoproducto) {
  const max = COLUMNA_MAXIMA[tipoproducto] || 30;
  const columnas = [];
  for (let n = 2; n <= max; n++) {
    columnas.push({ campo: 'c' + String(n).padStart(2, '0'), ancho: Math.round((0.40 + (n - 2) * 0.20) * 100) / 100 });
  }
  return columnas;
}

function error500(err, res) {
  console.error(err);
  return res.status(500).send({ message: 'KO' });
}

/* ---------- Cambio de artículos ---------- */

/* Lista de idrow de artículo → '2295,123' (sin repetidos), o '' */
function listaArticulos(lista) {
  if (!Array.isArray(lista)) return '';
  return [...new Set(lista.map(entero).filter(n => n !== null && n > 0))].join(',');
}

const ERRORES_ARTICULOS = {
  '-3': 'No has seleccionado ninguna tarifa',
  '-5': 'Elige al menos un artículo a quitar o a añadir',
  '-6': 'Alguno de los artículos elegidos no existe',
  '-7': 'Un mismo artículo no puede estar para quitar y para añadir',
  '-8': 'Con «Solo sustituir» hay que elegir exactamente un artículo a quitar y uno a añadir'
};

/* Datos del body de un cambio de artículos, o un mensaje de error */
function datosArticulos(body) {
  const quitar = listaArticulos(body.quitar);
  const anadir = listaArticulos(body.anadir);
  const solo = body.solo_sustituir === true || body.solo_sustituir === 1 || body.solo_sustituir === '1';
  if (quitar.length > 4000 || anadir.length > 4000) return { error: 'Demasiados artículos' };
  return { quitar, anadir, solo };
}

/* Códigos de Solupyme sin repetidos: sin espacios en los bordes y sin vacíos (los ceros a la izquierda cuentan) */
function listaCodigos(lista) {
  if (!Array.isArray(lista)) return [];
  const vistos = new Set();
  return lista.map(c => String(c == null ? '' : c).trim()).filter(c => {
    const k = c.toUpperCase();
    if (!c || c.length > 50 || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

/* POST /tarifas_act/articulos { ids: [...] } o { codigos: [...] } — datos de los artículos elegidos (para la
   pantalla). Por código de Solupyme la búsqueda es exacta (mayúsculas y espacios de los bordes no cuentan) */
async function articulos(req, res) {
  const body = req.body || {};
  const ids = listaArticulos(body.ids);
  const codigos = listaCodigos(body.codigos).slice(0, 500);
  if (!ids && !codigos.length) return res.status(200).send([]);
  try {
    const pool = await sql.connect();
    const peticion = pool.request().input('ids', sql.VarChar(4000), ids);
    codigos.forEach((c, i) => peticion.input('c' + i, sql.VarChar(50), c));
    const filtro = codigos.length
      ? `ltrim(rtrim(a.COD_SOLUPYME)) in (${codigos.map((c, i) => '@c' + i).join(', ')})`
      : `a.IDROW in (select try_cast(data as int) from dbo.string_to_table(@ids, ','))`;
    const r = await peticion.query(`
      select a.IDROW as articulo, a.COD_SOLUPYME as cod_solupyme, a.DESCRIPCION as descripcion, a.TIPOCALCULO as tipocalculo,
             tc.descripcion as tipocalculo_nombre, u.descripcion as unidad, a.PRECIO_COSTE1 as precio, isnull(a.VERTICAL, 0) as vertical,
             (select count(distinct l.idrow) from dbo.SOL_TARIFAS_SIMULATE_LINES l where l.articulo = a.IDROW) as en_tarifas
      from dbo.ARTICULOS a
      left join dbo.SOL_ARTICULOS_TIPOCALCULO tc on tc.idrow = a.TIPOCALCULO
      left join dbo.SOL_ARTICULOS_UNIDADES u on u.unidad = a.UNIDAD1
      where ${filtro}
      order by a.IDROW`);
    res.status(200).send(r.recordset);
  } catch (err) {
    error500(err, res);
  }
}

async function validarArticulos(req, res, xml) {
  const d = datosArticulos(req.body || {});
  if (d.error) return res.status(400).send({ message: d.error });
  try {
    const pool = await sql.connect();
    const r = await pool.request()
      .input('tarifas', sql.Xml, xml)
      .input('quitar', sql.VarChar(4000), d.quitar)
      .input('anadir', sql.VarChar(4000), d.anadir)
      .input('solo', sql.Bit, d.solo)
      .execute('sp_tarifas_act_art_validar');
    if (r.returnValue !== 1) {
      return res.status(400).send({ message: ERRORES_ARTICULOS[String(r.returnValue)] || 'Los artículos no son válidos' });
    }
    res.status(200).send({
      tipo: 'ARTICULOS',
      solo_sustituir: d.solo,
      tarifas: r.recordsets[0],
      lineas: r.recordsets[1],
      articulos: r.recordsets[2]
    });
  } catch (err) {
    error500(err, res);
  }
}

/* POST /tarifas_act/validar { idrows: [...], tipo?, quitar?, anadir?, solo_sustituir? } — resumen previo, no escribe nada */
async function validar(req, res) {
  const xml = xmlTarifas((req.body || {}).idrows);
  if (!xml) return res.status(400).send({ message: 'No has seleccionado ninguna tarifa' });
  if ((req.body || {}).tipo === 'ARTICULOS') return validarArticulos(req, res, xml);
  try {
    const pool = await sql.connect();
    const r = await pool.request().input('tarifas', sql.Xml, xml).execute('sp_tarifas_act_validar');
    const p = await pool.request().query(`select valor from dbo.SOL_TEJIDOS_PARAMETROS where clave = 'PRECIO_MINUTO_MONTAJE'`);
    res.status(200).send({
      tarifas: r.recordsets[0],
      lineas: r.recordsets[1],
      precio_minuto_montaje: p.recordset.length ? p.recordset[0].valor : null
    });
  } catch (err) {
    error500(err, res);
  }
}

/* POST /tarifas_act/resolver { idrows: [...] } — actualización por lista: dice cuáles de los idrow
   pegados existen en el generador (SOL_TARIFAS_SIMULATE). No escribe nada; la pantalla calcula las
   no encontradas, las repetidas y las líneas no válidas */
async function resolver(req, res) {
  const xml = xmlTarifas((req.body || {}).idrows);
  if (!xml) return res.status(400).send({ message: 'La lista no tiene ningún idrow válido' });
  try {
    const pool = await sql.connect();
    const r = await pool.request().input('tarifas', sql.NVarChar(sql.MAX), xml).query(`
      declare @x xml = @tarifas;
      select t.idrow, t.nombre, t.tipoproducto, t.activa
      from (select distinct x.t.value('@id', 'int') as idrow from @x.nodes('/t') x(t)) l
      join dbo.SOL_TARIFAS_SIMULATE t on t.idrow = l.idrow
      order by t.idrow`);
    res.status(200).send({ tarifas: r.recordset });
  } catch (err) {
    error500(err, res);
  }
}

const ERRORES_CREAR = {
  '-1': 'El nombre de la actualización tiene que tener al menos 3 caracteres',
  '-2': 'Ya hay una actualización con ese nombre',
  '-3': 'No has seleccionado ninguna tarifa',
  '-4': 'Hay otra actualización en curso: espera a que termine'
};

/* POST /tarifas_act { nombre, idrows: [...] } — da de alta la actualización y la procesa en segundo plano */
async function crear(req, res) {
  const body = req.body || {};
  const nombre = String(body.nombre || '').replace(/\s+/g, ' ').trim();
  if (nombre.length > 60) return res.status(400).send({ message: 'El nombre no puede tener más de 60 caracteres' });
  const xml = xmlTarifas(body.idrows);
  if (!xml) return res.status(400).send({ message: ERRORES_CREAR['-3'] });
  const esArticulos = body.tipo === 'ARTICULOS';
  const d = esArticulos ? datosArticulos(body) : null;
  if (d && d.error) return res.status(400).send({ message: d.error });
  try {
    const pool = await sql.connect();
    const request = pool.request()
      .input('nombre', sql.VarChar(60), nombre)
      .input('usuario', sql.Int, await usuarioId(pool, req))
      .input('tarifas', sql.Xml, xml)
      .output('act_id', sql.Int);
    if (esArticulos) {
      request.input('quitar', sql.VarChar(4000), d.quitar).input('anadir', sql.VarChar(4000), d.anadir).input('solo', sql.Bit, d.solo);
    }
    const r = await request.execute(esArticulos ? 'sp_tarifas_act_art_crear' : 'sp_tarifas_act_crear');
    if (r.returnValue !== 1) {
      const texto = ERRORES_CREAR[String(r.returnValue)] || ERRORES_ARTICULOS[String(r.returnValue)];
      return res.status(400).send({ message: texto || 'No se ha podido crear la actualización' });
    }
    const actId = r.output.act_id;
    res.status(200).send({ message: 'OK', act_id: actId });
    procesar(actId);
  } catch (err) {
    error500(err, res);
  }
}

/* Procesa las tarifas pendientes de un lote, una a una. No lanza errores: cada tarifa queda con su estado */
async function procesar(actId) {
  if (enCurso.has(actId)) return;
  enCurso.add(actId);
  try {
    const pool = await sql.connect();
    const tipo = await pool.request().input('act_id', sql.Int, actId).query(`select tipo from dbo.SOL_TARIFAS_ACT where id = @act_id`);
    const sp = tipo.recordset.length && tipo.recordset[0].tipo === 'ARTICULOS' ? 'sp_tarifas_act_art_tarifa' : 'sp_tarifas_act_tarifa';
    const pendientes = await pool.request().input('act_id', sql.Int, actId)
      .query(`select idrow from dbo.SOL_TARIFAS_ACT_TARIFA where act_id = @act_id and estado = 'PENDIENTE' order by idrow`);
    for (const fila of pendientes.recordset) {
      try {
        await pool.request().input('act_id', sql.Int, actId).input('idrow', sql.Int, fila.idrow).execute(sp);
      } catch (err) {
        /* El SP recoge sus errores; esto es un fallo de conexión o similar */
        console.error('tarifas_act', actId, fila.idrow, err.message);
        try {
          await pool.request().input('act_id', sql.Int, actId).input('idrow', sql.Int, fila.idrow)
            .input('motivo', sql.NVarChar(1000), ('Error al actualizar: ' + err.message).substring(0, 1000))
            .query(`update dbo.SOL_TARIFAS_ACT_TARIFA set estado = 'ERROR', motivo = @motivo, fecha = getdate()
                    where act_id = @act_id and idrow = @idrow and estado = 'PENDIENTE'`);
        } catch (e) { /* se queda pendiente: al cerrar, la actualización queda INTERRUMPIDA */ }
      }
    }
    await pool.request().input('act_id', sql.Int, actId).execute('sp_tarifas_act_cerrar');
  } catch (err) {
    console.error('tarifas_act', actId, err);
  } finally {
    enCurso.delete(actId);
  }
}

/* GET /tarifas_act/:id — cabecera, progreso y estado de cada tarifa */
async function estado(req, res) {
  const id = entero(req.params.id);
  if (id === null) return res.status(400).send({ message: 'Actualización no válida' });
  /* Antes de leer: si se mirase después, el lote podría cerrarse entre medias y la pantalla vería
     «EN CURSO» sin proceso y dejaría de preguntar */
  const procesando = enCurso.has(id);
  try {
    const pool = await sql.connect();
    const cab = await pool.request().input('id', sql.Int, id).query(`
      select a.id, a.nombre, a.fecha, a.fin, a.estado, a.precio_minuto_montaje, a.seleccionadas, a.tipo, a.solo_sustituir,
             ltrim(rtrim(isnull(u.NAME, '') + ' ' + isnull(u.SURNAME, ''))) as usuario,
             (select count(*) from dbo.SOL_TARIFAS_ACT_TARIFA t where t.act_id = a.id and t.estado = 'PENDIENTE') as pendientes,
             (select count(*) from dbo.SOL_TARIFAS_ACT_TARIFA t where t.act_id = a.id and t.estado = 'ACTUALIZADA') as actualizadas,
             (select count(*) from dbo.SOL_TARIFAS_ACT_TARIFA t where t.act_id = a.id and t.estado = 'SIN CAMBIOS') as sin_cambios,
             (select count(*) from dbo.SOL_TARIFAS_ACT_TARIFA t where t.act_id = a.id and t.estado = 'EXCLUIDA') as excluidas,
             (select count(*) from dbo.SOL_TARIFAS_ACT_TARIFA t where t.act_id = a.id and t.estado = 'ERROR') as errores
      from dbo.SOL_TARIFAS_ACT a
      left join dbo.USERS u on u.IDROW = a.usuario
      where a.id = @id`);
    if (!cab.recordset.length) return res.status(404).send({ message: 'La actualización no existe' });
    const tarifas = await pool.request().input('id', sql.Int, id).query(`
      select idrow, nombre_tarifa, tipoproducto, estado, motivo, avisos, origen_tela, preciom2_ant, preciom2_nuevo,
             criterio_ant, criterio_nuevo, preciomontaje_ant, preciomontaje_nuevo, lineas_cambiadas, tenia_mapa, quitadas, anadidas
      from dbo.SOL_TARIFAS_ACT_TARIFA where act_id = @id
      order by case estado when 'ERROR' then 1 when 'EXCLUIDA' then 2 when 'PENDIENTE' then 3 else 4 end, idrow`);
    const a = cab.recordset[0];
    a.en_proceso = procesando;
    res.status(200).send({ actualizacion: a, tarifas: tarifas.recordset, articulos: await articulosDe(pool, id) });
  } catch (err) {
    error500(err, res);
  }
}

/* GET /tarifas_act_historial/:idrow — actualizaciones de una tarifa (también las excluidas y con error) */
async function historial(req, res) {
  const idrow = entero(req.params.idrow);
  if (idrow === null) return res.status(400).send({ message: 'Tarifa no válida' });
  try {
    const pool = await sql.connect();
    const r = await pool.request().input('idrow', sql.Int, idrow).query(`
      select a.id as act_id, a.nombre, a.fecha, a.estado as estado_actualizacion, a.tipo, a.solo_sustituir,
             ltrim(rtrim(isnull(u.NAME, '') + ' ' + isnull(u.SURNAME, ''))) as usuario,
             t.estado, t.motivo, t.avisos, t.origen_tela, t.preciom2_ant, t.preciom2_nuevo, t.criterio_ant, t.criterio_nuevo,
             t.preciomontaje_ant, t.preciomontaje_nuevo, t.lineas_cambiadas, t.tenia_mapa, t.fecha as fecha_tarifa,
             t.quitadas, t.anadidas
      from dbo.SOL_TARIFAS_ACT_TARIFA t
      join dbo.SOL_TARIFAS_ACT a on a.id = t.act_id
      left join dbo.USERS u on u.IDROW = a.usuario
      where t.idrow = @idrow
      order by a.fecha desc, a.id desc`);
    res.status(200).send(r.recordset);
  } catch (err) {
    error500(err, res);
  }
}

/* Artículos a quitar ('Q') y a añadir ('A') de un cambio de artículos (vacío en las de precios) */
async function articulosDe(pool, actId) {
  const r = await pool.request().input('act_id', sql.Int, actId).query(`
    select accion, articulo, cod_solupyme, descripcion, tipocalculo, precio
    from dbo.SOL_TARIFAS_ACT_ARTICULO where act_id = @act_id order by case accion when 'Q' then 0 else 1 end, articulo`);
  return r.recordset;
}

/* Lee de la BD todo lo de una tarifa en una actualización: fila, mapas A/N y artículos */
async function leerTarifa(pool, actId, idrow) {
  const fila = await pool.request().input('act_id', sql.Int, actId).input('idrow', sql.Int, idrow).query(`
    select t.*, a.nombre as actualizacion, a.fecha as fecha_actualizacion, a.tipo, a.solo_sustituir
    from dbo.SOL_TARIFAS_ACT_TARIFA t join dbo.SOL_TARIFAS_ACT a on a.id = t.act_id
    where t.act_id = @act_id and t.idrow = @idrow`);
  if (!fila.recordset.length) return null;
  const mapas = await pool.request().input('act_id', sql.Int, actId).input('idrow', sql.Int, idrow).query(`
    select * from dbo.SOL_TARIFAS_ACT_MAPA where act_id = @act_id and idrow = @idrow order by version, c00`);
  const lineas = await pool.request().input('act_id', sql.Int, actId).input('idrow', sql.Int, idrow).query(`
    select linea_id, articulo, cod_solupyme, descripcion, precio_ant, precio_nuevo, accion, cantidad, desde, hasta
    from dbo.SOL_TARIFAS_ACT_LINEA where act_id = @act_id and idrow = @idrow
    order by case accion when 'Q' then 0 when 'A' then 1 else 2 end, descripcion, linea_id`);
  const t = fila.recordset[0];
  return {
    tarifa: t,
    columnas: columnasDe(t.tipoproducto),
    antigua: mapas.recordset.filter(m => m.version === 'A'),
    nueva: mapas.recordset.filter(m => m.version === 'N'),
    lineas: lineas.recordset
  };
}

/* GET /tarifas_act/:id/tarifa/:idrow — mapa anterior, mapa nuevo y artículos que cambiaron */
async function detalle(req, res) {
  const id = entero(req.params.id);
  const idrow = entero(req.params.idrow);
  if (id === null || idrow === null) return res.status(400).send({ message: 'Datos no válidos' });
  try {
    const pool = await sql.connect();
    const d = await leerTarifa(pool, id, idrow);
    if (!d) return res.status(404).send({ message: 'La tarifa no está en esa actualización' });
    res.status(200).send(d);
  } catch (err) {
    error500(err, res);
  }
}

/* ---------- ZIP ---------- */

/* Nombre válido para carpeta: sin \ / : * ? " < > | ni caracteres de control, sin punto ni espacio al final */
function nombreCarpeta(texto, max) {
  const limpio = String(texto || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
  return limpio.substring(0, max).replace(/[. ]+$/, '') || 'sin nombre';
}

function euros(v) {
  return v === null || v === undefined ? '-' : Number(v).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

async function excelMapa(d, filas, titulo) {
  const wb = new Excel.Workbook();
  wb.creator = 'manza';
  const ws = wb.addWorksheet(titulo);
  const t = d.tarifa;
  ws.getCell(1, 1).value = `${t.nombre_tarifa || ''} (${t.idrow}) · ${PRODUCTOS[t.tipoproducto] || 'Tipo ' + t.tipoproducto}`;
  ws.getCell(1, 1).font = { bold: true, size: 12 };
  ws.getCell(2, 1).value = `Tabla ${titulo.toLowerCase()} · actualización «${t.actualizacion}» del ${new Date(t.fecha_actualizacion).toLocaleDateString('es-ES')}`;

  const cab = ws.getRow(4);
  cab.getCell(1).value = 'Alto \\ Ancho (m)';
  d.columnas.forEach((c, i) => {
    const celda = cab.getCell(i + 2);
    celda.value = c.ancho;
    celda.numFmt = '0.00';
  });
  cab.font = { bold: true };
  cab.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } }; });

  filas.forEach((f, r) => {
    const row = ws.getRow(5 + r);
    row.getCell(1).value = Number(f.c00);
    row.getCell(1).numFmt = '0.00';
    row.getCell(1).font = { bold: true };
    d.columnas.forEach((c, i) => {
      const v = f[c.campo];
      const celda = row.getCell(i + 2);
      celda.value = v === null || v === undefined ? null : Number(v);
      celda.numFmt = '#,##0.00';
    });
  });
  ws.getColumn(1).width = 16;
  for (let i = 2; i <= d.columnas.length + 1; i++) ws.getColumn(i).width = 10;
  ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 4 }];
  return wb.xlsx.writeBuffer();
}

function cm(v) {
  return v === null || v === undefined ? '-' : String(v);
}

/* Articulos.txt de un cambio de artículos: líneas quitadas y añadidas */
function textoCambioArticulos(d) {
  const t = d.tarifa;
  const l = [];
  l.push(`Actualización: ${t.actualizacion} (cambio de artículos${t.solo_sustituir ? ', solo sustituir' : ''})`);
  l.push(`Fecha: ${new Date(t.fecha_actualizacion).toLocaleString('es-ES')}`);
  l.push(`Tarifa: ${t.nombre_tarifa || ''} (${t.idrow}) · ${PRODUCTOS[t.tipoproducto] || 'Tipo ' + t.tipoproducto}`);
  if (t.avisos) {
    l.push('');
    l.push('Avisos:');
    String(t.avisos).split('\n').filter(a => a.trim()).forEach(a => l.push('  - ' + a.trim()));
  }
  l.push('');
  l.push(['Acción', 'Código Solupyme', 'Descripción', 'Cantidad', 'Desde (cm)', 'Hasta (cm)', 'Precio'].join('\t'));
  d.lineas.forEach(a => l.push([
    a.accion === 'Q' ? 'Quitado' : a.accion === 'A' ? 'Añadido' : 'Precio',
    a.cod_solupyme || '', a.descripcion || '', euros(a.cantidad), cm(a.desde), cm(a.hasta),
    euros(a.accion === 'Q' ? a.precio_ant : a.precio_nuevo)
  ].join('\t')));
  return '﻿' + l.join('\r\n') + '\r\n';
}

function textoArticulos(d) {
  const t = d.tarifa;
  if (t.tipo === 'ARTICULOS') return textoCambioArticulos(d);
  const l = [];
  l.push(`Actualización: ${t.actualizacion}`);
  l.push(`Fecha: ${new Date(t.fecha_actualizacion).toLocaleString('es-ES')}`);
  l.push(`Tarifa: ${t.nombre_tarifa || ''} (${t.idrow}) · ${PRODUCTOS[t.tipoproducto] || 'Tipo ' + t.tipoproducto}`);
  l.push(`Estado: ${t.estado === 'SIN CAMBIOS' ? 'sin cambios de precio' : 'actualizada'}`);
  l.push('');
  l.push(`Tela (${t.origen_tela || '-'}): coste ${euros(t.preciom2_ant)} -> ${euros(t.preciom2_nuevo)}`);
  l.push(`Criterio: ${t.criterio_ant === null ? '-' : t.criterio_ant} -> ${t.criterio_nuevo === null ? '-' : t.criterio_nuevo}`);
  l.push(`Precio minuto de montaje: ${euros(t.preciomontaje_ant)} -> ${euros(t.preciomontaje_nuevo)}`);
  if (t.avisos) {
    l.push('');
    l.push('Avisos:');
    String(t.avisos).split('\n').filter(a => a.trim()).forEach(a => l.push('  - ' + a.trim()));
  }
  l.push('');
  if (!d.lineas.length) {
    l.push('Ningún artículo ha cambiado de precio.');
  } else {
    l.push(`Artículos que han cambiado de precio (${d.lineas.length}):`);
    l.push('');
    l.push(['Código Solupyme', 'Descripción', 'Precio anterior', 'Precio nuevo'].join('\t'));
    d.lineas.forEach(a => l.push([a.cod_solupyme || '', a.descripcion || '', euros(a.precio_ant), euros(a.precio_nuevo)].join('\t')));
  }
  return '﻿' + l.join('\r\n') + '\r\n';
}

/* GET /tarifas_act/:id/zip — carpeta con el nombre de la actualización y una subcarpeta por tarifa
   actualizada («nombre - idrow») con Antigua.xlsx (si tenía mapa), Nueva.xlsx y Articulos.txt */
async function zip(req, res) {
  const id = entero(req.params.id);
  if (id === null) return res.status(400).send({ message: 'Actualización no válida' });
  try {
    const pool = await sql.connect();
    const cab = await pool.request().input('id', sql.Int, id).query(`select nombre, estado, tipo from dbo.SOL_TARIFAS_ACT where id = @id`);
    if (!cab.recordset.length) return res.status(404).send({ message: 'La actualización no existe' });
    if (cab.recordset[0].estado === 'EN CURSO') return res.status(400).send({ message: 'La actualización todavía está en curso' });
    /* En un cambio de artículos, las SIN CAMBIOS no se tocaron (ni su mapa): no van en el ZIP */
    const ids = await pool.request().input('id', sql.Int, id).input('tipo', sql.VarChar(10), cab.recordset[0].tipo).query(`
      select idrow from dbo.SOL_TARIFAS_ACT_TARIFA
      where act_id = @id and (estado = 'ACTUALIZADA' or (estado = 'SIN CAMBIOS' and @tipo <> 'ARTICULOS')) order by idrow`);

    const raiz = nombreCarpeta(cab.recordset[0].nombre, 60);
    const archivo = raiz + '.zip';
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${archivo.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(archivo)}`);
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');

    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('error', err => { console.error('tarifas_act zip', err); res.destroy(err); });
    archive.pipe(res);
    archive.append('', { name: raiz + '/' });

    for (const fila of ids.recordset) {
      const d = await leerTarifa(pool, id, fila.idrow);
      const carpeta = `${raiz}/${nombreCarpeta(d.tarifa.nombre_tarifa, 80)} - ${d.tarifa.idrow}/`;
      if (d.antigua.length) archive.append(await excelMapa(d, d.antigua, 'Antigua'), { name: carpeta + 'Antigua.xlsx' });
      archive.append(await excelMapa(d, d.nueva, 'Nueva'), { name: carpeta + 'Nueva.xlsx' });
      archive.append(textoArticulos(d), { name: carpeta + 'Articulos.txt' });
    }
    await archive.finalize();
  } catch (err) {
    if (res.headersSent) { console.error(err); res.destroy(err); }
    else error500(err, res);
  }
}

module.exports = {
  validar,
  resolver,
  articulos,
  crear,
  estado,
  historial,
  detalle,
  zip,
  /* para pruebas */
  _procesar: procesar,
  _columnasDe: columnasDe,
  _nombreCarpeta: nombreCarpeta
};
