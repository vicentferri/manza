'use strict'

const sql = require('mssql');
const bcrypt = require('bcrypt-nodejs');
const Auth = require('../../middlewares/authenticated');

/*
 * Control de las tarifas del generador (SOL_TARIFAS_SIMULATE): observaciones, firma del jefe, creación y
 * última actualización múltiple, con el registro de todo en SOL_TARIFAS_SIMULATE_LOG.
 * BD: sql/sqlTarifasControl (01 y 02). Los triggers apuntan el alta, quitan la firma cuando cambia
 * la tarifa (datos, artículos o tiempos) y apuntan la actualización múltiple; aquí se pone el usuario.
 * Con el 02, los cambios hechos desde la ficha se apuntan con su detalle (ejecutarConUsuario).
 * Firma: solo los usuarios de FIRMA_USUARIOS y con la contraseña de FIRMA_CLAVE (hash bcrypt), en
 * SOL_TARIFAS_CONTROL_PARAMETROS.
 */

/* El token no lleva el id del usuario (services/jwt.js pone sub = user._id, que no existe): se busca
   el usuario interno (USERS) por el email del token */
async function usuarioDe(pool, user) {
  const email = String((user && user.email) || '').trim();
  if (!email) return null;
  const r = await pool.request().input('email', sql.VarChar(200), email)
    .query(`select top 1 IDROW as idrow from dbo.USERS where EMAIL = @email or USERNAME = @email order by IDROW`);
  return r.recordset.length ? r.recordset[0].idrow : null;
}

