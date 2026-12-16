'use strict'

const sql = require('mssql');

/*
 * Maestro de tejidos (tablas SOL_TEJIDOS_MAESTRO y SOL_TEJIDOS_TIPOS).
 * Pantalla: routes/setup/tejidos-maestro ("Maestro de tejidos")
 * Scripts:  sqlTejidos/ (01 tablas, 02 carga desde TEJIDOS.xlsx, 03 grupo, 04 coste ml).
 * Documentación: tejidos.md
 *
 * Grupo y coste ml son calculados: esta API nunca los escribe. Los calcula
 * sp_tejidos_maestro_calcular al guardar, al cambiar las lamas o el precio minuto y con
 * /tejidos_maestro/calcular. El coste ml solo se calcula en las lamas marcadas de cada tejido
 * (SOL_TEJIDOS_MAESTRO_COSTE_ML).
 * No se borra nada: los tejidos y los tipos se dan de baja con activo = 0.
 * sqlTejidos/04: «reverso» = tejido reversible: el configurador nuevo lo ofrece con cara V (verso) y R (reverso) en los
 * productos con el interruptor activado (SOL_TEJIDOS_REVERSO_PRODUCTO; hoy preparados enrollable y cajón ZIP).
 */

function texto(value, max) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\s+/g, ' ').trim().substring(0, max);
}

function entero(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
}

function decimal(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(String(value).replace(',', '.'));
  return isNaN(n) ? null : n;
}

function errorSql(err, res) {
  const numero = err && (err.number || (err.originalError && err.originalError.info && err.originalError.info.number));
  if (numero === 2627 || numero === 2601) {
    const msg = String(err.message || '');
    if (msg.includes('COD_SOLUPYME')) return res.status(400).send({ message: 'Ya existe un tejido con ese código Solupyme' });
    if (msg.includes('NOMBRE_COLOR_CRITERIO')) return res.status(400).send({ message: 'Ya existe un tejido con ese nombre, color y criterio' });
    return res.status(400).send({ message: 'Ya existe un registro con ese nombre' });
  }
  if (numero === 547) return res.status(400).send({ message: 'El tipo de tejido no existe' });
  console.error(err);
  return res.status(500).send({ message: 'KO' });
}

/* sqlTejidos/04: tejidos reversibles (columna reverso y SOL_TEJIDOS_REVERSO_PRODUCTO). Sin el script, la pantalla sigue como
   antes (sin la columna) y los cambios de reverso responden que falta el script */
let conReverso = false;
async function tieneReverso(pool) {
  if (conReverso) return true;
  const r = await pool.request().query("select case when col_length('dbo.SOL_TEJIDOS_MAESTRO', 'reverso') is null then 0 else 1 end as n");
  conReverso = r.recordset[0].n === 1;
  return conReverso;
}
const SIN_REVERSO = 'Falta el script sqlTejidos/04 (tejidos reversibles)';

/* Anchos de lama válidos que llegan del cliente (los que existen en SOL_TEJIDOS_LAMAS) */
async function lamasValidas(pool, valores) {
  const pedidas = (valores || []).map(entero).filter(n => n !== null);
  const result = await pool.request().query('select ancho_mm from dbo.SOL_TEJIDOS_LAMAS');
  const existentes = result.recordset.map(r => r.ancho_mm);
  return { lamas: pedidas.filter(a => existentes.includes(a)), invalidas: pedidas.filter(a => !existentes.includes(a)) };
}

/* Deja marcadas en el tejido exactamente las lamas indicadas (ya validadas: solo enteros) */
async function sincronizarLamas(request, idrow, lamas) {
  const lista = lamas.length ? lamas.join(', ') : 'null';
  await request.input('tejido', sql.Int, idrow).query(`
    delete from dbo.SOL_TEJIDOS_MAESTRO_COSTE_ML where tejido = @tejido and (ancho_mm not in (${lista}) or ${lamas.length} = 0);
    insert into dbo.SOL_TEJIDOS_MAESTRO_COSTE_ML (tejido, ancho_mm)
    select @tejido, l.ancho_mm from dbo.SOL_TEJIDOS_LAMAS l
    where l.ancho_mm in (${lista})
      and not exists (select 1 from dbo.SOL_TEJIDOS_MAESTRO_COSTE_ML c where c.tejido = @tejido and c.ancho_mm = l.ancho_mm)`);
}

