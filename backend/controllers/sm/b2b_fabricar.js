'use strict'

/*
 * Pasar un pedido B2B (SOL_B2B_PEDIDO / SOL_B2B_LINEA, contrato v3) a fabricación, como el botón "Iniciar fabricación"
 * de CortinaDecor. Plan validado por el usuario el 2026-12-16 (sql/sqlB2B/08 y 09):
 *
 *   POST /api/sm/b2b/pedido/:id/comprobar   hace todo en una transacción y la deshace: dice línea a línea si se puede fabricar
 *   POST /api/sm/b2b/pedido/:id/fabricar    lo mismo, pero confirma
 *
 * El pedido B2B se convierte en un pedido normal de SOL_PEDIDOS_COLA del cliente B2B (VENETIANS), con los SPs de alta del
 * configurador nuevo (acc_configurador.js: altaLineaEnr, altaLineaMini, altaLineaZip), se pasa a 500 (sp_pedido_estado,
 * igual que "Iniciar fabricación") y sp_fabricacion_generate lo fabrica con los motores v3 como cualquier pedido nuestro.
 * Después se ve en la pestaña "Otros" de Pedidos pendientes.
 *
 * Decisiones del usuario:
 *   - Precio: el del cliente. Las líneas se graban SIN precio (los SPs de alta exigen nuestra tarifa T1/T2 cuando lo
 *     llevan) y sp_b2b_precio_cliente pone el del cliente en las mismas columnas, con el desglose "Precio del cliente (B2B)".
 *   - Si una línea no se puede fabricar, no se fabrica ninguna.
 *   - Un solo paso: se crea el pedido y se pasa a 500.
 *   - Solo enrollable (1), Solar Mini (4) y cajón ZIP (6).
 *   - Campos que el configurador no tiene (se perderían en fabricación) => la línea no se puede fabricar.
 *   - Los pedidos de prueba también se pueden fabricar.
 *   - (2026-12-17) El "vista" A/B del cajón no es la vista del cajón (exterior/interior), es la cara del tejido: A = V (verso),
 *     B = R (reverso). Solo cuenta si el tejido es reversible (maestro, sqlTejidos/04); si no, se ignora. Un tejido
 *     reversible sin cara (enrollable, o cajón sin vista) va con V. La vista exterior/interior no se manda.
 *
 * Una línea no se puede fabricar si: no es de esos productos, tiene avisos de la recepción (opción no reconocida,
 * atributos adicionales, tejido sin encontrar...), trae un campo que el configurador no tiene, trae impresión digital
 * (no la recoge la recepción), ya está marcada como mecanizada a mano, o el SP de alta la rechaza (combinación, medidas...).
 */

const sql = require('mssql');
const HechoPor = require('../../services/hecho_por');
const Cfg = require('./acc_configurador');

const PRODUCTOS = { 1: 'Enrollable', 4: 'Solar Mini', 6: 'Cajón ZIP' };
const BLOQUE = { 1: 'nenr', 4: 'nmini', 6: 'nzip' };

/* Campos del contrato que el configurador nuevo no tiene: si llegan con valor, la línea no se fabrica */
const SIN_CONFIGURADOR = {
  1: ['nucleo_inteligente', 'panel_solar'],
  /* Solar Mini: la «caida» del contrato es un error de su Excel (siempre es la misma y el configurador no la tiene): se ignora
     (decisión del usuario, 2026-12-17) */
  4: [],
  6: ['nucleo_inteligente', 'panel_solar', 'cargador', 'bateria']
};

/* Campos del contrato que son id de una tabla SOL_ACC_* (la recepción ya guardó el id en "resolucion") */
const CAMPOS_ID = {
  1: ['sistema', 'accionamiento', 'tipo_cadena', 'altura', 'color_cadena', 'tipo_motor', 'modelo_motor', 'mando', 'cargador',
      'bateria', 'soporte', 'soporte_color', 'tapa', 'tapa_color', 'contrapeso', 'contrapeso_color'],
  4: ['junquillo', 'color_perfil', 'color_ral', 'color_cadena', 'color_tapa', 'guia', 'color_guia'],
  6: ['modelo_cajon', 'soporte', 'posicion_salida', 'color_cajon', 'tipo_motor', 'modelo_motor', 'mando', 'guia', 'color_guia',
      'contrapeso', 'color_contrapeso', 'lacado']
};

