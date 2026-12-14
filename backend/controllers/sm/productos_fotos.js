'use strict'

const sql = require('mssql');
const sharp = require('sharp');

/*
 * Fotos de ambiente de los productos del configurador nuevo (rediseño, fase 3), tabla SOL_ACC_PRODUCTO_FOTO
 * (sql/sqlFotosAmbiente/01). Una foto por tipo de producto, igual para todos los clientes.
 * Pantalla: Configuración → Productos → «Foto de ambiente» (routes/setup/accionamientos-nuevo/foto-ambiente).
 * Configurador: columna izquierda de manza/config-nuevo.
 * Al subirla se reduce a JPG de 1600 px como máximo.
 */

const TIPOS = [1, 2, 3, 4, 6, 7];
const LADO_MAX = 1600;

/* tipo de la URL; null si no es un producto con foto */
function tipoDe(params) {
  const n = Number(params.tipo);
  return TIPOS.indexOf(n) === -1 ? null : n;
}

function texto(valor, max) {
  const s = String(valor === null || valor === undefined ? '' : valor).trim().substring(0, max);
  return s || null;
}

/* GET /productos_fotos/info/:tipo — { version, pie, pie_pt, ancho, alto, bytes, nombre } o { version: null }.
   Sin sesión. La versión (fecha de modificación) va en la URL de la imagen para que la caché no sirva una vieja. */
async function info(req, res) {
  const tipo = tipoDe(req.params);
  if (tipo === null) return res.status(400).send({ message: 'Producto no válido' });
  try {
    const pool = await sql.connect();
    const result = await pool.request()
      .input('tipo', sql.Int, tipo)
      .query(`select modified, pie, pie_pt, ancho, alto, bytes, nombre_original
              from dbo.SOL_ACC_PRODUCTO_FOTO where tipo = @tipo`);
    if (!result.recordset.length) return res.status(200).send({ version: null });
    const f = result.recordset[0];
    res.status(200).send({
      version: new Date(f.modified).getTime(),
      pie: f.pie, pie_pt: f.pie_pt,
      ancho: f.ancho, alto: f.alto, bytes: f.bytes, nombre: f.nombre_original
    });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* GET /productos_fotos/todas — [{ tipo, version, pie, pie_pt }] de los productos con foto. Sin sesión: la pide el configurador */
async function todas(req, res) {
  try {
    const pool = await sql.connect();
    const result = await pool.request()
      .query(`select tipo, modified, pie, pie_pt from dbo.SOL_ACC_PRODUCTO_FOTO order by tipo`);
    res.status(200).send(result.recordset.map(f => ({
      tipo: f.tipo, version: new Date(f.modified).getTime(), pie: f.pie, pie_pt: f.pie_pt
    })));
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* GET /productos_fotos/imagen/:tipo — la foto (sin sesión: se usa en <img>) */
async function imagen(req, res) {
  const tipo = tipoDe(req.params);
  if (tipo === null) return res.status(400).send({ message: 'Producto no válido' });
  try {
    const pool = await sql.connect();
    const result = await pool.request()
      .input('tipo', sql.Int, tipo)
      .query(`select imagen, content_type from dbo.SOL_ACC_PRODUCTO_FOTO where tipo = @tipo`);
    if (!result.recordset.length) return res.status(404).send({ message: 'la foto no existe' });
    const fila = result.recordset[0];
    res.set('Content-Type', fila.content_type);
    res.set('Cache-Control', req.query.v ? 'public, max-age=31536000, immutable' : 'no-cache');
    res.status(200).send(fila.imagen);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* POST /productos_fotos/imagen/:tipo — { base64, filename, pie, pie_pt }: crea o cambia la foto */
async function subir(req, res) {
  const tipo = tipoDe(req.params);
  if (tipo === null) return res.status(400).send({ message: 'Producto no válido' });
  const base64 = String((req.body && req.body.base64) || '').replace(/^data:[^;]+;base64,/, '');
  if (!base64) return res.status(400).send({ message: 'No se recibió la foto' });

  let reducida;
  try {
    reducida = await sharp(Buffer.from(base64, 'base64'))
      .rotate()
      .resize(LADO_MAX, LADO_MAX, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
  } catch (err) {
    return res.status(400).send({ message: 'El fichero no es una imagen válida (JPG, PNG, TIF, WEBP...)' });
  }

  try {
    const pool = await sql.connect();
    await pool.request()
      .input('tipo', sql.Int, tipo)
      .input('imagen', sql.VarBinary(sql.MAX), reducida.data)
      .input('nombre', sql.NVarChar(255), texto(req.body.filename, 255))
      .input('ancho', sql.Int, reducida.info.width)
      .input('alto', sql.Int, reducida.info.height)
      .input('bytes', sql.Int, reducida.data.length)
      .input('pie', sql.NVarChar(200), texto(req.body.pie, 200))
      .input('pie_pt', sql.NVarChar(200), texto(req.body.pie_pt, 200))
      .input('usuario', sql.VarChar(100), texto(req.user && req.user.email, 100))
      .query(`
        update dbo.SOL_ACC_PRODUCTO_FOTO
        set imagen = @imagen, content_type = 'image/jpeg', nombre_original = @nombre, ancho = @ancho, alto = @alto,
            bytes = @bytes, pie = @pie, pie_pt = @pie_pt, usuario = @usuario, modified = getdate()
        where tipo = @tipo;
        if @@rowcount = 0
          insert into dbo.SOL_ACC_PRODUCTO_FOTO (tipo, imagen, content_type, nombre_original, ancho, alto, bytes, pie, pie_pt, usuario)
          values (@tipo, @imagen, 'image/jpeg', @nombre, @ancho, @alto, @bytes, @pie, @pie_pt, @usuario);`);
    res.status(200).send({ message: 'OK', ancho: reducida.info.width, alto: reducida.info.height, bytes: reducida.data.length });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* POST /productos_fotos/pie/:tipo — { pie, pie_pt }: cambia solo el pie de foto */
async function pie(req, res) {
  const tipo = tipoDe(req.params);
  if (tipo === null) return res.status(400).send({ message: 'Producto no válido' });
  try {
    const pool = await sql.connect();
    const result = await pool.request()
      .input('tipo', sql.Int, tipo)
      .input('pie', sql.NVarChar(200), texto(req.body && req.body.pie, 200))
      .input('pie_pt', sql.NVarChar(200), texto(req.body && req.body.pie_pt, 200))
      .input('usuario', sql.VarChar(100), texto(req.user && req.user.email, 100))
      .query(`update dbo.SOL_ACC_PRODUCTO_FOTO set pie = @pie, pie_pt = @pie_pt, usuario = @usuario, modified = getdate()
              where tipo = @tipo`);
    if (!result.rowsAffected[0]) return res.status(400).send({ message: 'Suba antes la foto' });
    res.status(200).send({ message: 'OK' });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* DELETE /productos_fotos/imagen/:tipo */
async function borrar(req, res) {
  const tipo = tipoDe(req.params);
  if (tipo === null) return res.status(400).send({ message: 'Producto no válido' });
  try {
    const pool = await sql.connect();
    await pool.request()
      .input('tipo', sql.Int, tipo)
      .query(`delete from dbo.SOL_ACC_PRODUCTO_FOTO where tipo = @tipo`);
    res.status(200).send({ message: 'OK' });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

module.exports = { todas, info, imagen, subir, pie, borrar };