/* GET /tejidos_maestro — todos los tejidos, con la descripción del tipo y, en ml, el coste ml
   de cada lama marcada ({ 89: 0.6770, 127: 0.9660 }) */
async function lista(req, res) {
  try {
    const pool = await sql.connect();
    const reverso = await tieneReverso(pool) ? 'm.reverso' : 'cast(0 as bit) as reverso';
    const result = await pool.request().query(`
      select m.idrow, m.cod_solupyme, m.tipo_tejido, t.descripcion as desc_tipo, m.nombre, m.color,
             m.criterio, m.impresion_digital, ${reverso}, m.coste_m2, m.grupo, m.calculado,
             m.activo, m.created, m.modified
      from dbo.SOL_TEJIDOS_MAESTRO m
      left join dbo.SOL_TEJIDOS_TIPOS t on t.idrow = m.tipo_tejido
      order by m.nombre, m.criterio, m.color`);
    const ml = await pool.request().query('select tejido, ancho_mm, coste_ml from dbo.SOL_TEJIDOS_MAESTRO_COSTE_ML');
    const porTejido = {};
    ml.recordset.forEach(r => { (porTejido[r.tejido] = porTejido[r.tejido] || {})[r.ancho_mm] = r.coste_ml; });
    res.status(200).send({ Table: result.recordset.map(r => Object.assign(r, { ml: porTejido[r.idrow] || {} })) });
  } catch (err) {
    errorSql(err, res);
  }
}

/* POST /tejidos_maestro — idrow > 0 modifica, si no da de alta.
   El código Solupyme se guarda con 5 cifras ('3258' → '03258'). Tipo y criterio pueden ir vacíos.
   lamas (opcional): anchos de lama a los que calcular el coste ml ([89], [127], [89, 127] o []) */
async function guardar(req, res) {
  const body = req.body || {};
  const idrow = entero(body.idrow) || 0;
  const codigo = texto(body.cod_solupyme, 20);
  const nombre = texto(body.nombre, 100);
  const color = texto(body.color, 100);
  const tipo = entero(body.tipo_tejido);
  const criterio = entero(body.criterio);
  const coste = decimal(body.coste_m2);

  if (!/^\d{1,5}$/.test(codigo)) return res.status(400).send({ message: 'El código Solupyme tiene que ser un número de hasta 5 cifras' });
  if (!nombre) return res.status(400).send({ message: 'El nombre no puede estar vacío' });
  if (!color) return res.status(400).send({ message: 'El color no puede estar vacío' });
  if (texto(body.criterio, 20) && !(criterio > 0)) return res.status(400).send({ message: 'El criterio tiene que ser un número entero de cm' });
  if (coste === null || coste < 0) return res.status(400).send({ message: 'El coste m² tiene que ser un número mayor o igual que 0' });

  let transaction;
  try {
    const pool = await sql.connect();
    const marcar = Array.isArray(body.lamas) ? await lamasValidas(pool, body.lamas) : null;
    if (marcar && marcar.invalidas.length) return res.status(400).send({ message: 'Ancho de lama no válido: ' + marcar.invalidas.join(', ') });

    transaction = new sql.Transaction(pool);
    await transaction.begin();
    const request = new sql.Request(transaction)
      .input('idrow', sql.Int, idrow)
      .input('cod_solupyme', sql.VarChar(20), codigo.padStart(5, '0'))
      .input('tipo_tejido', sql.Int, tipo)
      .input('nombre', sql.VarChar(100), nombre)
      .input('color', sql.VarChar(100), color)
      .input('criterio', sql.Int, criterio)
      .input('impresion_digital', sql.Bit, body.impresion_digital ? 1 : 0)
      .input('coste_m2', sql.Decimal(10, 4), coste)
      .input('usuario', sql.Int, entero(req.user && req.user.sub));

    let result;
    if (idrow > 0) {
      result = await request.query(`
        update dbo.SOL_TEJIDOS_MAESTRO
        set cod_solupyme = @cod_solupyme, tipo_tejido = @tipo_tejido, nombre = @nombre, color = @color,
            criterio = @criterio, impresion_digital = @impresion_digital, coste_m2 = @coste_m2,
            modified = getdate(), usuario = @usuario
        where idrow = @idrow;
        select case when @@rowcount = 0 then null else @idrow end as idrow`);
      if (result.recordset[0].idrow === null) {
        await transaction.rollback();
        return res.status(404).send({ message: 'El tejido no existe' });
      }
    } else {
      result = await request.query(`
        insert into dbo.SOL_TEJIDOS_MAESTRO (cod_solupyme, tipo_tejido, nombre, color, criterio, impresion_digital, coste_m2, usuario)
        values (@cod_solupyme, @tipo_tejido, @nombre, @color, @criterio, @impresion_digital, @coste_m2, @usuario);
        select cast(scope_identity() as int) as idrow`);
    }
    const id = result.recordset[0].idrow;
    /* sqlTejidos/04: tejido reversible (se ofrece con cara V y R en el configurador) */
    if (body.reverso !== undefined && await tieneReverso(pool)) {
      await new sql.Request(transaction).input('idrow', sql.Int, id).input('reverso', sql.Bit, body.reverso ? 1 : 0)
        .query('update dbo.SOL_TEJIDOS_MAESTRO set reverso = @reverso where idrow = @idrow');
    }
    if (marcar) await sincronizarLamas(new sql.Request(transaction), id, marcar.lamas);
    await new sql.Request(transaction).input('idrow', sql.Int, id).execute('sp_tejidos_maestro_calcular');
    await transaction.commit();
    res.status(200).send({ message: 'OK', idrow: id });
  } catch (err) {
    if (transaction) {
      try { await transaction.rollback(); } catch (e) { /* ya revertida */ }
    }
    errorSql(err, res);
  }
}