/* Posición del mecanismo: enrollable y cajón con el id de SOL_ARTICULOS_POSICIONMANDO, Solar Mini con el código corto */
const POSICION_ID = { DERECHA: 1, IZQUIERDA: 2 };
const POSICION_MINI = { DERECHA: 'DER', IZQUIERDA: 'IZQ' };
/* Caída del enrollable: id de SOL_ARTICULOS_SALIDATEJIDO */
const SALIDA_ID = { CASCADA: 1, PEGADO_PARED: 2 };
/* Frontal del cajón B2B -> cara del tejido reversible */
const CARA_FRONTAL = { A: 'V', B: 'R' };
const CARA_POR_DEFECTO = 'V';

function entero(v) {
  const n = parseInt(v, 10);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function json(texto, porDefecto) {
  if (texto === null || texto === undefined || texto === '') return porDefecto;
  try { return JSON.parse(texto); } catch (e) { return porDefecto; }
}

const vacio = (v) => v === null || v === undefined || String(v).trim() === '';
const mayus = (v) => String(v === null || v === undefined ? '' : v).trim().toUpperCase();

/*
 * Línea del configurador nuevo a partir de la línea B2B. Devuelve { l } o { motivo } si no se puede fabricar
 * (sin llegar a la BD).
 */
function convertirLinea(b) {
  const tipo = Number(b.tipo_cortina);
  if (!PRODUCTOS[tipo]) return { motivo: `${b.producto || 'Producto ' + (b.tipo_cortina || '?')}: de momento solo se fabrican enrollable, Solar Mini y cajón ZIP` };
  if (Number(b.estado) === 1) return { motivo: 'Está marcada como mecanizada a mano: desmárcala para fabricarla' };
  const avisos = json(b.avisos, []);
  if (avisos.length) return { motivo: 'Tiene avisos de la recepción: ' + avisos.join(' · ') };

  const p = json(b.parametros, {});
  const n = p[BLOQUE[tipo]] || {};
  if (Array.isArray(p.atributos) && p.atributos.length) {
    return { motivo: 'Trae atributos adicionales: ' + p.atributos.map(a => a && a.nombre).filter(Boolean).join(', ') };
  }
  if (p.impresion) return { motivo: 'Trae impresión digital: de momento no se fabrica desde el B2B' };
  const sobran = SIN_CONFIGURADOR[tipo].filter(c => !vacio(n[c]));
  if (sobran.length) return { motivo: 'Trae ' + sobran.join(', ') + ', que el configurador no tiene: no saldría en fabricación' };
  if (!entero(b.tejido_id)) return { motivo: 'Sin tejido del maestro (nombre y color no encontrados)' };

  /* ids que guardó la recepción; un campo con valor y sin id no se puede fabricar */
  const res = {};
  json(b.resolucion, []).forEach(r => { if (r && r.campo) res[r.campo] = r; });
  const ids = {};
  for (const campo of CAMPOS_ID[tipo]) {
    if (vacio(n[campo])) continue;
    const r = res[campo];
    if (!r || !r.ok || !entero(r.id)) return { motivo: `${campo}: "${n[campo]}" sin opción del configurador` };
    ids[campo] = entero(r.id);
  }
  const posicion = mayus(n.posicion_mecanismo);
  if (posicion && !POSICION_ID[posicion]) return { motivo: `posicion_mecanismo: "${n.posicion_mecanismo}" no válida` };

  const comun = {
    TipoCortina: tipo,
    cantidad: b.cantidad,
    codeCentro: 1,
    impresion: 0,
    instrucciones: b.observaciones || null,
    estancia_id: -1,
    estancia_obs: b.estancia || null
  };

  if (tipo === 1) {
    const caida = mayus(n.caida);
    if (caida && !SALIDA_ID[caida]) return { motivo: `caida: "${n.caida}" no válida` };
    return {
      l: Object.assign(comun, {
        ancho: b.ancho, alto: b.alto,
        nacc: Object.assign({}, ids, { cadena_longitud: vacio(n.cadena_longitud) ? null : n.cadena_longitud, tejido: entero(b.tejido_id) }),
        /* pasos del modelo antiguo, como el configurador nuevo (el tubo lo pone el motor) */
        acc_tubo_id: -1, acc_posicion_id: POSICION_ID[posicion] || -1, tej_tipo_id: -1, tej_color_id: -1,
        tej_salida_id: SALIDA_ID[caida] || -1, Tipo1_Cajon: -1, Tipo1_Guia: -1
      })
    };
  }
  if (tipo === 4) {
    return {
      l: Object.assign(comun, {
        ancho: b.ancho_cristal, alto: b.alto_cristal,
        nmini: Object.assign({}, ids, {
          ancho_cristal: b.ancho_cristal, alto_cristal: b.alto_cristal,
          ancho_exterior: b.ancho_exterior, alto_exterior: b.alto_exterior,
          altura_cadena: vacio(n.altura_cadena) ? null : n.altura_cadena,
          posicion: POSICION_MINI[posicion] || '', tejido: entero(b.tejido_id)
        })
      })
    };
  }
  return {
    l: Object.assign(comun, {
      ancho: b.ancho, alto: b.alto,
      nzip: Object.assign({}, ids, { posicion: POSICION_ID[posicion] || null, tejido: entero(b.tejido_id) }),
      /* cara pedida por el frontal (A/B); grabarLinea decide si se usa */
      cara_pedida: CARA_FRONTAL[mayus(n.vista)] || null
    })
  };
}

/* sqlTejidos/04: ¿el tejido de la línea pide cara (reversible y con el interruptor del producto activo)? Sin el script, no */
async function tejidoPideCara(t, tejido, producto) {
  if (!tejido) return false;
  const r = await new sql.Request(t).input('tejido', sql.Int, tejido).input('producto', sql.Int, producto).query(
    `select case when object_id('dbo.fn_tejido_cara_valida') is null then 0
                 when dbo.fn_tejido_cara_valida(@tejido, @producto, null) = 1 then 0 else 1 end as pide`);
  return r.recordset[0].pide === 1;
}

/* Graba una línea ya convertida (sin precio) y le pone el precio del cliente. Devuelve null si va bien o el motivo */
async function grabarLinea(pool, t, doc, idPedido, b, l) {
  const sinPrecio = { unitario: null, columnas: null, desglose: null, tipo_tarifa: null, c1_columnas: null, c1_total: null };
  const tipo = l.TipoCortina;
  let r, errores;
  /* cara del tejido: la del frontal (cajón) o V por defecto, solo si el tejido es reversible */
  const bloque = tipo === 1 ? l.nacc : tipo === 6 ? l.nzip : null;
  if (bloque && await tejidoPideCara(t, bloque.tejido, tipo)) bloque.tejido_cara = l.cara_pedida || CARA_POR_DEFECTO;
  if (tipo === 1) {
    r = await Cfg.altaLineaEnr(pool, t, doc, idPedido, l, sinPrecio);
    errores = Cfg.ERRORES_LINEA;
  } else if (tipo === 4) {
    const errorM = await Cfg.prepararMedidasMini(pool, l);
    if (errorM) return errorM;
    r = await Cfg.altaLineaMini(t, doc, idPedido, l, sinPrecio);
    errores = Cfg.ERRORES_MINI;
  } else {
    r = await Cfg.altaLineaZip(t, doc, idPedido, l, sinPrecio);
    errores = Cfg.ERRORES_ZIP;
  }
  const idLinea = r.returnValue;
  if (!(idLinea > 0)) return errores[String(idLinea)] || `El alta la rechaza (código ${idLinea})`;

  const precio = Number(b.precio);
  if (!(precio >= 0) || b.precio === null || b.precio === undefined) return 'Sin precio del cliente';
  const rp = await new sql.Request(t)
    .input('tipo', sql.Int, tipo)
    .input('linea_id', sql.Int, idLinea)
    .input('precio', sql.Decimal(12, 2), precio)
    .execute('sp_b2b_precio_cliente');
  if (rp.returnValue !== 1) return 'No se ha podido poner el precio del cliente';
  return null;
}

/*
 * Comprueba (confirmar = false) o fabrica (confirmar = true). Responde
 *   { fabricable, pedido_cola, lineas: [{ idrow, linea, ok, motivo }] }
 */
async function procesar(req, res, confirmar) {
  const id = entero(req.params.id);
  if (id === null) return res.status(400).send({ message: 'Pedido no válido' });

  let t;
  try {
    const pool = await sql.connect();
    const d = await pool.request().input('id', sql.Int, id).execute('sp_b2b_pedido_detalle');
    const cab = d.recordsets[0][0];
    if (!cab) return res.status(404).send({ message: 'El pedido no existe' });
    if (cab.pedido_cola) return res.status(400).send({ message: `Ya está en fabricación (pedido ${cab.pedido_cola})` });
    if (cab.estado === -1) return res.status(400).send({ message: 'El pedido está cancelado' });
    if (cab.estado === 2) return res.status(400).send({ message: 'El pedido llegó con errores de formato: no se puede fabricar' });
    const lineasB2B = d.recordsets[1] || [];
    if (!lineasB2B.length) return res.status(400).send({ message: 'El pedido no tiene líneas' });

    const resultado = lineasB2B.map(b => ({ idrow: b.idrow, linea: b.linea, ok: false, motivo: null }));
    const convertidas = lineasB2B.map((b, i) => {
      const c = convertirLinea(b);
      if (c.motivo) resultado[i].motivo = c.motivo;
      return c.l || null;
    });

    /* Todo en una transacción: en la comprobación (o si algo falla) se deshace */
    t = new sql.Transaction(pool);
    await t.begin();
    const doc = Cfg.DOCUMENTOS.pedido;
    const referencia = String(cab.pedido || '').substring(0, 255);
    const c = await new sql.Request(t)
      .input('cliente', sql.Int, cab.cliente)
      .input('referencia', sql.VarChar(255), referencia)
      .output(doc.ref, sql.VarChar(255))
      .execute(doc.cabecera);
    const idPedido = c.returnValue;
    if (!(idPedido > 0)) {
      await t.rollback(); t = null;
      return res.status(400).send({
        message: idPedido === -2
          ? 'El cliente no tiene enrollable, Solar Mini ni cajón ZIP con motor NUEVO en su perfil (sqlB2B/09)'
          : 'No se ha podido crear el pedido'
      });
    }

    /* Cada línea convertida contra su SP de alta: así la comprobación dice todo lo que fallaría */
    let roto = false;
    for (let i = 0; i < lineasB2B.length; i++) {
      if (!convertidas[i]) continue;
      if (roto) { resultado[i].motivo = 'Sin comprobar: ha fallado una línea anterior'; continue; }
      try {
        const motivo = await grabarLinea(pool, t, doc, idPedido, lineasB2B[i], convertidas[i]);
        if (motivo) resultado[i].motivo = motivo; else resultado[i].ok = true;
      } catch (err) {
        /* un error de SQL puede haber abortado la transacción: no se sigue */
        console.error(err);
        resultado[i].motivo = 'Error al grabar la línea: ' + (err.message || err);
        roto = true;
      }
    }
    const fabricable = resultado.every(r => r.ok);

    if (!confirmar || !fabricable) {
      try { await t.rollback(); } catch (e) { /* ya deshecha */ }
      t = null;
      return res.status(200).send({ fabricable, pedido_cola: null, lineas: resultado });
    }

    await HechoPor.guardar('pedido', idPedido, req, t);
    /* como "Iniciar fabricación" (/bestellung_zustand) */
    await new sql.Request(t)
      .input('idrow', sql.Int, idPedido)
      .input('estado', sql.Int, 500)
      .input('cliente', sql.Int, cab.cliente)
      .execute('sp_pedido_estado');
    const f = await new sql.Request(t)
      .input('id', sql.Int, id)
      .input('pedido_cola', sql.Int, idPedido)
      .input('usuario', sql.VarChar(255), (HechoPor.usuarioTexto(req) || '').substring(0, 255) || null)
      .execute('sp_b2b_pedido_fabricado');
    if (f.returnValue !== 1) {
      await t.rollback(); t = null;
      return res.status(400).send({ message: 'Otra persona lo ha mandado a fabricar a la vez: vuelve a abrir el pedido' });
    }
    await t.commit(); t = null;
    res.status(200).send({ fabricable: true, pedido_cola: idPedido, lineas: resultado });
  } catch (err) {
    if (t) { try { await t.rollback(); } catch (e) { /* ya deshecha */ } }
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

function comprobar(req, res) { return procesar(req, res, false); }
function fabricar(req, res) { return procesar(req, res, true); }

module.exports = { comprobar, fabricar, convertirLinea, grabarLinea };
