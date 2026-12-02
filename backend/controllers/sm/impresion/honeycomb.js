'use strict'

/* Bloque de la HoneyComb (tipo 7) para la impresión en PDF del pedido o presupuesto (documento.js).
   Una sola tabla con una fila por línea del documento y la fila de total. */

const sql = require('mssql');
const c = require('./comun');

// Código del tejido HoneyComb de siempre (el de Leroy): el mismo para todas las líneas de siempre
const CODIGO_TEJIDO = '48007280';

/* Código de una línea: la HoneyComb nueva, el del cliente para su tejido (o nada); la de siempre, el de siempre */
function codigoLinea(l) {
  return l.nhc_tejido_id !== null && l.nhc_tejido_id !== undefined ? (l.codigo_cliente || '') : CODIGO_TEJIDO;
}

// Vista con las líneas HoneyComb ya resueltas (textos de tejido, color y accionamiento) y su orden
const LINEAS = {
  pedido: { vista: 'dbo.vw_report_bestellung_lines_7', orden: 'v.linea, v.id', tabla: 'dbo.SOL_PEDIDOS_COLA_TIPO_7', cabecera: 'dbo.SOL_PEDIDOS_COLA' },
  presupuesto: { vista: 'dbo.vw_reports_budget_lines_7', orden: 'v.id', tabla: 'dbo.SOL_PRESUPUESTOS_COLA_TIPO_7', cabecera: 'dbo.SOL_PRESUPUESTOS_COLA' }
};

const COLUMNAS = ['Producto', 'Color tejido', 'Código', 'Color mecanismo', 'Accionamiento', 'Ancho cm', 'Alto cm',
  'Cantidad', 'C1', 'PVP'];

async function leerLineas(pool, doc, id) {
  const lineas = LINEAS[doc.nombre];
  const r = await pool.request()
    .input('id', sql.Int, id)
    .query(
      /* sql/sqlHoney/32-35: la HoneyComb nueva (nhc_tejido_id) lleva el código del tejido del cliente (CFG_CLIENTE_CODIGO,
         Productos → Perfiles de cliente → Códigos); la de siempre, el 48007280 de siempre */
      'select v.ancho, v.alto, v.cantidad, v.tej_tipo_text, v.tej_color_text, v.color_perfil_text, ' +
      '  v.hc_accionamiento_text, v.T7_PVP, v.T7_PVP_C1, t.nhc_tejido_id, cc.codigo as codigo_cliente ' +
      'from ' + lineas.vista + ' v ' +
      'left join ' + lineas.tabla + ' t on t.id = v.id ' +
      'left join dbo.CFG_CLIENTE_CODIGO cc on cc.ambito = \'TEJIDO\' and cc.catalogo = \'HC\' ' +
      '  and cc.clave = cast(t.nhc_tejido_id as varchar(20)) ' +
      '  and cc.cliente = (select CLIENTE from ' + lineas.cabecera + ' where IDROW = @id) ' +
      'where v.IDROW = @id order by ' + lineas.orden
    );
  return r.recordset;
}

/* Bloque de la HoneyComb del documento, o null si no tiene HoneyComb.
   Devuelve { secciones, precio, c1 } con los totales en céntimos (c1 = null si alguna línea no lo tiene). */
async function leer(pool, doc, id) {
  const lineas = await leerLineas(pool, doc, id);
  if (!lineas.length) return null;

  let precio = 0;
  let c1 = 0;
  const filas = lineas.map(function (l) {
    const precioLinea = c.centimos(l.T7_PVP);
    const c1Linea = c.centimosC1(l.T7_PVP_C1);
    precio += precioLinea;
    c1 = c1 === null || c1Linea === null ? null : c1 + c1Linea;
    return [
      { valor: 'HoneyComb' + (c.texto(l.tej_tipo_text) ? ' - ' + c.texto(l.tej_tipo_text) : ''), clase: 'producto' },
      { valor: c.texto(l.tej_color_text) },
      { valor: codigoLinea(l) },
      { valor: c.texto(l.color_perfil_text) },
      { valor: c.texto(l.hc_accionamiento_text) },
      { valor: c.formatMedida(l.ancho) },
      { valor: c.formatMedida(l.alto) },
      { valor: l.cantidad },
      // Si el C1 no tiene el formato esperado sale tal cual
      { valor: c1Linea !== null ? c.formatC1(c1Linea) : c.texto(l.T7_PVP_C1), clase: 'c1' },
      { valor: c.formatImporte(precioLinea), clase: 'importe' }
    ];
  });

  return {
    secciones: [c.seccion('HoneyComb', COLUMNAS.map(function (titulo) { return { titulo: titulo }; }), filas, {
      etiqueta: 'Total HoneyComb',
      c1: c1 === null ? '' : c.formatC1(c1),
      precio: c.formatImporte(precio)
    })],
    precio: precio,
    c1: c1
  };
}

// Todos los clientes la imprimen aquí
function aplica() {
  return true;
}

module.exports = {
  clave: 'honeycomb',
  nombre: 'HoneyComb',
  tipo: 7,
  aplica,
  leer
};