/* POST /tejidos_maestro/calcular — recalcula grupo y coste ml de todos los tejidos */
async function calcular(req, res) {
  try {
    const pool = await sql.connect();
    const result = await pool.request().input('idrow', sql.Int, null).execute('sp_tejidos_maestro_calcular');
    const r = result.recordset[0];
    res.status(200).send({ message: 'OK', calculados: r.calculados, sin_grupo: r.sin_grupo, costes_ml: r.costes_ml });
  } catch (err) {
    errorSql(err, res);
  }
}

/* POST /tejidos_maestro/ml { ids: [...], lamas: [89, 127], marcar } — marca (o quita) las lamas
   indicadas en varios tejidos a la vez, sin tocar las demás lamas, y recalcula */
async function ml(req, res) {
  const body = req.body || {};
  const ids = (body.ids || []).map(entero).filter(n => n !== null);
  if (ids.length === 0) return res.status(400).send({ message: 'Faltan los tejidos' });

  let transaction;
  try {
    const pool = await sql.connect();
    const { lamas, invalidas } = await lamasValidas(pool, body.lamas);
    if (invalidas.length) return res.status(400).send({ message: 'Ancho de lama no válido: ' + invalidas.join(', ') });
    if (lamas.length === 0) return res.status(400).send({ message: 'Elija al menos una lama' });

    transaction = new sql.Transaction(pool);
    await transaction.begin();
    const request = new sql.Request(transaction);
    ids.forEach((id, i) => request.input('id' + i, sql.Int, id));
    const enIds = ids.map((id, i) => '@id' + i).join(', ');
    const enLamas = lamas.join(', ');
    if (body.marcar === false) {
      await request.query(`delete from dbo.SOL_TEJIDOS_MAESTRO_COSTE_ML where tejido in (${enIds}) and ancho_mm in (${enLamas})`);
    } else {
      await request.query(`
        insert into dbo.SOL_TEJIDOS_MAESTRO_COSTE_ML (tejido, ancho_mm)
        select m.idrow, l.ancho_mm
        from dbo.SOL_TEJIDOS_MAESTRO m cross join dbo.SOL_TEJIDOS_LAMAS l
        where m.idrow in (${enIds}) and l.ancho_mm in (${enLamas})
          and not exists (select 1 from dbo.SOL_TEJIDOS_MAESTRO_COSTE_ML c where c.tejido = m.idrow and c.ancho_mm = l.ancho_mm)`);
      for (const id of ids) {
        await new sql.Request(transaction).input('idrow', sql.Int, id).execute('sp_tejidos_maestro_calcular');
      }
    }
    await transaction.commit();
    res.status(200).send({ message: 'OK' });
  } catch (err) {
    if (transaction) {
      try { await transaction.rollback(); } catch (e) { /* ya revertida */ }
    }
    errorSql(err, res);
  }
}