function entero(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

async function parametro(pool, clave) {
  const r = await pool.request().input('clave', sql.VarChar(50), clave)
    .query(`select valor from dbo.SOL_TARIFAS_CONTROL_PARAMETROS where clave = @clave`);
  return r.recordset.length ? r.recordset[0].valor : null;
}

async function puedeFirmar(pool, user) {
  const email = String((user && user.email) || '').trim().toLowerCase();
  if (!email) return false;
  const lista = String(await parametro(pool, 'FIRMA_USUARIOS') || '').toLowerCase().split(';').map(e => e.trim());
  return lista.indexOf(email) !== -1;
}

function error500(err, res) {
  console.error(err);
  return res.status(500).send({ message: 'KO' });
}

const NOMBRE = (alias) => `nullif(ltrim(rtrim(isnull(${alias}.NAME, '') + ' ' + isnull(${alias}.SURNAME, ''))), '')`;

/* GET /tarifa_control/:idrow — datos de control, si el usuario puede firmar y el registro */
async function control(req, res) {
  const idrow = entero(req.params.idrow);
  if (!idrow) return res.status(400).send({ message: 'Tarifa no válida' });
  try {
    const pool = await sql.connect();
    const t = await pool.request().input('idrow', sql.Int, idrow).query(`
      select t.idrow, t.nombre, t.observaciones, t.obs_fecha, ${NOMBRE('uo')} as obs_nombre,
             t.firma_fecha, ${NOMBRE('uf')} as firma_nombre,
             t.creada_fecha, ${NOMBRE('uc')} as creada_nombre,
             t.act_fecha, ${NOMBRE('ua')} as act_nombre, t.act_id, a.nombre as act_lote
      from dbo.SOL_TARIFAS_SIMULATE t
      left join dbo.USERS uo on uo.IDROW = t.obs_usuario
      left join dbo.USERS uf on uf.IDROW = t.firma_usuario
      left join dbo.USERS uc on uc.IDROW = t.creada_usuario
      left join dbo.USERS ua on ua.IDROW = t.act_usuario
      left join dbo.SOL_TARIFAS_ACT a on a.id = t.act_id
      where t.idrow = @idrow`);
    if (!t.recordset.length) return res.status(404).send({ message: 'La tarifa no existe' });
    const r = await pool.request().input('idrow', sql.Int, idrow).query(`
      select l.id, l.evento, l.fecha, ${NOMBRE('u')} as usuario_nombre, l.detalle, l.act_id
      from dbo.SOL_TARIFAS_SIMULATE_LOG l
      left join dbo.USERS u on u.IDROW = l.usuario
      where l.idrow = @idrow
      order by l.fecha desc, l.id desc`);
    res.status(200).send({
      tarifa: t.recordset[0],
      registro: r.recordset,
      puede_firmar: await puedeFirmar(pool, req.user)
    });
  } catch (err) {
    error500(err, res);
  }
}

/* POST /tarifa_control/observaciones { idrow, observaciones } */
async function observaciones(req, res) {
  const body = req.body || {};
  const idrow = entero(body.idrow);
  if (!idrow) return res.status(400).send({ message: 'Tarifa no válida' });
  const texto = String(body.observaciones || '').trim();
  if (texto.length > 2000) return res.status(400).send({ message: 'Las observaciones no pueden tener más de 2.000 caracteres' });
  try {
    const pool = await sql.connect();
    const usuario = await usuarioDe(pool, req.user);
    const r = await pool.request()
      .input('idrow', sql.Int, idrow)
      .input('texto', sql.NVarChar(2000), texto || null)
      .input('usuario', sql.Int, usuario)
      .query(`
        set xact_abort on
        declare @existe bit = 0, @antes nvarchar(2000)
        select @existe = 1, @antes = observaciones from dbo.SOL_TARIFAS_SIMULATE where idrow = @idrow
        if @existe = 0 begin select -1 as resultado return end
        if isnull(@antes, N'') = isnull(@texto, N'') begin select 0 as resultado return end
        begin tran
        update dbo.SOL_TARIFAS_SIMULATE set observaciones = @texto, obs_fecha = getdate(), obs_usuario = @usuario
        where idrow = @idrow
        insert into dbo.SOL_TARIFAS_SIMULATE_LOG (idrow, evento, usuario, detalle)
        values (@idrow, 'OBSERVACIONES', @usuario, N'Antes: ' + isnull(nullif(@antes, N''), N'(vacías)'))
        commit
        select 1 as resultado`);
    const resultado = r.recordset[0].resultado;
    if (resultado === -1) return res.status(404).send({ message: 'La tarifa no existe' });
    res.status(200).send({ message: resultado === 1 ? 'OK' : 'SIN CAMBIOS' });
  } catch (err) {
    error500(err, res);
  }
}

/* POST /tarifa_control/firmar { idrow, clave } — solo los usuarios de FIRMA_USUARIOS, con la contraseña */
async function firmar(req, res) {
  const body = req.body || {};
  const idrow = entero(body.idrow);
  if (!idrow) return res.status(400).send({ message: 'Tarifa no válida' });
  try {
    const pool = await sql.connect();
    if (!(await puedeFirmar(pool, req.user))) return res.status(403).send({ message: 'Tu usuario no puede firmar tarifas' });
    const hash = await parametro(pool, 'FIRMA_CLAVE');
    let correcta = false;
    try { correcta = !!hash && bcrypt.compareSync(String(body.clave || ''), hash); } catch (e) { correcta = false; }
    if (!correcta) return res.status(400).send({ message: 'La contraseña de la firma no es correcta' });
    const usuario = await usuarioDe(pool, req.user);
    const r = await pool.request()
      .input('idrow', sql.Int, idrow)
      .input('usuario', sql.Int, usuario)
      .query(`
        set xact_abort on
        if not exists (select 1 from dbo.SOL_TARIFAS_SIMULATE where idrow = @idrow) begin select -1 as resultado return end
        if exists (select 1 from dbo.SOL_TARIFAS_SIMULATE where idrow = @idrow and firma_fecha is not null) begin select 0 as resultado return end
        begin tran
        update dbo.SOL_TARIFAS_SIMULATE set firma_fecha = getdate(), firma_usuario = @usuario
        where idrow = @idrow and firma_fecha is null
        insert into dbo.SOL_TARIFAS_SIMULATE_LOG (idrow, evento, usuario) values (@idrow, 'FIRMADA', @usuario)
        commit
        select 1 as resultado`);
    const resultado = r.recordset[0].resultado;
    if (resultado === -1) return res.status(404).send({ message: 'La tarifa no existe' });
    if (resultado === 0) return res.status(400).send({ message: 'La tarifa ya está firmada' });
    res.status(200).send({ message: 'OK' });
  } catch (err) {
    error500(err, res);
  }
}

/* POST /tarifa_control/quitar_firma { idrow } — los mismos usuarios que pueden firmar */
async function quitarFirma(req, res) {
  const idrow = entero((req.body || {}).idrow);
  if (!idrow) return res.status(400).send({ message: 'Tarifa no válida' });
  try {
    const pool = await sql.connect();
    if (!(await puedeFirmar(pool, req.user))) return res.status(403).send({ message: 'Tu usuario no puede quitar firmas' });
    const usuario = await usuarioDe(pool, req.user);
    const r = await pool.request()
      .input('idrow', sql.Int, idrow)
      .input('usuario', sql.Int, usuario)
      .query(`
        set xact_abort on
        if not exists (select 1 from dbo.SOL_TARIFAS_SIMULATE where idrow = @idrow and firma_fecha is not null) begin select 0 as resultado return end
        begin tran
        declare @f table (firma_fecha datetime, firma_usuario int)
        update dbo.SOL_TARIFAS_SIMULATE set firma_fecha = null, firma_usuario = null
        output deleted.firma_fecha, deleted.firma_usuario into @f
        where idrow = @idrow and firma_fecha is not null
        insert into dbo.SOL_TARIFAS_SIMULATE_LOG (idrow, evento, usuario, detalle)
        select @idrow, 'FIRMA QUITADA', @usuario,
               N'Firma anterior de ' + isnull(dbo.fn_tarifas_control_usuario(firma_usuario), N'usuario desconocido')
        from @f
        commit
        select 1 as resultado`);
    if (r.recordset[0].resultado === 0) return res.status(400).send({ message: 'La tarifa no está firmada' });
    res.status(200).send({ message: 'OK' });
  } catch (err) {
    error500(err, res);
  }
}

/* La llaman tarifas.js (Simulation y clonate) después de dar de alta una tarifa: pone el usuario en la tarifa
   y en su evento CREADA (el trigger del alta no lo sabe). No falla nunca: si algo va mal, solo lo apunta en
   la consola, para no estropear el alta */
async function marcarCreada(req, idrow, detalle) {
  try {
    const id = entero(idrow);
    if (!id) return;
    const pool = await sql.connect();
    const usuario = await usuarioDe(pool, Auth.usuarioOpcional(req));
    await pool.request()
      .input('idrow', sql.Int, id)
      .input('usuario', sql.Int, usuario)
      .input('detalle', sql.NVarChar(400), detalle || null)
      .query(`
        update dbo.SOL_TARIFAS_SIMULATE set creada_usuario = @usuario where idrow = @idrow and creada_usuario is null
        update dbo.SOL_TARIFAS_SIMULATE_LOG set usuario = isnull(usuario, @usuario), detalle = isnull(detalle, @detalle)
        where idrow = @idrow and evento = 'CREADA'`);
  } catch (err) {
    console.error('marcarCreada', idrow, err && err.message);
  }
}

/* sqlTarifasControl/02: ejecuta un procedimiento de la ficha de la tarifa con el usuario en CONTEXT_INFO,
   para que los triggers apunten en el registro qué cambia, quién y con qué lote (un lote por llamada).
   El contexto se pone y se quita en la misma llamada (también si el procedimiento falla). Se usa como
   request.execute: cb(err, result), con result.returnValue y los recordsets del procedimiento.
   Sin usuario (o si falla buscarlo) se ejecuta como siempre: el cambio se hace igual, sin detalle. */
function ejecutarConUsuario(req, request, procedimiento, cb) {
  (async () => {
    const pool = await sql.connect();
    return usuarioDe(pool, Auth.usuarioOpcional(req));
  })()
    .catch(err => {
      console.error('ejecutarConUsuario', procedimiento, err && err.message);
      return null;
    })
    .then(usuario => {
      if (!usuario) return request.execute(procedimiento, cb);
      const llamada = Object.keys(request.parameters).map(n => `@${n} = @${n}`).join(', ');
      request.input('ctrl_usuario', sql.Int, usuario);
      request.query(`
        declare @ctrl_retorno int,
                @ctrl_contexto varbinary(128) = cast('TARIFAS_CTRL' as varbinary(12)) + cast(@ctrl_usuario as varbinary(4)) +
                                                cast(abs(checksum(newid())) as varbinary(4)) + cast(getdate() as varbinary(8));
        set context_info @ctrl_contexto;
        begin try
          exec @ctrl_retorno = dbo.${procedimiento} ${llamada};
        end try
        begin catch
          set context_info 0x;
          throw;
        end catch
        set context_info 0x;
        select @ctrl_retorno as ctrl_retorno;`, (err, result) => {
        if (err) return cb(err);
        const sets = result.recordsets || [];
        const ultimo = sets.length ? sets[sets.length - 1] : [];
        result.returnValue = ultimo.length ? ultimo[0].ctrl_retorno : null;
        result.recordsets = sets.slice(0, -1);
        result.recordset = result.recordsets[0];
        cb(null, result);
      });
    });
}

module.exports = {
  control,
  observaciones,
  firmar,
  quitarFirma,
  marcarCreada,
  ejecutarConUsuario
};