/* GET /tejidos_maestro/ml_config — precio minuto de mano de obra y lamas con sus parámetros */
async function ml_config(req, res) {
  try {
    const pool = await sql.connect();
    const p = await pool.request().query(`
      select valor, modified from dbo.SOL_TEJIDOS_PARAMETROS where clave = 'PRECIO_MINUTO_MO'`);
    /* Precio minuto de montaje de las tarifas del generador (sqlTarifasActualizacion/01) */
    const pm = await pool.request().query(`
      select valor, modified from dbo.SOL_TEJIDOS_PARAMETROS where clave = 'PRECIO_MINUTO_MONTAJE'`);
    const l = await pool.request().query(`
      select l.ancho_mm, l.tiempo_corte_min, l.ancho_bobina_m, l.alto_bobina_m,
             (select count(*) from dbo.SOL_TEJIDOS_MAESTRO_COSTE_ML c where c.ancho_mm = l.ancho_mm) as tejidos
      from dbo.SOL_TEJIDOS_LAMAS l order by l.ancho_mm`);
    const precio = p.recordset[0] || {};
    const montaje = pm.recordset[0] || {};
    res.status(200).send({
      precio_minuto: precio.valor, modificado: precio.modified, lamas: l.recordset,
      precio_minuto_montaje: montaje.valor === undefined ? null : montaje.valor, montaje_modificado: montaje.modified
    });
  } catch (err) {
    errorSql(err, res);
  }
}

/* POST /tejidos_maestro/precio_minuto { valor } — cambia el precio minuto de mano de obra
   y recalcula el coste ml de todos los tejidos */
async function precio_minuto(req, res) {
  const valor = decimal((req.body || {}).valor);
  if (valor === null || valor < 0) return res.status(400).send({ message: 'El precio minuto tiene que ser un número mayor o igual que 0' });
  let transaction;
  try {
    const pool = await sql.connect();
    transaction = new sql.Transaction(pool);
    await transaction.begin();
    await new sql.Request(transaction)
      .input('valor', sql.Decimal(10, 4), valor)
      .input('usuario', sql.Int, entero(req.user && req.user.sub))
      .query(`update dbo.SOL_TEJIDOS_PARAMETROS set valor = @valor, modified = getdate(), usuario = @usuario
              where clave = 'PRECIO_MINUTO_MO'`);
    const result = await new sql.Request(transaction).input('idrow', sql.Int, null).execute('sp_tejidos_maestro_calcular');
    await transaction.commit();
    res.status(200).send({ message: 'OK', costes_ml: result.recordset[0].costes_ml });
  } catch (err) {
    if (transaction) {
      try { await transaction.rollback(); } catch (e) { /* ya revertida */ }
    }
    errorSql(err, res);
  }
}

/* POST /tejidos_maestro/activo { ids: [...], activo } — dar de baja o reactivar */
async function activo(req, res) {
  const body = req.body || {};
  const ids = (body.ids || []).map(entero).filter(n => n !== null);
  if (ids.length === 0) return res.status(400).send({ message: 'Faltan los tejidos' });
  try {
    const pool = await sql.connect();
    const request = pool.request()
      .input('activo', sql.Bit, body.activo ? 1 : 0)
      .input('usuario', sql.Int, entero(req.user && req.user.sub));
    ids.forEach((id, i) => request.input('id' + i, sql.Int, id));
    const result = await request.query(`
      update dbo.SOL_TEJIDOS_MAESTRO set activo = @activo, modified = getdate(), usuario = @usuario
      where idrow in (${ids.map((id, i) => '@id' + i).join(', ')});
      select @@rowcount as filas`);
    res.status(200).send({ message: 'OK', filas: result.recordset[0].filas });
  } catch (err) {
    errorSql(err, res);
  }
}

/* GET /tejidos_maestro/tipos — catálogo de tipos, con cuántos tejidos usan cada uno */
async function tipos(req, res) {
  try {
    const pool = await sql.connect();
    const result = await pool.request().query(`
      select t.idrow, t.descripcion, t.activo,
             (select count(*) from dbo.SOL_TEJIDOS_MAESTRO m where m.tipo_tejido = t.idrow) as tejidos
      from dbo.SOL_TEJIDOS_TIPOS t
      order by t.descripcion`);
    res.status(200).send({ Table: result.recordset });
  } catch (err) {
    errorSql(err, res);
  }
}

/* POST /tejidos_maestro/tipos { idrow, descripcion, activo } — alta (idrow vacío) o modificación */
async function tipo_guardar(req, res) {
  const body = req.body || {};
  const idrow = entero(body.idrow) || 0;
  const descripcion = texto(body.descripcion, 50).toUpperCase();
  if (!descripcion) return res.status(400).send({ message: 'La descripción no puede estar vacía' });
  try {
    const pool = await sql.connect();
    const request = pool.request()
      .input('idrow', sql.Int, idrow)
      .input('descripcion', sql.VarChar(50), descripcion)
      .input('activo', sql.Bit, body.activo === false || body.activo === 0 ? 0 : 1)
      .input('usuario', sql.Int, entero(req.user && req.user.sub));
    let result;
    if (idrow > 0) {
      result = await request.query(`
        update dbo.SOL_TEJIDOS_TIPOS set descripcion = @descripcion, activo = @activo, modified = getdate(), usuario = @usuario
        where idrow = @idrow;
        select case when @@rowcount = 0 then null else @idrow end as idrow`);
      if (result.recordset[0].idrow === null) return res.status(404).send({ message: 'El tipo no existe' });
    } else {
      result = await request.query(`
        insert into dbo.SOL_TEJIDOS_TIPOS (descripcion, usuario) values (@descripcion, @usuario);
        select cast(scope_identity() as int) as idrow`);
    }
    res.status(200).send({ message: 'OK', idrow: result.recordset[0].idrow });
  } catch (err) {
    errorSql(err, res);
  }
}

/* GET /tejidos_maestro/series — tejidos del maestro agrupados por nombre + criterio, para la tarifa
   T2 del generador (script 32: una T2 vale para todos los colores de un tejido + criterio).
   coste_min / coste_max: si no coinciden, los colores tienen costes distintos y la tarifa usará uno.
   sql/sqlHoney/33: también los que no tienen criterio (HoneyComb); la pantalla los ofrece solo con la HoneyComb */
async function series(req, res) {
  try {
    const pool = await sql.connect();
    const result = await pool.request().query(`
      select m.nombre, m.criterio, count(*) as colores, min(m.coste_m2) as coste_min, max(m.coste_m2) as coste_max,
             min(t.descripcion) as tipo
      from dbo.SOL_TEJIDOS_MAESTRO m
      left join dbo.SOL_TEJIDOS_TIPOS t on t.idrow = m.tipo_tejido
      where m.activo = 1
      group by m.nombre, m.criterio
      order by m.nombre, m.criterio`);
    res.status(200).send({ Table: result.recordset });
  } catch (err) {
    errorSql(err, res);
  }
}

/* POST /tejidos_maestro/precio_minuto_montaje { valor } — precio minuto de montaje que la actualización
   múltiple de tarifas pone en las tarifas del generador (no recalcula nada aquí) */
async function precio_minuto_montaje(req, res) {
  const valor = decimal((req.body || {}).valor);
  if (valor === null || valor < 0) return res.status(400).send({ message: 'El precio minuto de montaje tiene que ser un número mayor o igual que 0' });
  try {
    const pool = await sql.connect();
    const r = await pool.request()
      .input('valor', sql.Decimal(10, 4), valor)
      .input('usuario', sql.Int, entero(req.user && req.user.sub))
      .query(`update dbo.SOL_TEJIDOS_PARAMETROS set valor = @valor, modified = getdate(), usuario = @usuario
              where clave = 'PRECIO_MINUTO_MONTAJE'`);
    if (!r.rowsAffected[0]) return res.status(400).send({ message: 'Falta el parámetro PRECIO_MINUTO_MONTAJE (script sqlTarifasActualizacion/01)' });
    res.status(200).send({ message: 'OK' });
  } catch (err) {
    errorSql(err, res);
  }
}

/* POST /tejidos_maestro/reverso { ids: [...], reverso } — marca o quita «reverso» en varios tejidos a la vez (sqlTejidos/04) */
async function reverso(req, res) {
  const body = req.body || {};
  const ids = [...new Set((body.ids || []).map(entero).filter(n => n !== null))];
  if (ids.length === 0) return res.status(400).send({ message: 'Faltan los tejidos' });
  try {
    const pool = await sql.connect();
    if (!await tieneReverso(pool)) return res.status(400).send({ message: SIN_REVERSO });
    let filas = 0;
    /* De 500 en 500 para no pasar del límite de parámetros de SQL Server */
    for (let i = 0; i < ids.length; i += 500) {
      const lote = ids.slice(i, i + 500);
      const request = pool.request()
        .input('reverso', sql.Bit, body.reverso ? 1 : 0)
        .input('usuario', sql.Int, entero(req.user && req.user.sub));
      lote.forEach((id, j) => request.input('id' + j, sql.Int, id));
      const r = await request.query(`
        update dbo.SOL_TEJIDOS_MAESTRO set reverso = @reverso, modified = getdate(), usuario = @usuario
        where idrow in (${lote.map((id, j) => '@id' + j).join(', ')}) and reverso <> @reverso;
        select @@rowcount as filas`);
      filas += r.recordset[0].filas;
    }
    res.status(200).send({ message: 'OK', filas });
  } catch (err) {
    errorSql(err, res);
  }
}

/* GET /tejidos_maestro/reverso_productos — interruptor por producto: en qué productos se ofrece la cara de los tejidos
   reversibles (SOL_TEJIDOS_REVERSO_PRODUCTO) */
async function reverso_productos(req, res) {
  try {
    const pool = await sql.connect();
    if (!await tieneReverso(pool)) return res.status(200).send({ Table: [], sin_script: true });
    const r = await pool.request().query(`
      select r.producto, p.descripcion, r.activo, r.modified, r.usuario
      from dbo.SOL_TEJIDOS_REVERSO_PRODUCTO r
      join dbo.SOL_ARTICULOS_PRODUCTOS p on p.idrow = r.producto
      order by r.producto`);
    res.status(200).send({ Table: r.recordset });
  } catch (err) {
    errorSql(err, res);
  }
}

/* POST /tejidos_maestro/reverso_productos { producto, activo } — enciende o apaga la cara en un producto.
   Solo el enrollable (1) y el cajón ZIP (6) están preparados (columna de cara, SP de alta, parámetro y reglas, pantalla):
   en el resto no se deja encender hasta prepararlo */
const PRODUCTOS_CON_CARA = [1, 6];
async function reverso_producto_guardar(req, res) {
  const body = req.body || {};
  const producto = entero(body.producto);
  const activo = body.activo === true || body.activo === 1;
  if (producto === null) return res.status(400).send({ message: 'Producto no válido' });
  if (activo && PRODUCTOS_CON_CARA.indexOf(producto) < 0) {
    return res.status(400).send({ message: 'Este producto todavía no está preparado para la cara del tejido (solo enrollable y cajón ZIP)' });
  }
  try {
    const pool = await sql.connect();
    if (!await tieneReverso(pool)) return res.status(400).send({ message: SIN_REVERSO });
    const r = await pool.request()
      .input('producto', sql.Int, producto)
      .input('activo', sql.Bit, activo ? 1 : 0)
      .input('usuario', sql.VarChar(100), texto(req.user && (req.user.email || req.user.name || req.user.sub), 100) || null)
      .query(`update dbo.SOL_TEJIDOS_REVERSO_PRODUCTO set activo = @activo, modified = getdate(), usuario = @usuario
              where producto = @producto;
              select @@rowcount as filas`);
    if (!r.recordset[0].filas) return res.status(404).send({ message: 'El producto no existe' });
    res.status(200).send({ message: 'OK' });
  } catch (err) {
    errorSql(err, res);
  }
}

module.exports = {
  reverso,
  reverso_productos,
  reverso_producto_guardar,
  precio_minuto_montaje,
  series,
  lista,
  guardar,
  calcular,
  ml,
  ml_config,
  precio_minuto,
  activo,
  tipos,
  tipo_guardar
};
