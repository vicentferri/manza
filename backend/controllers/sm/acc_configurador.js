'use strict'

const sql = require('mssql');
/* Surtido por perfil (Fase 2, sqlPerfiles 10-14): qué opciones y tejidos ve cada cliente, con qué nombre y límites */
const surtido = require('./cfg_surtido');
/* Quién da de alta el documento (sqlPerfiles/15) */
const HechoPor = require('../../services/hecho_por');
const conPerfil = (s, catalogo) => (filas) => s.filtrarOpciones(catalogo, filas);

/*
 * Configurador nuevo de accionamientos (modelo SOL_ACC_*), para los clientes con el
 * interruptor activo en SOL_ACC_CLIENTE. Leroy (clientes 1 y 5) no tiene fila y no pasa
 * por aquí: sigue con /api/lm/* y el configurador de siempre.
 * Scripts: C:\dev\sqlAccionamientos\ (04 interruptor, 05 y 08 columnas nacc_, 06 y 09 SPs de alta,
 *          07 soportes, tapas y contrapesos, 10 longitud de la cadena a medida,
 *          11-13 presupuestos y su conversión en pedido, 16-22 precio: suplementos, tarifa por
 *          sistema, precio base, valoración de la línea, desglose y alta con precio,
 *          29-31 tejidos del maestro: los disponibles, la línea los guarda y el precio T1/T2 con ellos;
 *          36 los disponibles son por sistema)
 *
 *   GET  /api/sm/acc_cfg/activo/:cliente       ¿usa el configurador nuevo?
 *   GET  /api/sm/acc_cfg/opciones/:cliente     árbol de opciones activas, con sus relaciones
 *   POST /api/sm/acc_cfg/precio/:cliente       precio de una línea con su desglose (sin grabar nada)
 *   POST /api/sm/acc_cfg/pedido/:cliente/:ref       alta del pedido (solo enrollables del flujo nuevo)
 *   POST /api/sm/acc_cfg/presupuesto/:cliente/:ref  alta del presupuesto (ídem)
 *   POST /api/sm/acc_cfg/presupuesto_a_pedido/:id   convertir en pedido un presupuesto del flujo nuevo
 *
 * Solar Mini (C:\dev\prod\sqlSolarMini 01-05; interruptor propio SOL_ACC_MINI_CLIENTE):
 *   GET  /api/sm/acc_cfg/mini/activo/:cliente    ¿usa el configurador nuevo del Solar Mini?
 *   GET  /api/sm/acc_cfg/mini/opciones/:cliente  listas activas del Solar Mini y sus tejidos
 *   POST /api/sm/acc_cfg/mini/precio/:cliente    precio de una línea de Solar Mini con su desglose
 *   El pedido y el presupuesto son los mismos de arriba: admiten líneas de enrollable y de Solar Mini.
 *
 * Cajón ZIP (C:\dev\prod\sqlCajonZip 01-05; interruptor propio SOL_ACC_ZIP_CLIENTE; tipo 6):
 *   GET  /api/sm/acc_cfg/zip/activo/:cliente     ¿usa el configurador nuevo del Cajón ZIP?
 *   GET  /api/sm/acc_cfg/zip/opciones/:cliente   listas activas del Cajón ZIP con sus relaciones y tejidos
 *   POST /api/sm/acc_cfg/zip/precio/:cliente     precio de una línea de Cajón ZIP con su desglose
 *   El pedido, el presupuesto y la conversión son los mismos de arriba: admiten también líneas de Cajón ZIP.
 *
 * Vertical (C:\dev\prod\sqlVertical 01-05; interruptor propio SOL_ACC_VER_CLIENTE; tipo 3). Leroy no pasa por aquí:
 *   GET  /api/sm/acc_cfg/ver/activo/:cliente     ¿usa el configurador nuevo del Vertical?
 *   GET  /api/sm/acc_cfg/ver/opciones/:cliente   tipos de vertical con sus propias listas, modalidades y tejidos
 *   POST /api/sm/acc_cfg/ver/precio/:cliente     precio de una línea de Vertical con su desglose (base pendiente de enlazar)
 *   Línea: { TipoCortina: 3, ancho, alto, cantidad, codeCentro, instrucciones, estancia_id, estancia_obs,
 *            nver: { tipo, modalidad, alto_min, alto_max, ancho_lama, posicion_mecanismo, color_riel, accionamiento,
 *                    soporte, recogida, tejido, tejido2 } }
 *   El pedido, el presupuesto y la conversión son los mismos de arriba: admiten también líneas de Vertical.
 *
 * Panel japonés (C:\dev\prod\sqlPanelJapones 01-06; interruptor propio SOL_ACC_PJ_CLIENTE; tipo 2). Leroy no pasa por aquí:
 *   GET  /api/sm/acc_cfg/pj/activo/:cliente      ¿usa el configurador nuevo del panel japonés?
 *   GET  /api/sm/acc_cfg/pj/opciones/:cliente    tipos de pedido, listas del mecanismo y tejidos (filas tejido + color)
 *   POST /api/sm/acc_cfg/pj/precio/:cliente      precio de una línea del panel con su desglose
 *   Línea: { TipoCortina: 2, ancho (mecanismo), alto (total; solo la completa), cantidad, codeCentro, tipo_tarifa ('T1'/'T2'),
 *            instrucciones, estancia_id, estancia_obs, impresion, impresion_imagen,
 *            npj: { modalidad, vias, portatelas, ancho_portatela (= ancho de lama), num_lamas, alto_lama, altura_mando (solo riel),
 *                   color_mecanismo, posicion_mando, recogida, contrapeso, soporte, tejido, combinacion, colores: [id por lama] } }
 *   En el solo tejido la línea no lleva ancho ni alto (van en npj). El pedido, el presupuesto y la conversión son los mismos.
 */

/* Mensajes de los códigos de sp_acc_pedido_tipo_1_add */
const ERRORES_LINEA = {
  '-1': 'El pedido no existe',
  '-2': 'El cliente no tiene activado el configurador nuevo',
  '-3': 'Accionamiento no válido',
  '-4': 'El sistema no está disponible para ese accionamiento',
  '-5': 'Tipo de cadena no válido',
  '-6': 'Hay datos de cadena que no corresponden a ese tipo de cadena',
  '-7': 'Altura no válida',
  '-8': 'El color no está permitido para esa altura o ese tipo de cadena',
  '-9': 'Hay datos de cadena o de motor que no corresponden al accionamiento',
  '-10': 'Tipo de motor no válido',
  '-11': 'Modelo de motor no válido',
  '-12': 'Mando, cargador o batería no asignado a ese modelo',
  '-13': 'El soporte no está disponible para ese sistema',
  '-14': 'Color de soporte no válido',
  '-15': 'La tapa no está disponible para ese sistema',
  '-16': 'Color de tapa no válido',
  '-17': 'Contrapeso no válido',
  '-18': 'Color de contrapeso no válido',
  '-19': 'Longitud de cadena no válida: obligatoria en la cadena a medida y solo en ella',
  '-20': 'El motor no está disponible para ese sistema',
  '-21': 'Precio de la línea incoherente',
  '-22': 'Desglose del precio no válido',
  '-23': 'Falta la tarifa (T1 o T2) con la que se calculó el precio',
  '-24': 'El tejido no está disponible en el configurador',
  /* sqlLeroy/16 */
  '-25': 'El Smart Home solo se puede pedir con un motor de batería 25 o 35',
  /* sqlTejidos/06 */
  '-26': 'Elija la cara del tejido (V o R): es un tejido reversible'
};

/* sqlTejidos/04-06: tejidos reversibles. Un tejido marcado como «reverso» en el maestro se ofrece dos veces (color V y color R)
   en los productos con el interruptor activado (SOL_TEJIDOS_REVERSO_PRODUCTO) y la línea guarda la cara. Sin el script 04,
   ningún tejido es reversible y todo sigue como antes */
const columnaVista = {};
async function tieneColumna(pool, tabla, columna) {
  const k = tabla + '.' + columna;
  if (columnaVista[k]) return true;
  const r = await pool.request().input('t', sql.VarChar(200), 'dbo.' + tabla).input('c', sql.VarChar(200), columna)
    .query('select case when col_length(@t, @c) is null then 0 else 1 end as n');
  columnaVista[k] = r.recordset[0].n === 1;
  return columnaVista[k];
}

/* { activa, reversibles: Set de ids del maestro } del producto (1 enrollable, 6 cajón ZIP...) */
async function caraTejido(pool, producto) {
  if (!await tieneColumna(pool, 'SOL_TEJIDOS_MAESTRO', 'reverso')) return { activa: false, reversibles: new Set() };
  const r = await pool.request().input('producto', sql.Int, producto).query(`
    select (select count(*) from dbo.SOL_TEJIDOS_REVERSO_PRODUCTO where producto = @producto and activo = 1) as activa;
    select idrow from dbo.SOL_TEJIDOS_MAESTRO where reverso = 1 and activo = 1`);
  const activa = r.recordsets[0][0].activa > 0;
  return { activa, reversibles: new Set(activa ? r.recordsets[1].map(f => f.idrow) : []) };
}

/* Cada tejido de la lista con reverso = 1/0 */
function marcarReversibles(tejidos, cara) {
  tejidos.forEach(t => { t.reverso = cara.reversibles.has(t.id) ? 1 : 0; });
}

/* Cara que llega del configurador: 'V', 'R' o null */
function caraLinea(value) {
  const v = String(value || '').trim().toUpperCase();
  return v === 'V' || v === 'R' ? v : null;
}

/* sqlLeroy/15-16: parámetros nuevos de los SPs del enrollable. Si el backend llega antes que el SQL, no se mandan (el SP
   de siempre no los conoce). Se mira una vez por SP y, cuando ya los tiene, se recuerda */
const spConParametro = {};
async function spTiene(pool, sp, parametro) {
  const k = sp + '|' + parametro;
  if (spConParametro[k]) return true;
  const r = await pool.request().input('sp', sql.VarChar(200), 'dbo.' + sp).input('p', sql.VarChar(200), '@' + parametro)
    .query('select count(*) as n from sys.parameters where object_id = object_id(@sp) and name = @p');
  spConParametro[k] = r.recordset[0].n > 0;
  return spConParametro[k];
}

/* Mensajes de los códigos de sp_acc_mini_pedido_tipo_4_add / sp_acc_mini_presupuesto_tipo_4_add (sqlSolarMini/05) */
const ERRORES_MINI = {
  '-1': 'El documento no existe',
  '-2': 'El cliente no tiene activado el configurador nuevo del Solar Mini',
  '-21': 'Precio de la línea incoherente',
  '-22': 'Desglose del precio no válido',
  '-23': 'Falta la tarifa (T1 o T2) con la que se calculó el precio',
  '-30': 'Tipo de junquillo no válido',
  '-31': 'Elija un color de perfilería o un color RAL, no los dos',
  '-32': 'Color de perfilería no válido',
  '-33': 'Color RAL no válido',
  '-34': 'Color de cadena no válido',
  '-35': 'Color de tapas no válido',
  '-36': 'El tejido no está disponible para el Solar Mini',
  '-37': 'Posición del mando no válida',
  '-38': 'El ancho exterior es obligatorio con el junquillo Redondeado / Biselado, y solo con él',
  '-39': 'Altura de cadena no válida',
  '-40': 'Faltan las medidas o la cantidad',
  '-41': 'El tejido no admite impresión digital',
  '-42': 'Entre el ancho exterior y el de cristal no puede haber más de 2 cm de diferencia',
  /* sqlSolarMini/11 */
  '-43': 'El alto exterior es obligatorio con el junquillo Redondeado / Biselado, y solo con él',
  '-44': 'Entre el alto exterior y el de cristal no puede haber más de 2 cm de diferencia',
  /* sqlSolarMini/14 */
  '-45': 'Elija una guía válida',
  '-46': 'Elija un color de guía que admita la guía elegida'
};

function entero(value) {
  const n = parseInt(value, 10);
  return isNaN(n) ? null : n;
}

/* Para los pasos que siguen en el modelo antiguo: sin valor = -1, como en el alta de siempre */
function enteroAntiguo(value) {
  const n = entero(value);
  return n === null ? -1 : n;
}

function decimal(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(String(value).replace(',', '.'));
  return isNaN(n) ? null : n;
}

/* Medidas en cm con decimales, en pasos de 0,5 como el configurador de siempre (frontend: config/medidas.ts).
   Devuelve el número, o null si falta, no es un número o no va en pasos de 0,5 */
const PASO_MEDIDA = 0.5;
const MAX_DIFERENCIA_BISELADO = 2;
function medida(value, paso = PASO_MEDIDA) {
  const n = decimal(value);
  if (n === null || n <= 0) return null;
  const pasos = n / paso;
  return Math.abs(pasos - Math.round(pasos)) > 1e-6 ? null : n;
}

/* Solar Mini: cuatro medidas en nmini (ancho_cristal y alto_cristal siempre; ancho_exterior y alto_exterior solo con el
   junquillo JR), en pasos de 0,1 cm, con los nombres del contrato B2B. Son las que valen: ancho, alto y ancho2 de la línea
   se rellenan con ellas (precio, tejido y límites del perfil van por las de cristal). Una línea sin las medidas nuevas
   (cesta anterior al cambio) usa ancho, alto y ancho2; con JR le faltará el alto exterior y se rechaza */
const PASO_MEDIDA_MINI = 0.1;

/* Prepara las medidas de una línea de Solar Mini y devuelve el mensaje de error ('' si son válidas) */
async function prepararMedidasMini(pool, l) {
  const n = l.nmini;
  const vacio = (v) => v === null || v === undefined || v === '' || Number(v) === 0;
  const elegir = (nueva, antigua) => (vacio(nueva) ? antigua : nueva);
  const r = await pool.request().input('id', sql.Int, entero(n.junquillo))
    .query('select codigo from dbo.SOL_ACC_MINI_JUNQUILLO where id = @id and activo = 1');
  if (r.recordset.length === 0) return ERRORES_MINI['-30'];
  const esJR = r.recordset[0].codigo === 'JR';

  const m = {
    ancho_cristal: elegir(n.ancho_cristal, l.ancho), alto_cristal: elegir(n.alto_cristal, l.alto),
    ancho_exterior: elegir(n.ancho_exterior, l.ancho2), alto_exterior: n.alto_exterior
  };
  if (!esJR && !vacio(m.ancho_exterior)) return ERRORES_MINI['-38'];
  if (!esJR && !vacio(m.alto_exterior)) return ERRORES_MINI['-43'];
  const nombres = { ancho_cristal: 'ancho del cristal', alto_cristal: 'alto del cristal',
                    ancho_exterior: 'ancho exterior', alto_exterior: 'alto exterior' };
  for (const campo of Object.keys(nombres).filter(c => esJR || c.endsWith('_cristal'))) {
    m[campo] = medida(m[campo], PASO_MEDIDA_MINI);
    if (m[campo] === null) return `El ${nombres[campo]} tiene que ser mayor que 0 y en múltiplos de 0,1 cm`;
  }
  if (esJR && Math.abs(m.ancho_exterior - m.ancho_cristal) > MAX_DIFERENCIA_BISELADO + 1e-6) return ERRORES_MINI['-42'];
  if (esJR && Math.abs(m.alto_exterior - m.alto_cristal) > MAX_DIFERENCIA_BISELADO + 1e-6) return ERRORES_MINI['-44'];

  n.ancho_cristal = l.ancho = m.ancho_cristal;
  n.alto_cristal = l.alto = m.alto_cristal;
  n.ancho_exterior = esJR ? m.ancho_exterior : null;
  n.alto_exterior = esJR ? m.alto_exterior : null;
  l.ancho2 = esJR ? m.ancho_exterior : 0;
  return '';
}

/* Mensaje si alguna medida de la línea no es válida ('' si todas lo son). El Solar Mini va por prepararMedidasMini */
function errorMedidas(l) {
  if (medida(l.ancho) === null || medida(l.alto) === null) return 'El ancho y el alto tienen que ser mayores que 0 y en múltiplos de 0,5 cm';
  return '';
}

/* sqlAccionamientos/43: ancho mínimo del motor elegido (general, no depende del perfil). Enrollable y Cajón ZIP: el del modelo
   de motor; Vertical: el del accionamiento (solo el MOTOR lo tiene). Sin la columna o sin mínimo, nada */
const ANCHO_MIN_MOTOR = {
  ENR: { tabla: 'SOL_ACC_MODELO_MOTOR', id: (l) => (l.nacc || {}).modelo_motor },
  ZIP: { tabla: 'SOL_ACC_ZIP_MODELO_MOTOR', id: (l) => (l.nzip || {}).modelo_motor },
  VER: { tabla: 'SOL_ACC_VER_ACCIONAMIENTO', id: (l) => (l.nver || {}).accionamiento }
};
async function errorAnchoMotor(pool, producto, l) {
  const c = ANCHO_MIN_MOTOR[producto];
  const id = c ? entero(c.id(l)) : null;
  const ancho = decimal(l.ancho);
  if (id === null || ancho === null || !await tieneColumna(pool, c.tabla, 'ancho_min')) return '';
  const r = await pool.request().input('id', sql.Int, id).query(`select ancho_min from dbo.${c.tabla} where id = @id`);
  const min = r.recordset.length ? r.recordset[0].ancho_min : null;
  if (min === null || min === undefined || ancho >= Number(min)) return '';
  return `Con este motor el ancho mínimo es ${String(Number(min)).replace('.', ',')} cm`;
}

function texto(value, max) {
  if (value === null || value === undefined) return null;
  const t = String(value).trim().substring(0, max);
  return t === '' ? null : t;
}

async function clienteActivo(pool, cliente) {
  const result = await pool.request().input('cliente', sql.Int, cliente)
    .query('select 1 as ok from dbo.SOL_ACC_CLIENTE where cliente = @cliente and activo = 1');
  return result.recordset.length > 0;
}

/* Interruptor del Solar Mini (sqlSolarMini/02), independiente del del enrollable */
async function miniActivo(pool, cliente) {
  const result = await pool.request().input('cliente', sql.Int, cliente)
    .query('select 1 as ok from dbo.SOL_ACC_MINI_CLIENTE where cliente = @cliente and activo = 1');
  return result.recordset.length > 0;
}

/* GET /acc_cfg/activo/:cliente — ante cualquier duda, false: el cliente sigue con el configurador de siempre */
async function activo(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(200).send({ activo: false });
  try {
    const pool = await sql.connect();
    res.status(200).send({ activo: await clienteActivo(pool, cliente) });
  } catch (err) {
    console.error(err);
    res.status(200).send({ activo: false });
  }
}

/* Agrupa las filas de una relación N:M en { origen: [destinos] } */
function agrupar(filas, origen, destino) {
  const mapa = {};
  filas.forEach(f => { (mapa[f[origen]] = mapa[f[origen]] || []).push(f[destino]); });
  return mapa;
}

/* GET /acc_cfg/opciones/:cliente — todo lo activo en una sola llamada (son catálogos pequeños);
   el configurador resuelve la cascada en el navegador con las listas de ids de cada opción */
async function opciones(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  try {
    const pool = await sql.connect();
    if (!await clienteActivo(pool, cliente)) {
      return res.status(403).send({ message: 'El cliente no tiene activado el configurador nuevo' });
    }
    /* Lo que ve el perfil del cliente y con qué nombre (Fase 2) */
    const s = await surtido.surtidoDeCliente(pool, cliente, surtido.idiomaDe(req));
    const q = async (consulta) => (await pool.request().query(consulta)).recordset;
    const lista = (tabla, extra = '') =>
      q(`select id, codigo, nombre${extra} from dbo.${tabla} where activo = 1 order by orden, nombre`);
    /* sqlAccionamientos/43: ancho mínimo de cada modelo de motor (sin el script, sin mínimo) */
    const anchoMin = await tieneColumna(pool, 'SOL_ACC_MODELO_MOTOR', 'ancho_min') ? 'ancho_min' : 'null as ancho_min';

    const [accionamientos, sistemas, tiposCadena, alturas, colores,
           tiposMotor, modelos, mandos, cargadores, baterias,
           accSis, cadCol, altCol, motSis, modMan, modCar, modBat,
           soportes, tapas, contrapesos, coloresSoporte, coloresTapa, coloresContrapeso,
           sopSis, tapSis, conSis, sopCol, tapCol, conCol] = await Promise.all([
      lista('SOL_ACC_ACCIONAMIENTO').then(conPerfil(s, 'accionamientos')),
      lista('SOL_ACC_SISTEMA').then(conPerfil(s, 'sistemas')),
      q(`select id, accionamiento_id, codigo, nombre from dbo.SOL_ACC_TIPO_CADENA where activo = 1 order by orden, nombre`).then(conPerfil(s, 'tipos_cadena')),
      q(`select id, codigo, valor, nombre from dbo.SOL_ACC_ALTURA where activo = 1 order by orden, valor`).then(conPerfil(s, 'alturas')),
      lista('SOL_ACC_COLOR_CADENA', ', hex').then(conPerfil(s, 'colores_cadena')),
      q(`select id, accionamiento_id, codigo, nombre from dbo.SOL_ACC_TIPO_MOTOR where activo = 1 order by orden, nombre`).then(conPerfil(s, 'tipos_motor')),
      q(`select id, tipo_motor_id, codigo, nombre, ${anchoMin} from dbo.SOL_ACC_MODELO_MOTOR where activo = 1 order by orden, nombre`).then(conPerfil(s, 'modelos_motor')),
      lista('SOL_ACC_MANDO').then(conPerfil(s, 'mandos')),
      lista('SOL_ACC_CARGADOR').then(conPerfil(s, 'cargadores')),
      lista('SOL_ACC_BATERIA').then(conPerfil(s, 'baterias')),
      q('select accionamiento_id, sistema_id from dbo.SOL_ACC_ACCIONAMIENTO_SISTEMA'),
      q('select tipo_cadena_id, color_cadena_id from dbo.SOL_ACC_TIPO_CADENA_COLOR'),
      /* script 34: colores de cadena que admite cada altura (Aro cadena) */
      q('select altura_id, color_cadena_id from dbo.SOL_ACC_ALTURA_COLOR'),
      q('select modelo_motor_id, sistema_id from dbo.SOL_ACC_MODELO_MOTOR_SISTEMA'),
      q('select modelo_motor_id, mando_id from dbo.SOL_ACC_MODELO_MOTOR_MANDO'),
      q('select modelo_motor_id, cargador_id from dbo.SOL_ACC_MODELO_MOTOR_CARGADOR'),
      q('select modelo_motor_id, bateria_id from dbo.SOL_ACC_MODELO_MOTOR_BATERIA'),
      lista('SOL_ACC_SOPORTE').then(conPerfil(s, 'soportes')),
      lista('SOL_ACC_TAPA').then(conPerfil(s, 'tapas')),
      lista('SOL_ACC_CONTRAPESO').then(conPerfil(s, 'contrapesos')),
      lista('SOL_ACC_COLOR_SOPORTE', ', hex').then(conPerfil(s, 'colores_soporte')),
      lista('SOL_ACC_COLOR_TAPA', ', hex').then(conPerfil(s, 'colores_tapa')),
      lista('SOL_ACC_COLOR_CONTRAPESO', ', hex').then(conPerfil(s, 'colores_contrapeso')),
      q('select soporte_id, sistema_id from dbo.SOL_ACC_SOPORTE_SISTEMA'),
      q('select tapa_id, sistema_id from dbo.SOL_ACC_TAPA_SISTEMA'),
      /* script 37: contrapesos de cada sistema */
      q('select contrapeso_id, sistema_id from dbo.SOL_ACC_CONTRAPESO_SISTEMA'),
      q('select soporte_id, color_soporte_id from dbo.SOL_ACC_SOPORTE_COLOR'),
      q('select tapa_id, color_tapa_id from dbo.SOL_ACC_TAPA_COLOR'),
      q('select contrapeso_id, color_contrapeso_id from dbo.SOL_ACC_CONTRAPESO_COLOR')
    ]);

    /* Tejidos del maestro disponibles en algún sistema (Productos -> Tejidos, script 36): una fila por
       tejido + color + criterio, con los sistemas que lo ofrecen. El configurador enseña los del sistema
       elegido y elige el criterio según el ancho de la cortina */
    const tejidosFilas = await q(`
      select m.idrow as id, m.nombre, m.color, m.criterio, m.grupo, m.impresion_digital, t.descripcion as tipo, st.sistema_id
      from dbo.SOL_ACC_SISTEMA_TEJIDO st
      join dbo.SOL_ACC_SISTEMA s on s.id = st.sistema_id and s.activo = 1
      join dbo.SOL_TEJIDOS_MAESTRO m on m.idrow = st.tejido and m.activo = 1
      left join dbo.SOL_TEJIDOS_TIPOS t on t.idrow = m.tipo_tejido
      order by t.descripcion, m.nombre, m.color, m.criterio`);
    const tejidos = [];
    const tejidoPorId = {};
    /* sqlAccionamientos/42: los mínimos y máximos del perfil van por sistema (limites_sistema: { sistema_id: {...} }) */
    s.filtrarTejidos('ENR', tejidosFilas).forEach(({ sistema_id, ...t }) => {
      if (!tejidoPorId[t.id]) { tejidoPorId[t.id] = Object.assign(t, { sistemas: [], limites_sistema: {} }); tejidos.push(tejidoPorId[t.id]); }
      tejidoPorId[t.id].sistemas.push(sistema_id);
      const lim = s.limitesTejido('ENR', t.id, sistema_id);
      if (lim) tejidoPorId[t.id].limites_sistema[sistema_id] = lim;
    });

    /* sqlLeroy/09-14: Smart Home (con los tipos de motor que lo admiten), rejilla del cliente y códigos 48 del cliente.
       Sin los scripts, listas vacías: la pantalla sigue como siempre */
    const smartHome = await lista('SOL_ACC_SMART_HOME').then(conPerfil(s, 'smart_home')).catch(() => []);
    const tmSmart = await q('select tipo_motor_id, smart_home_id from dbo.SOL_ACC_TIPO_MOTOR_SMART_HOME').catch(() => []);
    const rejillaFilas = await q(`select tejido, impresion, sistema_id from dbo.SOL_ACC_TARIFA_REJILLA where cliente = ${cliente} and producto = 1`)
      .catch(() => []);
    const codigosFilas = await q(`select catalogo, clave, codigo from dbo.CFG_CLIENTE_CODIGO where cliente = ${cliente} and ambito = 'OPCION'`)
      .catch(() => []);
    const codigos = {};
    codigosFilas.forEach(c => { (codigos[c.catalogo] = codigos[c.catalogo] || {})[c.clave] = c.codigo; });
    if (rejillaFilas.length) {
      /* con rejilla (Leroy) solo se imprime lo que es apto en el maestro y además tiene tarifa «con impresión» en su sistema */
      const conImpresion = new Set(rejillaFilas.filter(f => f.impresion === true || f.impresion === 1).map(f => f.tejido + '|' + f.sistema_id));
      tejidos.forEach(t => {
        t.sistemas_impresion = t.impresion_digital ? t.sistemas.filter(si => conImpresion.has(t.id + '|' + si)) : [];
        t.impresion_digital = t.sistemas_impresion.length > 0 ? 1 : 0;
      });
      /* sqlLeroy/10: de cada tejido, su color antiguo (la foto y el ancho máximo informativo de su pantalla de siempre) y de
         cada contrapeso, su id antiguo (la foto) */
      const antiguos = await q(`
        select e.tejido_maestro, e.tejido_antiguo, e.color_antiguo, a.anchomax
        from dbo.CFG_TEJIDO_EQUIVALENCIA e
        left join dbo.SOL_ARTICULOS_TEJIDOS_ATRIBUTOS a on a.cliente = e.cliente and a.tejido = e.tejido_antiguo and a.color = e.color_antiguo
        where e.cliente = ${cliente} and e.producto = 1 and e.tejido_maestro is not null and e.origen <> 'EXCLUIDO'
        order by e.tejido_maestro, e.color_antiguo`).catch(() => []);
      const porMaestro = {};
      antiguos.forEach(a => {
        if (!porMaestro[a.tejido_maestro]) {
          porMaestro[a.tejido_maestro] = { tejido: a.tejido_antiguo, color: a.color_antiguo, ancho_max: a.anchomax > 0 ? Number(a.anchomax) : null };
        }
      });
      tejidos.forEach(t => { t.antiguo = porMaestro[t.id] || null; });
      const fotos = await q(`select clave_antigua, id_nuevo from dbo.CFG_ACC_EQUIVALENCIA
        where cliente = ${cliente} and producto = 1 and ambito = 'CONTRAPESO' and id_nuevo is not null`).catch(() => []);
      contrapesos.forEach(c => { const f = fotos.find(x => x.id_nuevo === c.id); c.imagen = f ? Number(f.clave_antigua) : null; });
    }

    /* Solo se enlazan ids de opciones activas: una opción oculta desaparece de todas las listas */
    const activos = (filas) => new Set(filas.map(f => f.id));
    const sisActivos = activos(sistemas), colActivos = activos(colores), manActivos = activos(mandos),
          carActivos = activos(cargadores), batActivos = activos(baterias),
          colSopActivos = activos(coloresSoporte), colTapActivos = activos(coloresTapa), colConActivos = activos(coloresContrapeso);
    const filtrar = (ids, conjunto) => (ids || []).filter(id => conjunto.has(id));

    const sisPorAcc = agrupar(accSis, 'accionamiento_id', 'sistema_id');
    const colPorTipo = agrupar(cadCol, 'tipo_cadena_id', 'color_cadena_id');
    const colPorAltura = agrupar(altCol, 'altura_id', 'color_cadena_id');
    const sisPorModelo = agrupar(motSis, 'modelo_motor_id', 'sistema_id');
    const manPorModelo = agrupar(modMan, 'modelo_motor_id', 'mando_id');
    const carPorModelo = agrupar(modCar, 'modelo_motor_id', 'cargador_id');
    const batPorModelo = agrupar(modBat, 'modelo_motor_id', 'bateria_id');
    const sisPorSoporte = agrupar(sopSis, 'soporte_id', 'sistema_id');
    const sisPorTapa = agrupar(tapSis, 'tapa_id', 'sistema_id');
    const sisPorContrapeso = agrupar(conSis, 'contrapeso_id', 'sistema_id');
    const colPorSoporte = agrupar(sopCol, 'soporte_id', 'color_soporte_id');
    const colPorTapa = agrupar(tapCol, 'tapa_id', 'color_tapa_id');
    const colPorContrapeso = agrupar(conCol, 'contrapeso_id', 'color_contrapeso_id');
    const shActivos = activos(smartHome);
    const shPorTipo = agrupar(tmSmart, 'tipo_motor_id', 'smart_home_id');
    /* sqlTejidos/04: tejidos reversibles (color V y color R) del enrollable */
    const cara = await caraTejido(pool, 1);
    marcarReversibles(tejidos, cara);

    res.status(200).send({
      accionamientos: accionamientos.map(a => Object.assign(a, { sistemas: filtrar(sisPorAcc[a.id], sisActivos) })),
      sistemas,
      tiposCadena: tiposCadena.map(t => Object.assign(t, {
        colores: filtrar(colPorTipo[t.id], colActivos)
      })),
      /* Aro cadena: cada altura con sus colores (script 34; antes había además tipos de aro) */
      alturas: alturas.map(a => Object.assign(a, { colores: filtrar(colPorAltura[a.id], colActivos) })),
      colores,
      /* Cada modelo con los sistemas a los que está asignado; el tipo, con los de sus modelos
         (un tipo aparece en un sistema si alguno de sus modelos está asignado a él) */
      tiposMotor: tiposMotor.map(t => {
        const mods = modelos.filter(m => m.tipo_motor_id === t.id).map(m => ({
          id: m.id, codigo: m.codigo, nombre: m.nombre, ancho_min: m.ancho_min === null ? null : Number(m.ancho_min),
          sistemas: filtrar(sisPorModelo[m.id], sisActivos),
          mandos: filtrar(manPorModelo[m.id], manActivos),
          cargadores: filtrar(carPorModelo[m.id], carActivos),
          baterias: filtrar(batPorModelo[m.id], batActivos)
        }));
        return Object.assign(t, { sistemas: [...new Set([].concat(...mods.map(m => m.sistemas)))], modelos: mods,
                                  /* sqlLeroy/09 */ smart_home: filtrar(shPorTipo[t.id], shActivos) });
      }),
      mandos,
      cargadores,
      baterias,
      /* soportes, tapas y contrapesos: los del sistema elegido (sistemas). Cada uno con sus colores */
      soportes: soportes.map(x => Object.assign(x, { sistemas: filtrar(sisPorSoporte[x.id], sisActivos), colores: filtrar(colPorSoporte[x.id], colSopActivos) })),
      tapas: tapas.map(x => Object.assign(x, { sistemas: filtrar(sisPorTapa[x.id], sisActivos), colores: filtrar(colPorTapa[x.id], colTapActivos) })),
      contrapesos: contrapesos.map(x => Object.assign(x, { sistemas: filtrar(sisPorContrapeso[x.id], sisActivos), colores: filtrar(colPorContrapeso[x.id], colConActivos) })),
      coloresSoporte,
      coloresTapa,
      coloresContrapeso,
      tejidos,
      /* sqlTejidos/04: el enrollable ofrece la cara de los tejidos reversibles (tejidos[].reverso) */
      cara_tejido: cara.activa,
      /* sqlLeroy/09-13: Smart Home; rejilla = el cliente valora con su rejilla (no se elige T1/T2); códigos 48 del cliente por
         lista (modelos_motor, cargadores y mandos, estos con clave «motor|mando» o «mando») */
      smartHome,
      rejilla: rejillaFilas.length > 0,
      codigos
    });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* ---------------- PRECIO (scripts 16-22) ---------------- */

/* Precio de una línea con sp_acc_precio_linea (scripts 19 y 25): la base sale del mapa guardado de
   la tarifa del generador del tipo elegido en el configurador (l.tipo_tarifa: 'T1' por grupo de
   tejido o 'T2' por tejido). Devuelve { codigo, mensaje, aviso } y, si codigo = 0, los importes por
   cortina, el total, las cinco partes para las columnas de siempre y el desglose. El aviso dice si
   falta la tarifa del otro tipo (o la elegida), para generarla. Se llama fuera de la transacción del
   alta. Las medidas se pasan igual que al alta (enteros en cm) para que coincida lo grabado */
async function precioLinea(pool, cliente, l) {
  const n = l.nacc || {};
  const d = (nombre) => [nombre, sql.Decimal(12, 2)];
  const salidas = [d('base'), d('importe_impresion'), d('suplementos'), d('unitario'), d('total'),
    d('col_tejido'), d('col_mando'), d('col_cargador'), d('col_contrapeso'), d('col_cadena')];
  /* sqlLeroy/15: Smart Home, tienda (promoción) y C1 por cortina de cada columna */
  const nuevo = await spTiene(pool, 'sp_acc_precio_linea', 'smart_home');
  /* sqlLeroy/16: el Smart Home solo con motor y un tipo de motor que lo admita (como el alta, -25): se avisa ya en el precio */
  if (entero(n.smart_home)) {
    const sh = await pool.request().input('tm', sql.Int, entero(n.tipo_motor)).input('sh', sql.Int, entero(n.smart_home))
      .input('acc', sql.Int, entero(n.accionamiento))
      .query(`select count(*) as n from dbo.SOL_ACC_TIPO_MOTOR_SMART_HOME r
              join dbo.SOL_ACC_TIPO_MOTOR t on t.id = r.tipo_motor_id and t.accionamiento_id = @acc
              join dbo.SOL_ACC_ACCIONAMIENTO a on a.id = @acc and a.codigo = 'MOTOR'
              where r.tipo_motor_id = @tm and r.smart_home_id = @sh`)
      .catch(() => ({ recordset: [{ n: 0 }] }));
    if (!sh.recordset[0].n) return { codigo: -25, mensaje: ERRORES_LINEA['-25'], aviso: null };
  }
  if (nuevo) {
    salidas.push(d('col_smart_home'), d('c1_unitario'), d('c1_total'), d('c1_tejido'), d('c1_mando'), d('c1_cargador'),
      d('c1_contrapeso'), d('c1_cadena'), d('c1_smart_home'), ['c1', sql.VarChar(25)]);
  }
  const request = pool.request()
    .input('cliente', sql.Int, cliente)
    .input('ancho', sql.Decimal(12, 2), medida(l.ancho))
    .input('alto', sql.Decimal(12, 2), medida(l.alto))
    .input('cantidad', sql.Int, entero(l.cantidad) || 1)
    .input('tej_tipo_id', sql.Int, enteroAntiguo(l.tej_tipo_id))
    /* script 31: tejido del maestro (con él, tej_tipo_id llega a -1) */
    .input('tejido_maestro', sql.Int, entero(n.tejido))
    .input('impresion', sql.Int, l.impresion === true || l.impresion === 1 ? 1 : 0)
    .input('tipo_tarifa', sql.VarChar(2), TIPOS_TARIFA.includes(l.tipo_tarifa) ? l.tipo_tarifa : null)
    .input('accionamiento', sql.Int, entero(n.accionamiento))
    .input('sistema', sql.Int, entero(n.sistema))
    .input('tipo_cadena', sql.Int, entero(n.tipo_cadena))
    .input('altura', sql.Int, entero(n.altura))
    .input('cadena_longitud', sql.Decimal(10, 2), decimal(n.cadena_longitud))
    .input('color_cadena', sql.Int, entero(n.color_cadena))
    .input('tipo_motor', sql.Int, entero(n.tipo_motor))
    .input('modelo_motor', sql.Int, entero(n.modelo_motor))
    .input('mando', sql.Int, entero(n.mando))
    .input('cargador', sql.Int, entero(n.cargador))
    .input('bateria', sql.Int, entero(n.bateria))
    .input('soporte', sql.Int, entero(n.soporte))
    .input('soporte_color', sql.Int, entero(n.soporte_color))
    .input('tapa', sql.Int, entero(n.tapa))
    .input('tapa_color', sql.Int, entero(n.tapa_color))
    .input('contrapeso', sql.Int, entero(n.contrapeso))
    .input('contrapeso_color', sql.Int, entero(n.contrapeso_color))
    .input('desglose', sql.Bit, 1)
    .output('tarifa', sql.Int)
    .output('mensaje', sql.VarChar(250))
    .output('aviso', sql.VarChar(250));
  if (nuevo) {
    request.input('smart_home', sql.Int, entero(n.smart_home))
      .input('centro', sql.Int, entero(l.codeCentro) > 0 ? entero(l.codeCentro) : null);
  }
  salidas.forEach(([nombre, tipo]) => request.output(nombre, tipo));
  const r = await request.execute('sp_acc_precio_linea');
  const o = r.output;
  if (r.returnValue !== 0) {
    return { codigo: r.returnValue, mensaje: await mensajePrecioEnr(pool, cliente, n, r.returnValue, o.mensaje), aviso: o.aviso || null };
  }
  /* sqlLeroy/15: con rejilla del cliente la tarifa es la suya (sin T1/T2) */
  const conRejilla = nuevo && !TIPOS_TARIFA.includes(l.tipo_tarifa) && o.tarifa !== null;
  return {
    codigo: 0,
    aviso: o.aviso || null,
    tipo_tarifa: conRejilla ? null : l.tipo_tarifa,
    tarifa: o.tarifa,
    base: o.base, impresion: o.importe_impresion, suplementos: o.suplementos,
    unitario: o.unitario, total: o.total,
    columnas: { tejido: o.col_tejido, mando: o.col_mando, cargador: o.col_cargador, contrapeso: o.col_contrapeso, cadena: o.col_cadena,
                smart_home: nuevo ? o.col_smart_home : 0 },
    /* sqlLeroy/15: C1 (solo perfiles con coeficiente_c1; si no, null) */
    c1: nuevo ? o.c1 || null : null, c1_unitario: nuevo ? o.c1_unitario : null, c1_total: nuevo ? o.c1_total : null,
    c1_columnas: nuevo && o.c1_unitario !== null
      ? { tejido: o.c1_tejido, mando: o.c1_mando, cargador: o.c1_cargador, contrapeso: o.c1_contrapeso, cadena: o.c1_cadena, smart_home: o.c1_smart_home }
      : null,
    desglose: await nombresPerfilDesgloseEnr(pool, cliente, n, (r.recordset || []).map(f => ({
      concepto: f.concepto, elemento: f.elemento, detalle: f.detalle, importe: f.importe, c1: f.c1 === undefined ? null : f.c1
    })))
  };
}

/* sqlLeroy/15: el desglose sale del SP con los nombres del maestro (RHIN, A-OK AM25 PLUS L 1/25 USB C): se pasan a los del
   perfil del cliente (Leroy: DEVA, M25 B A-OK AM25 PLUS L 1/25), en pantalla y en lo que se graba. Sin nombre propio, el
   del maestro (cliente 4 igual que antes) */
async function nombresPerfilDesgloseEnr(pool, cliente, n, desglose) {
  try {
    const s = await surtido.surtidoDeCliente(pool, cliente);
    const opcion = (catalogo, id, nombre) => {
      if (!id || !nombre) return nombre;
      const r = s.filtrarOpciones(catalogo, [{ id, nombre }]);
      return r.length ? r[0].nombre : nombre;
    };
    const porConcepto = {
      'Base': ['sistemas', 'sistema'], 'Sistema': ['sistemas', 'sistema'], 'Accionamiento': ['accionamientos', 'accionamiento'],
      'Tipo de cadena': ['tipos_cadena', 'tipo_cadena'], 'Altura de cadena': ['alturas', 'altura'],
      'Color de cadena': ['colores_cadena', 'color_cadena'], 'Tipo de motor': ['tipos_motor', 'tipo_motor'],
      'Motor': ['modelos_motor', 'modelo_motor'], 'Mando': ['mandos', 'mando'], 'Cargador': ['cargadores', 'cargador'],
      'Batería': ['baterias', 'bateria'], 'Soporte': ['soportes', 'soporte'], 'Color de soporte': ['colores_soporte', 'soporte_color'],
      'Tapa': ['tapas', 'tapa'], 'Color de tapa': ['colores_tapa', 'tapa_color'], 'Contrapeso': ['contrapesos', 'contrapeso'],
      'Color de contrapeso': ['colores_contrapeso', 'contrapeso_color'], 'Smart Home': ['smart_home', 'smart_home']
    };
    return desglose.map(f => {
      const c = porConcepto[f.concepto];
      return c ? Object.assign({}, f, { elemento: opcion(c[0], entero(n[c[1]]), f.elemento) }) : f;
    });
  } catch (err) {
    console.error('desglose del enrollable: no se pudieron aplicar los nombres del perfil', err.message);
    return desglose;
  }
}

/* sqlLeroy/15: medida fuera de los tramos de un suplemento (-5): se dice hasta dónde llega (cadena por longitud, contrapeso
   por ancho), en vez del mensaje genérico del SP */
async function mensajePrecioEnr(pool, cliente, n, codigo, mensaje) {
  const generico = mensaje || 'No se puede calcular el precio';
  if (codigo !== -5 || !mensaje) return generico;
  const casos = [
    { texto: 'color de cadena', catalogo: 'SOL_ACC_COLOR_CADENA', id: entero(n.color_cadena), medida: 'LONGITUD',
      frase: (h) => `Con este color de cadena, la cadena llega hasta ${h} cm` },
    { texto: 'contrapeso', catalogo: 'SOL_ACC_CONTRAPESO', id: entero(n.contrapeso), medida: 'ANCHO',
      frase: (h) => `Con este contrapeso, el ancho máximo es ${h} cm` }
  ];
  const caso = casos.find(c => mensaje.includes('de ' + c.texto + ' para') && c.id);
  if (!caso) return generico;
  try {
    const r = await pool.request().input('catalogo', sql.VarChar(50), caso.catalogo).input('id', sql.Int, caso.id)
      .input('cliente', sql.Int, cliente).input('medida', sql.VarChar(10), caso.medida).input('sistema', sql.Int, entero(n.sistema))
      .query(`select max(hasta) as hasta from dbo.SOL_ACC_SUPLEMENTO
              where catalogo = @catalogo and elemento_id = @id and activo = 1 and medida = @medida
                and (cliente is null or cliente = @cliente) and (sistema_id is null or sistema_id = @sistema)`);
    const h = r.recordset[0] && r.recordset[0].hasta;
    return h ? caso.frase(Number(h)) : generico;
  } catch (err) {
    return generico;
  }
}

/* Tarifas que puede elegir el configurador: T1 (por grupo de tejido) y T2 (por tejido) */
const TIPOS_TARIFA = ['T1', 'T2'];

/* El desglose va al SP del alta en XML: la BD está en nivel de compatibilidad 110 y no tiene OPENJSON */
function atributoXml(valor) {
  return String(valor === null || valor === undefined ? '' : valor)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function desgloseXml(desglose) {
  /* sin desglose (línea sin precio, p. ej. la fabricación B2B, que pone después el precio del cliente) */
  if (!Array.isArray(desglose)) return null;
  return '<d>' + desglose.map((f, i) =>
    `<l o="${i + 1}" c="${atributoXml(f.concepto)}" e="${atributoXml(f.elemento)}" t="${atributoXml(f.detalle)}" i="${Number(f.importe).toFixed(2)}"/>`
  ).join('') + '</d>';
}

/* sqlLeroy/16: en la línea guardada el Smart Home es un SÍ/NO (columna smart_home); al recargar un presupuesto en la cesta
   llega `true` en vez del id de la opción. Si no hay opción activa se deja -1, que el precio y el alta rechazan (mejor que
   perder el Smart Home en silencio) */
async function resolverSmartHome(pool, l) {
  const n = l && l.nacc;
  if (!n || n.smart_home !== true) return;
  const r = await pool.request().query('select top 1 id from dbo.SOL_ACC_SMART_HOME where activo = 1 order by orden, id')
    .catch(() => ({ recordset: [] }));
  n.smart_home = r.recordset[0] ? r.recordset[0].id : -1;
}

/* POST /acc_cfg/precio/:cliente   body: una línea (la misma forma que en el alta). No graba nada */
async function precio(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  const l = req.body || {};
  if (!l.nacc) return res.status(400).send({ message: 'Falta la selección del accionamiento' });
  const errorM = errorMedidas(l);
  if (errorM) return res.status(400).send({ message: errorM });
  try {
    const pool = await sql.connect();
    if (!await clienteActivo(pool, cliente)) {
      return res.status(403).send({ message: 'El cliente no tiene activado el configurador nuevo' });
    }
    await resolverSmartHome(pool, l);
    /* Fase 2: lo que el perfil del cliente no ve, o medidas fuera de los límites del tejido */
    const errorPerfil = (await surtido.surtidoDeCliente(pool, cliente)).validarLinea('ENR', l);
    if (errorPerfil) return res.status(400).send({ message: errorPerfil });
    /* sqlAccionamientos/43: ancho mínimo del motor */
    const errorMotor = await errorAnchoMotor(pool, 'ENR', l);
    if (errorMotor) return res.status(400).send({ message: errorMotor });
    const p = await precioLinea(pool, cliente, l);
    if (p.codigo !== 0) return res.status(400).send({ message: p.mensaje, codigo: p.codigo, aviso: p.aviso });
    res.status(200).send(p);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* ---------------- SOLAR MINI (sqlSolarMini/01-05) ----------------
   Mismo flujo que el enrollable, con sus propias listas (Productos → Solar Mini), su interruptor
   (SOL_ACC_MINI_CLIENTE) y su tarifa (producto Solar Mini en el generador). Una línea de Solar Mini:
   { TipoCortina: 4, cantidad, codeCentro, tipo_tarifa ('T1' o 'T2'),
     nmini: { ancho_cristal, alto_cristal, ancho_exterior y alto_exterior (solo con JR), junquillo, color_perfil | color_ral, color_cadena, color_tapa, tejido (SOL_TEJIDOS_MAESTRO.idrow),
              altura_cadena (cm), posicion ('DER' o 'IZQ'), guia, color_guia (sqlSolarMini/14) },
     instrucciones, estancia_id, estancia_obs } */

/* GET /acc_cfg/mini/activo/:cliente — ante cualquier duda, false: el cliente sigue con el configurador de siempre */
async function mini_activo(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(200).send({ activo: false });
  try {
    const pool = await sql.connect();
    res.status(200).send({ activo: await miniActivo(pool, cliente) });
  } catch (err) {
    console.error(err);
    res.status(200).send({ activo: false });
  }
}

/* GET /acc_cfg/mini/opciones/:cliente — las listas activas del Solar Mini y sus tejidos del maestro */
async function mini_opciones(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  try {
    const pool = await sql.connect();
    if (!await miniActivo(pool, cliente)) {
      return res.status(403).send({ message: 'El cliente no tiene activado el configurador nuevo del Solar Mini' });
    }
    /* Lo que ve el perfil del cliente y con qué nombre (Fase 2) */
    const s = await surtido.surtidoDeCliente(pool, cliente, surtido.idiomaDe(req));
    const q = async (consulta) => (await pool.request().query(consulta)).recordset;
    const lista = (tabla, extra = '') => q(`select id, codigo, nombre${extra} from dbo.${tabla} where activo = 1 order by orden, nombre`);
    const [junquillos, coloresPerfil, coloresRal, coloresCadena, coloresTapa, tejidos, guias, coloresGuia, guiaColor] = await Promise.all([
      lista('SOL_ACC_MINI_JUNQUILLO').then(conPerfil(s, 'mini_junquillos')),
      lista('SOL_ACC_MINI_COLOR_PERFIL', ', hex').then(conPerfil(s, 'mini_colores_perfil')),
      /* hex y tipo: muestra del color en el configurador (sqlColoresRal/01) */
      lista('SOL_ACC_MINI_COLOR_RAL', ', hex, tipo').then(conPerfil(s, 'mini_colores_ral')),
      lista('SOL_ACC_MINI_COLOR_CADENA', ', hex').then(conPerfil(s, 'mini_colores_cadena')),
      lista('SOL_ACC_MINI_COLOR_TAPA', ', hex').then(conPerfil(s, 'mini_colores_tapa')),
      /* una fila por tejido + color + criterio; el configurador elige el criterio según el ancho */
      q(`select m.idrow as id, m.nombre, m.color, m.criterio, m.grupo, m.impresion_digital, t.descripcion as tipo
         from dbo.SOL_ACC_MINI_TEJIDO mt
         join dbo.SOL_TEJIDOS_MAESTRO m on m.idrow = mt.tejido and m.activo = 1
         left join dbo.SOL_TEJIDOS_TIPOS t on t.idrow = m.tipo_tejido
         order by t.descripcion, m.nombre, m.color, m.criterio`),
      /* sqlSolarMini/14: guías (para cualquier junquillo) y los colores que admite cada una */
      lista('SOL_ACC_MINI_GUIA').then(conPerfil(s, 'mini_guias')),
      lista('SOL_ACC_MINI_COLOR_GUIA', ', hex').then(conPerfil(s, 'mini_colores_guia')),
      q('select guia_id, color_id from dbo.SOL_ACC_MINI_GUIA_COLOR')
    ]);
    /* cada guía con los ids de sus colores activos (y visibles para el perfil) */
    const colGuiaA = new Set(coloresGuia.map(c => c.id));
    const colPorGuia = agrupar(guiaColor, 'guia_id', 'color_id');
    /* sqlLeroy/29-32: rejilla del cliente (Leroy: su tarifa de siempre, sin T1/T2). Con rejilla, solo se imprime lo que tiene
       tarifa «con impresión» en su rejilla, y cada tejido lleva su serie y color de hoy (foto de su pantalla de siempre). Sin los
       scripts, como antes */
    const rejillaFilas = await q(`select tejido, impresion from dbo.SOL_ACC_TARIFA_REJILLA where cliente = ${cliente} and producto = 4`)
      .catch(() => []);
    const tejidosPerfil = s.filtrarTejidos('MINI', tejidos);
    if (rejillaFilas.length) {
      const conImpresion = new Set(rejillaFilas.filter(f => f.impresion === true || f.impresion === 1).map(f => f.tejido));
      tejidosPerfil.forEach(t => { t.impresion_digital = conImpresion.has(t.id) ? 1 : 0; });
      const antiguos = await q(`select tejido_maestro, tejido_antiguo, color_antiguo from dbo.CFG_TEJIDO_EQUIVALENCIA
        where cliente = ${cliente} and producto = 4 and tejido_maestro is not null and origen <> 'EXCLUIDO'
        order by tejido_maestro, tejido_antiguo, color_antiguo`).catch(() => []);
      const porMaestro = {};
      antiguos.forEach(a => { if (!porMaestro[a.tejido_maestro]) porMaestro[a.tejido_maestro] = { tejido: a.tejido_antiguo, color: a.color_antiguo }; });
      tejidosPerfil.forEach(t => { t.antiguo = porMaestro[t.id] || null; });
    }
    res.status(200).send({
      junquillos, coloresPerfil, coloresRal, coloresCadena, coloresTapa, tejidos: tejidosPerfil,
      guias: guias.map(g => Object.assign(g, { colores: (colPorGuia[g.id] || []).filter(id => colGuiaA.has(id)) })),
      coloresGuia,
      /* sqlLeroy/29-32: el cliente valora con su rejilla (sin elegir T1/T2) */
      rejilla: rejillaFilas.length > 0
    });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* Precio de una línea de Solar Mini con sp_acc_mini_precio_linea (sqlSolarMini/04): base de la tarifa del
   producto Solar Mini (T1 o T2 con el tejido del maestro) + suplementos de sus listas. Misma respuesta que
   precioLinea (sin impresión ni columnas: el Solar Mini guarda el precio en T4_Tejido / T4_PVP) */
async function precioLineaMini(pool, cliente, l) {
  const n = l.nmini || {};
  const d = (nombre) => [nombre, sql.Decimal(12, 2)];
  const request = pool.request()
    .input('cliente', sql.Int, cliente)
    .input('ancho', sql.Decimal(12, 2), n.ancho_cristal)
    .input('alto', sql.Decimal(12, 2), n.alto_cristal)
    .input('cantidad', sql.Int, entero(l.cantidad) || 1)
    .input('tejido', sql.Int, entero(n.tejido))
    .input('tipo_tarifa', sql.VarChar(2), TIPOS_TARIFA.includes(l.tipo_tarifa) ? l.tipo_tarifa : null)
    .input('junquillo', sql.Int, entero(n.junquillo))
    .input('color_perfil', sql.Int, entero(n.color_perfil))
    .input('color_ral', sql.Int, entero(n.color_ral))
    .input('color_cadena', sql.Int, entero(n.color_cadena))
    .input('color_tapa', sql.Int, entero(n.color_tapa))
    /* sqlSolarMini/14: guía y su color (suplementos) */
    .input('guia', sql.Int, entero(n.guia))
    .input('color_guia', sql.Int, entero(n.color_guia))
    .input('desglose', sql.Bit, 1)
    /* impresión digital: importe fijo, como el enrollable */
    .input('impresion', sql.Int, l.impresion === true || l.impresion === 1 ? 1 : 0)
    .output('tarifa', sql.Int)
    .output('mensaje', sql.VarChar(250))
    .output('aviso', sql.VarChar(250));
  [d('base'), d('importe_impresion'), d('suplementos'), d('unitario'), d('total')].forEach(([nombre, tipo]) => request.output(nombre, tipo));
  /* sqlLeroy/31: C1 y lacado RAL de la rejilla del cliente; sin el script no se piden */
  const nuevo = await spTiene(pool, 'sp_acc_mini_precio_linea', 'c1_total');
  if (nuevo) {
    [d('c1_unitario'), d('c1_total'), d('importe_ral'), d('c1_ral')].forEach(([nombre, tipo]) => request.output(nombre, tipo));
    request.output('c1', sql.VarChar(25));
  }
  const r = await request.execute('sp_acc_mini_precio_linea');
  const o = r.output;
  if (r.returnValue !== 0) {
    return { codigo: r.returnValue, mensaje: o.mensaje || 'No se puede calcular el precio', aviso: o.aviso || null };
  }
  /* sqlLeroy/31: con rejilla del cliente (Leroy) no hay T1/T2: el precio sale de su tarifa de siempre */
  const conRejilla = nuevo && !TIPOS_TARIFA.includes(l.tipo_tarifa) && o.tarifa !== null;
  return {
    codigo: 0,
    aviso: o.aviso || null,
    tipo_tarifa: conRejilla ? null : l.tipo_tarifa,
    tarifa: o.tarifa,
    base: o.base, impresion: o.importe_impresion, suplementos: o.suplementos, unitario: o.unitario, total: o.total,
    /* sqlLeroy/31: C1 (solo perfiles con coeficiente_c1; si no, null) y el lacado RAL (por unidad) */
    c1: nuevo ? o.c1 || null : null, c1_unitario: nuevo ? o.c1_unitario : null, c1_total: nuevo ? o.c1_total : null,
    ral: nuevo && Number(o.importe_ral) ? { importe: o.importe_ral, c1: o.c1_ral } : null,
    desglose: await nombresPerfilDesgloseMini(pool, cliente, n, (r.recordset || []).map(f => ({
      concepto: f.concepto, elemento: f.elemento, detalle: f.detalle, importe: f.importe, c1: f.c1 === undefined ? null : f.c1
    })))
  };
}

/* sqlLeroy/31: el desglose sale del SP con los nombres del maestro: se pasan a los del perfil del cliente, en pantalla y en lo que
   se graba (como el vertical). Sin nombre propio, el del maestro */
async function nombresPerfilDesgloseMini(pool, cliente, n, desglose) {
  try {
    const s = await surtido.surtidoDeCliente(pool, cliente);
    const opcion = (catalogo, id, nombre) => {
      if (!id || !nombre) return nombre;
      const r = s.filtrarOpciones(catalogo, [{ id, nombre }]);
      return r.length ? r[0].nombre : nombre;
    };
    const porConcepto = {
      'Tipo de junquillo': ['mini_junquillos', 'junquillo'], 'Color de perfilería': ['mini_colores_perfil', 'color_perfil'],
      'Color RAL': ['mini_colores_ral', 'color_ral'], 'Lacado RAL': ['mini_colores_ral', 'color_ral'],
      'Color de cadena': ['mini_colores_cadena', 'color_cadena'], 'Color de tapas': ['mini_colores_tapa', 'color_tapa'],
      'Guía': ['mini_guias', 'guia'], 'Color de guía': ['mini_colores_guia', 'color_guia']
    };
    /* la base con tejido (rejilla del cliente): nombre y color del tejido en el perfil */
    const tejido = entero(n.tejido);
    const t = tejido ? s.filtrarTejidos('MINI', [{ id: tejido, nombre: null, color: null }])[0] : null;
    return desglose.map(f => {
      if (f.concepto === 'Base' && t && t.nombre && f.elemento !== 'Solar Mini') {
        return Object.assign({}, f, { elemento: t.nombre + (t.color ? ' ' + t.color : '') });
      }
      const c = porConcepto[f.concepto];
      return c ? Object.assign({}, f, { elemento: opcion(c[0], entero(n[c[1]]), f.elemento) }) : f;
    });
  } catch (err) {
    console.error('desglose del Solar Mini: no se pudieron aplicar los nombres del perfil', err.message);
    return desglose;
  }
}

/* POST /acc_cfg/mini/precio/:cliente   body: una línea de Solar Mini. No graba nada */
async function mini_precio(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  const l = req.body || {};
  if (!l.nmini) return res.status(400).send({ message: 'Falta la selección del Solar Mini' });
  try {
    const pool = await sql.connect();
    if (!await miniActivo(pool, cliente)) {
      return res.status(403).send({ message: 'El cliente no tiene activado el configurador nuevo del Solar Mini' });
    }
    /* Fase 2: lo que el perfil del cliente no ve, o medidas fuera de los límites del tejido */
    const errorM = await prepararMedidasMini(pool, l);
    if (errorM) return res.status(400).send({ message: errorM });
    const errorPerfil = (await surtido.surtidoDeCliente(pool, cliente)).validarLinea('MINI', l);
    if (errorPerfil) return res.status(400).send({ message: errorPerfil });
    const p = await precioLineaMini(pool, cliente, l);
    if (p.codigo !== 0) return res.status(400).send({ message: p.mensaje, codigo: p.codigo, aviso: p.aviso });
    res.status(200).send(p);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* ---------------- CAJÓN ZIP (sqlCajonZip/01-05) ----------------
   Producto propio (tipo 6), con sus listas (Productos → Cajón ZIP), su interruptor (SOL_ACC_ZIP_CLIENTE) y su
   tarifa (la del modelo de cajón en el generador). La raíz es el modelo de cajón. Una línea de Cajón ZIP:
   { TipoCortina: 6, ancho, alto, cantidad, codeCentro, tipo_tarifa ('T1' o 'T2'),
     nzip: { modelo_cajon, soporte, posicion_salida, color_cajon, vista (opcional desde sqlCajonZip/15: 'EXTERIOR', 'INTERIOR' o nada),
             tejido (SOL_TEJIDOS_MAESTRO.idrow), tejido_cara (V / R, sqlTejidos/06), tipo_motor, modelo_motor, mando, posicion (1 Derecha, 2 Izquierda),
             guia, color_guia, contrapeso, color_contrapeso, lacado },
     estancia_id, estancia_obs } */

/* Mensajes de los códigos de sp_acc_zip_pedido_tipo_6_add / sp_acc_zip_presupuesto_tipo_6_add (sqlCajonZip/05) */
const ERRORES_ZIP = {
  '-1': 'El documento no existe',
  '-2': 'El cliente no tiene activado el configurador nuevo del Cajón ZIP',
  '-21': 'Precio de la línea incoherente',
  '-22': 'Desglose del precio no válido',
  '-23': 'Falta la tarifa (T1 o T2) con la que se calculó el precio',
  '-30': 'Modelo de cajón no válido',
  '-31': 'El soporte no es de ese modelo de cajón',
  '-32': 'La posición de salida no es de ese modelo de cajón',
  '-33': 'El color del cajón no es de ese modelo de cajón',
  '-34': 'El tejido no está disponible para el Cajón ZIP',
  '-35': 'El tipo de motor no es de ese modelo de cajón',
  '-36': 'El motor no es de ese tipo de motor',
  '-37': 'El mando no es de ese motor',
  '-38': 'La guía no es de ese modelo de cajón',
  '-39': 'El color de la guía no es de esa guía',
  '-40': 'El contrapeso no es de esa guía',
  '-41': 'El color del contrapeso no es de ese contrapeso',
  '-42': 'Lacado no válido',
  '-44': 'Posición del mando no válida',
  '-45': 'Faltan las medidas o la cantidad',
  '-46': 'La impresión digital necesita un tejido que la admita',
  /* sqlCajonZip/13: el color del cajón es un color de la lista o un RAL, nunca los dos */
  '-47': 'El color del cajón es un color de la lista o un RAL, no los dos',
  /* sqlTejidos/06 */
  '-48': 'Elija la cara del tejido (V o R): es un tejido reversible'
};

/* Interruptor del Cajón ZIP (sqlCajonZip/02), independiente de los del enrollable y del Solar Mini */
async function zipActivo(pool, cliente) {
  const result = await pool.request().input('cliente', sql.Int, cliente)
    .query('select 1 as ok from dbo.SOL_ACC_ZIP_CLIENTE where cliente = @cliente and activo = 1');
  return result.recordset.length > 0;
}

/* GET /acc_cfg/zip/activo/:cliente — ante cualquier duda, false: el cliente sigue con el configurador de siempre */
async function zip_activo(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(200).send({ activo: false });
  try {
    const pool = await sql.connect();
    res.status(200).send({ activo: await zipActivo(pool, cliente) });
  } catch (err) {
    console.error(err);
    res.status(200).send({ activo: false });
  }
}

/* GET /acc_cfg/zip/opciones/:cliente — todas las listas activas del Cajón ZIP con sus relaciones (ids de las
   opciones activas de cada una), para resolver la cascada en el navegador, y sus tejidos del maestro */
async function zip_opciones(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  try {
    const pool = await sql.connect();
    if (!await zipActivo(pool, cliente)) {
      return res.status(403).send({ message: 'El cliente no tiene activado el configurador nuevo del Cajón ZIP' });
    }
    /* Lo que ve el perfil del cliente y con qué nombre (Fase 2) */
    const s = await surtido.surtidoDeCliente(pool, cliente, surtido.idiomaDe(req));
    const q = async (consulta) => (await pool.request().query(consulta)).recordset;
    const lista = (tabla, extra = '') => q(`select id, codigo, nombre${extra} from dbo.${tabla} where activo = 1 order by orden, nombre`);
    /* sqlAccionamientos/43: ancho mínimo de cada modelo de motor (sin el script, sin mínimo) */
    const anchoMinZip = await tieneColumna(pool, 'SOL_ACC_ZIP_MODELO_MOTOR', 'ancho_min') ? 'ancho_min' : 'null as ancho_min';
    const [modelosCajon, soportes, salidas, colores, tiposMotor, modelosMotor, mandos, guias, contrapesos, lacados,
           mcSop, mcSal, mcCol, mcTm, mcGuia, mmMan, gCon, gCol, cCol, tejidos, posiciones] = await Promise.all([
      lista('SOL_ACC_ZIP_MODELO_CAJON').then(conPerfil(s, 'zip_modelos_cajon')),
      lista('SOL_ACC_ZIP_SOPORTE').then(conPerfil(s, 'zip_soportes')),
      lista('SOL_ACC_ZIP_POSICION_SALIDA').then(conPerfil(s, 'zip_posiciones_salida')),
      lista('SOL_ACC_ZIP_COLOR', ', ral, hex').then(conPerfil(s, 'zip_colores')),
      lista('SOL_ACC_ZIP_TIPO_MOTOR').then(conPerfil(s, 'zip_tipos_motor')),
      lista('SOL_ACC_ZIP_MODELO_MOTOR', `, tipo_motor_id, ${anchoMinZip}`).then(conPerfil(s, 'zip_modelos_motor')),
      lista('SOL_ACC_ZIP_MANDO').then(conPerfil(s, 'zip_mandos')),
      lista('SOL_ACC_ZIP_GUIA').then(conPerfil(s, 'zip_guias')),
      lista('SOL_ACC_ZIP_CONTRAPESO').then(conPerfil(s, 'zip_contrapesos')),
      lista('SOL_ACC_ZIP_LACADO', ', hex, tipo').then(conPerfil(s, 'zip_lacados')),
      q('select modelo_cajon_id, soporte_id from dbo.SOL_ACC_ZIP_MODELO_CAJON_SOPORTE'),
      q('select modelo_cajon_id, posicion_salida_id from dbo.SOL_ACC_ZIP_MODELO_CAJON_POSICION_SALIDA'),
      q('select modelo_cajon_id, color_id from dbo.SOL_ACC_ZIP_MODELO_CAJON_COLOR'),
      q('select modelo_cajon_id, tipo_motor_id from dbo.SOL_ACC_ZIP_MODELO_CAJON_TIPO_MOTOR'),
      q('select modelo_cajon_id, guia_id from dbo.SOL_ACC_ZIP_MODELO_CAJON_GUIA'),
      q('select modelo_motor_id, mando_id from dbo.SOL_ACC_ZIP_MODELO_MOTOR_MANDO'),
      q('select guia_id, contrapeso_id from dbo.SOL_ACC_ZIP_GUIA_CONTRAPESO'),
      q('select guia_id, color_id from dbo.SOL_ACC_ZIP_GUIA_COLOR'),
      q('select contrapeso_id, color_id from dbo.SOL_ACC_ZIP_CONTRAPESO_COLOR'),
      /* una fila por tejido + color + criterio; el configurador elige el criterio según el ancho */
      q(`select m.idrow as id, m.nombre, m.color, m.criterio, m.grupo, isnull(m.impresion_digital, 0) as impresion_digital, t.descripcion as tipo
         from dbo.SOL_ACC_ZIP_TEJIDO zt
         join dbo.SOL_TEJIDOS_MAESTRO m on m.idrow = zt.tejido and m.activo = 1
         left join dbo.SOL_TEJIDOS_TIPOS t on t.idrow = m.tipo_tejido
         order by t.descripcion, m.nombre, m.color, m.criterio`),
      /* posición del mando: Derecha e Izquierda del catálogo de siempre (como el enrollable nuevo) */
      q('select idrow as id, descripcion as nombre from dbo.SOL_ARTICULOS_POSICIONMANDO where idrow in (1, 2) order by idrow')
    ]);

    /* Solo se enlazan ids de opciones activas: una opción oculta desaparece de todas las listas */
    const activos = (filas) => new Set(filas.map(f => f.id));
    const filtrar = (ids, conjunto) => (ids || []).filter(id => conjunto.has(id));
    const sopA = activos(soportes), salA = activos(salidas), colA = activos(colores), tmA = activos(tiposMotor),
          guiaA = activos(guias), manA = activos(mandos), conA = activos(contrapesos);
    const sopPorModelo = agrupar(mcSop, 'modelo_cajon_id', 'soporte_id');
    const salPorModelo = agrupar(mcSal, 'modelo_cajon_id', 'posicion_salida_id');
    const colPorModelo = agrupar(mcCol, 'modelo_cajon_id', 'color_id');
    const tmPorModelo = agrupar(mcTm, 'modelo_cajon_id', 'tipo_motor_id');
    const guiaPorModelo = agrupar(mcGuia, 'modelo_cajon_id', 'guia_id');
    const manPorMotor = agrupar(mmMan, 'modelo_motor_id', 'mando_id');
    const conPorGuia = agrupar(gCon, 'guia_id', 'contrapeso_id');
    const colPorGuia = agrupar(gCol, 'guia_id', 'color_id');
    const colPorContrapeso = agrupar(cCol, 'contrapeso_id', 'color_id');

    /* sqlLeroy/38-41: rejilla del cliente (Leroy: su tarifa de siempre, sin T1/T2 ni impresión digital). Con rejilla, cada tejido
       lleva su serie y color de hoy (foto de su pantalla de siempre). Sin los scripts, como antes */
    const rejillaFilas = await q(`select tejido from dbo.SOL_ACC_TARIFA_REJILLA where cliente = ${cliente} and producto = 6`)
      .catch(() => []);
    const tejidosPerfil = s.filtrarTejidos('ZIP', tejidos);
    if (rejillaFilas.length) {
      tejidosPerfil.forEach(t => { t.impresion_digital = 0; });
      const antiguos = await q(`select tejido_maestro, tejido_antiguo, color_antiguo from dbo.CFG_TEJIDO_EQUIVALENCIA
        where cliente = ${cliente} and producto = 6 and tejido_maestro is not null and origen <> 'EXCLUIDO'
        order by tejido_maestro, tejido_antiguo, color_antiguo`).catch(() => []);
      const porMaestro = {};
      antiguos.forEach(a => { if (!porMaestro[a.tejido_maestro]) porMaestro[a.tejido_maestro] = { tejido: a.tejido_antiguo, color: a.color_antiguo }; });
      tejidosPerfil.forEach(t => { t.antiguo = porMaestro[t.id] || null; });
    }
    /* sqlTejidos/04: tejidos reversibles (color V y color R) del cajón ZIP */
    const cara = await caraTejido(pool, 6);
    marcarReversibles(tejidosPerfil, cara);

    res.status(200).send({
      modelosCajon: modelosCajon.map(m => Object.assign(m, {
        soportes: filtrar(sopPorModelo[m.id], sopA), salidas: filtrar(salPorModelo[m.id], salA),
        colores: filtrar(colPorModelo[m.id], colA), tiposMotor: filtrar(tmPorModelo[m.id], tmA),
        guias: filtrar(guiaPorModelo[m.id], guiaA)
      })),
      soportes, salidas, colores,
      /* cada tipo de motor con sus modelos, y cada modelo con sus mandos */
      tiposMotor: tiposMotor.map(t => Object.assign(t, {
        modelos: modelosMotor.filter(m => m.tipo_motor_id === t.id)
          .map(m => ({ id: m.id, codigo: m.codigo, nombre: m.nombre, ancho_min: m.ancho_min === null ? null : Number(m.ancho_min),
                       mandos: filtrar(manPorMotor[m.id], manA) }))
      })),
      mandos,
      guias: guias.map(g => Object.assign(g, { contrapesos: filtrar(conPorGuia[g.id], conA), colores: filtrar(colPorGuia[g.id], colA) })),
      contrapesos: contrapesos.map(c => Object.assign(c, { colores: filtrar(colPorContrapeso[c.id], colA) })),
      lacados,
      tejidos: tejidosPerfil,
      /* sqlTejidos/04: el cajón ZIP ofrece la cara de los tejidos reversibles (tejidos[].reverso) */
      cara_tejido: cara.activa,
      posiciones,
      /* sqlLeroy/38-41: el cliente valora con su rejilla (sin elegir T1/T2) */
      rejilla: rejillaFilas.length > 0
    });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* Precio de una línea de Cajón ZIP con sp_acc_zip_precio_linea (sqlCajonZip/04): base de la tarifa del modelo
   de cajón (T1 o T2 con el tejido del maestro) + suplementos de sus listas. Misma respuesta que precioLineaMini */
async function precioLineaZip(pool, cliente, l) {
  const n = l.nzip || {};
  const d = (nombre) => [nombre, sql.Decimal(12, 2)];
  const request = pool.request()
    .input('cliente', sql.Int, cliente)
    .input('ancho', sql.Decimal(12, 2), medida(l.ancho))
    .input('alto', sql.Decimal(12, 2), medida(l.alto))
    .input('cantidad', sql.Int, entero(l.cantidad) || 1)
    .input('modelo_cajon', sql.Int, entero(n.modelo_cajon))
    .input('tejido', sql.Int, entero(n.tejido))
    .input('tipo_tarifa', sql.VarChar(2), TIPOS_TARIFA.includes(l.tipo_tarifa) ? l.tipo_tarifa : null)
    .input('soporte', sql.Int, entero(n.soporte))
    .input('posicion_salida', sql.Int, entero(n.posicion_salida))
    .input('color_cajon', sql.Int, entero(n.color_cajon))
    .input('tipo_motor', sql.Int, entero(n.tipo_motor))
    .input('modelo_motor', sql.Int, entero(n.modelo_motor))
    .input('mando', sql.Int, entero(n.mando))
    .input('guia', sql.Int, entero(n.guia))
    .input('color_guia', sql.Int, entero(n.color_guia))
    .input('contrapeso', sql.Int, entero(n.contrapeso))
    .input('color_contrapeso', sql.Int, entero(n.color_contrapeso))
    .input('lacado', sql.Int, entero(n.lacado))
    .input('desglose', sql.Bit, 1)
    /* impresión digital: importe fijo por cortina del producto (sqlImpresion/02) */
    .input('impresion', sql.Int, l.impresion === true || l.impresion === 1 ? 1 : 0)
    .output('tarifa', sql.Int)
    .output('mensaje', sql.VarChar(250))
    .output('aviso', sql.VarChar(250));
  [d('base'), d('importe_impresion'), d('suplementos'), d('unitario'), d('total')].forEach(([nombre, tipo]) => request.output(nombre, tipo));
  /* sqlLeroy/40: C1 y lacado RAL de la rejilla del cliente; sin el script no se piden */
  const nuevo = await spTiene(pool, 'sp_acc_zip_precio_linea', 'c1_total');
  if (nuevo) {
    [d('c1_unitario'), d('c1_total'), d('importe_ral'), d('c1_ral')].forEach(([nombre, tipo]) => request.output(nombre, tipo));
    request.output('c1', sql.VarChar(25));
  }
  const r = await request.execute('sp_acc_zip_precio_linea');
  const o = r.output;
  if (r.returnValue !== 0) {
    return { codigo: r.returnValue, mensaje: o.mensaje || 'No se puede calcular el precio', aviso: o.aviso || null };
  }
  /* sqlLeroy/40: con rejilla del cliente (Leroy) no hay T1/T2: el precio sale de su tarifa de siempre */
  const conRejilla = nuevo && !TIPOS_TARIFA.includes(l.tipo_tarifa) && o.tarifa !== null;
  return {
    codigo: 0,
    aviso: o.aviso || null,
    tipo_tarifa: conRejilla ? null : l.tipo_tarifa,
    tarifa: o.tarifa,
    base: o.base, impresion: o.importe_impresion, suplementos: o.suplementos, unitario: o.unitario, total: o.total,
    /* sqlLeroy/40: C1 (solo perfiles con coeficiente_c1; si no, null) y el lacado RAL (por unidad) */
    c1: nuevo ? o.c1 || null : null, c1_unitario: nuevo ? o.c1_unitario : null, c1_total: nuevo ? o.c1_total : null,
    ral: nuevo && Number(o.importe_ral) ? { importe: o.importe_ral, c1: o.c1_ral } : null,
    desglose: await nombresPerfilDesgloseZip(pool, cliente, n, (r.recordset || []).map(f => ({
      concepto: f.concepto, elemento: f.elemento, detalle: f.detalle, importe: f.importe, c1: f.c1 === undefined ? null : f.c1
    })))
  };
}

/* sqlLeroy/40: el desglose sale del SP con los nombres de Productos: se pasan a los del perfil del cliente, en pantalla y en lo que
   se graba (como el Solar Mini). Sin nombre propio, el de Productos */
async function nombresPerfilDesgloseZip(pool, cliente, n, desglose) {
  try {
    const s = await surtido.surtidoDeCliente(pool, cliente);
    const opcion = (catalogo, id, nombre) => {
      if (!id || !nombre) return nombre;
      const r = s.filtrarOpciones(catalogo, [{ id, nombre }]);
      return r.length ? r[0].nombre : nombre;
    };
    const porConcepto = {
      'Modelo de cajón': ['zip_modelos_cajon', 'modelo_cajon'], 'Soporte': ['zip_soportes', 'soporte'],
      'Posición de salida': ['zip_posiciones_salida', 'posicion_salida'], 'Color del cajón': ['zip_colores', 'color_cajon'],
      'Tipo de motor': ['zip_tipos_motor', 'tipo_motor'], 'Motor': ['zip_modelos_motor', 'modelo_motor'],
      'Mando': ['zip_mandos', 'mando'], 'Guía': ['zip_guias', 'guia'], 'Color de la guía': ['zip_colores', 'color_guia'],
      'Contrapeso': ['zip_contrapesos', 'contrapeso'], 'Color del contrapeso': ['zip_colores', 'color_contrapeso'],
      'Lacado': ['zip_lacados', 'lacado'], 'Lacado RAL': ['zip_lacados', 'lacado']
    };
    /* la base con tejido (rejilla del cliente): modelo de cajón, nombre y color del tejido en el perfil */
    const tejido = entero(n.tejido);
    const t = tejido ? s.filtrarTejidos('ZIP', [{ id: tejido, nombre: null, color: null }])[0] : null;
    return desglose.map(f => {
      if (f.concepto === 'Base' && t && t.nombre && /^Tarifa \d+ del cliente/.test(f.detalle || '')) {
        const m = s.filtrarOpciones('zip_modelos_cajon', [{ id: entero(n.modelo_cajon), nombre: '' }]);
        return Object.assign({}, f, { elemento: [m.length ? m[0].nombre : '', t.nombre, t.color].filter(x => x).join(' ') });
      }
      const c = porConcepto[f.concepto];
      return c ? Object.assign({}, f, { elemento: opcion(c[0], entero(n[c[1]]), f.elemento) }) : f;
    });
  } catch (err) {
    console.error('desglose del Cajón ZIP: no se pudieron aplicar los nombres del perfil', err.message);
    return desglose;
  }
}

/* POST /acc_cfg/zip/precio/:cliente   body: una línea de Cajón ZIP. No graba nada */
async function zip_precio(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  const l = req.body || {};
  if (!l.nzip) return res.status(400).send({ message: 'Falta la selección del Cajón ZIP' });
  const errorM = errorMedidas(l);
  if (errorM) return res.status(400).send({ message: errorM });
  try {
    const pool = await sql.connect();
    if (!await zipActivo(pool, cliente)) {
      return res.status(403).send({ message: 'El cliente no tiene activado el configurador nuevo del Cajón ZIP' });
    }
    /* Fase 2: lo que el perfil del cliente no ve, o medidas fuera de los límites del tejido */
    const errorPerfil = (await surtido.surtidoDeCliente(pool, cliente)).validarLinea('ZIP', l);
    if (errorPerfil) return res.status(400).send({ message: errorPerfil });
    /* sqlAccionamientos/43: ancho mínimo del motor */
    const errorMotor = await errorAnchoMotor(pool, 'ZIP', l);
    if (errorMotor) return res.status(400).send({ message: errorMotor });
    const p = await precioLineaZip(pool, cliente, l);
    if (p.codigo !== 0) return res.status(400).send({ message: p.mensaje, codigo: p.codigo, aviso: p.aviso });
    res.status(200).send(p);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* Alta de una línea de Cajón ZIP dentro de la transacción del documento */
async function altaLineaZip(transaction, doc, idDocumento, l, p) {
  const n = l.nzip || {};
  const req = new sql.Request(transaction)
    .input(doc.id, sql.Int, idDocumento)
    .input('centro', sql.Int, entero(l.codeCentro) || 1)
    .input('modelo_cajon', sql.Int, entero(n.modelo_cajon))
    .input('ancho', sql.Decimal(12, 2), medida(l.ancho))
    .input('alto', sql.Decimal(12, 2), medida(l.alto))
    .input('cantidad', sql.Int, entero(l.cantidad))
    .input('soporte', sql.Int, entero(n.soporte))
    .input('posicion_salida', sql.Int, entero(n.posicion_salida))
    .input('color_cajon', sql.Int, entero(n.color_cajon))
    /* sqlCajonZip/15: la vista ya no se pide (null); las líneas antiguas que la traen la conservan */
    .input('vista', sql.VarChar(10), n.vista ? String(n.vista).toUpperCase().substring(0, 10) : null)
    .input('tejido', sql.Int, entero(n.tejido))
    .input('tipo_motor', sql.Int, entero(n.tipo_motor))
    .input('modelo_motor', sql.Int, entero(n.modelo_motor))
    .input('mando', sql.Int, entero(n.mando))
    .input('posicion', sql.Int, entero(n.posicion))
    .input('guia', sql.Int, entero(n.guia))
    .input('color_guia', sql.Int, entero(n.color_guia))
    .input('contrapeso', sql.Int, entero(n.contrapeso))
    .input('color_contrapeso', sql.Int, entero(n.color_contrapeso))
    .input('lacado', sql.Int, entero(n.lacado))
    .input('estancia_id', sql.Int, enteroAntiguo(l.estancia_id))
    .input('estancia', sql.VarChar(2500), texto(l.estancia_obs, 2500))
    .input('pvp_unitario', sql.Decimal(12, 2), p.unitario)
    .input('desglose', sql.Xml, desgloseXml(p.desglose))
    .input('tipo_tarifa', sql.VarChar(2), p.tipo_tarifa)
    /* sqlImpresion/03 */
    .input('impresion', sql.Int, l.impresion === true || l.impresion === 1 ? 1 : 0)
    .input('impresion_imagen', sql.VarChar(250), texto(l.impresion_imagen, 250));
  /* sqlLeroy/41: el C1 de toda la línea (clientes con rejilla), si el SP ya lo admite */
  if (p.c1_total !== null && p.c1_total !== undefined
      && await spTiene({ request: () => new sql.Request(transaction) }, doc.lineaZip, 'c1_total')) {
    req.input('c1_total', sql.Decimal(12, 2), p.c1_total);
  }
  /* sqlTejidos/06: cara del tejido reversible, si el SP ya la admite */
  if (await spTiene({ request: () => new sql.Request(transaction) }, doc.lineaZip, 'tejido_cara')) {
    req.input('tejido_cara', sql.Char(1), caraLinea(n.tejido_cara));
  }
  return req.execute(doc.lineaZip);
}

/* ---------------- VERTICAL (sqlVertical 01-05; interruptor propio SOL_ACC_VER_CLIENTE; tipo 3) ---------------- */

/* Mensajes de los códigos de sp_acc_ver_pedido_tipo_3_add / sp_acc_ver_presupuesto_tipo_3_add (sqlVertical/04) */
const ERRORES_VER = {
  '-1': 'El documento no existe',
  '-2': 'El cliente no tiene activado el configurador nuevo del Vertical',
  '-21': 'Precio de la línea incoherente',
  '-22': 'Desglose del precio no válido',
  '-50': 'Tipo de vertical no válido',
  '-51': 'Esa modalidad no está disponible para el tipo de vertical',
  /* sqlLeroy/23: con la tarifa del cliente (Leroy), el solo riel también lleva ancho de lama */
  '-52': 'Ancho de lama no válido para ese tipo y esa modalidad',
  '-53': 'Posición del mecanismo no válida para ese tipo y esa modalidad',
  '-54': 'Color del riel no válido para ese tipo y esa modalidad',
  '-55': 'Accionamiento no válido para ese tipo y esa modalidad',
  '-56': 'Soporte no válido para ese tipo y esa modalidad',
  '-57': 'Recogida no válida para ese tipo y esa modalidad',
  '-58': 'El tejido no está disponible para ese tipo de vertical (o la modalidad no lleva tejido)',
  /* sqlLeroy/23: la combinada, en los tipos con su elemento COMBINADA (Normal e Inclinada) */
  '-59': 'Combinada no válida: solo en la completa de los tipos que la admiten y con otro color del mismo tejido',
  '-60': 'Medidas o cantidad no válidas para esa modalidad',
  '-61': 'Inclinada: indique el espacio a cubrir y el alto mínimo y máximo (mínimo menor que máximo, 30° como mucho)',
  '-62': 'La impresión digital solo se puede pedir en la completa y con un tejido que la admita (sin combinar colores, salvo con tarifa del cliente)'
};

/* Interruptor del Vertical (sqlVertical/02), independiente de los demás productos */
async function verActivo(pool, cliente) {
  const result = await pool.request().input('cliente', sql.Int, cliente)
    .query('select 1 as ok from dbo.SOL_ACC_VER_CLIENTE where cliente = @cliente and activo = 1');
  return result.recordset.length > 0;
}

/* Medidas del Vertical: cada modalidad lleva las suyas (solo tejido sin ancho, solo mecanismo sin alto, la
   inclinada con alto mínimo y máximo); qué toca a cada una lo comprueba el SP (-60/-61). Aquí solo que las que
   lleguen sean números > 0 en pasos de 0,5 y que la cantidad sea un entero > 0 */
function errorMedidasVer(l) {
  const n = l.nver || {};
  const vacio = (v) => v === null || v === undefined || v === '';
  const nombres = { ancho: l.ancho, alto: l.alto, 'alto mínimo': n.alto_min, 'alto máximo': n.alto_max };
  for (const nombre of Object.keys(nombres)) {
    if (!vacio(nombres[nombre]) && medida(nombres[nombre]) === null) {
      return `El ${nombre} tiene que ser mayor que 0 y en múltiplos de 0,5 cm`;
    }
  }
  const cantidad = Number(l.cantidad);
  if (!Number.isInteger(cantidad) || cantidad <= 0) return 'La cantidad tiene que ser un número entero mayor que 0';
  return '';
}

/* Medida opcional: null si no llega */
function medidaVer(value) {
  return value === null || value === undefined || value === '' ? null : medida(value);
}

/* GET /acc_cfg/ver/activo/:cliente — ante cualquier duda, false */
async function ver_activo(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(200).send({ activo: false });
  try {
    const pool = await sql.connect();
    res.status(200).send({ activo: await verActivo(pool, cliente) });
  } catch (err) {
    console.error(err);
    res.status(200).send({ activo: false });
  }
}

/* GET /acc_cfg/ver/opciones/:cliente — los tipos de vertical activos, cada uno con SUS listas (solo lo activo),
   sus modalidades y los ids de sus tejidos; los tejidos del maestro van una sola vez */
async function ver_opciones(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  try {
    const pool = await sql.connect();
    if (!await verActivo(pool, cliente)) {
      return res.status(403).send({ message: 'El cliente no tiene activado el configurador nuevo del Vertical' });
    }
    /* Lo que ve el perfil del cliente y con qué nombre (Fase 2) */
    const s = await surtido.surtidoDeCliente(pool, cliente, surtido.idiomaDe(req));
    const q = async (consulta) => (await pool.request().query(consulta)).recordset;
    const porTipo = (tabla, extra = '') =>
      q(`select id, tipo_id, codigo, nombre${extra} from dbo.${tabla} where activo = 1 order by orden, ${extra ? 'valor' : 'nombre'}`);
    /* sqlAccionamientos/43: ancho mínimo del accionamiento MOTOR de cada tipo (sin el script, sin mínimo) */
    const anchoMinVer = await tieneColumna(pool, 'SOL_ACC_VER_ACCIONAMIENTO', 'ancho_min') ? 'cast(ancho_min as float)' : 'null';
    const [tipos, modalidades, tipoMod, lamas, posiciones, rieles, accionamientos, soportes, recogidas, tipoTej, tejidos] = await Promise.all([
      q('select id, codigo, nombre from dbo.SOL_ACC_VER_TIPO where activo = 1 order by orden, nombre').then(conPerfil(s, 'ver_tipos')),
      q('select id, codigo, nombre from dbo.SOL_ACC_VER_MODALIDAD where activo = 1 order by orden, nombre').then(conPerfil(s, 'ver_modalidades')),
      q('select tipo_id, modalidad_id from dbo.SOL_ACC_VER_TIPO_MODALIDAD'),
      /* ancho de lama: el nombre es opcional; si no lo hay se enseña el valor en mm */
      q(`select id, tipo_id, codigo, isnull(nombre, cast(cast(valor as float) as varchar(20)) + ' mm') as nombre, valor
         from dbo.SOL_ACC_VER_ANCHO_LAMA where activo = 1 order by orden, valor`).then(conPerfil(s, 'ver_anchos_lama')),
      porTipo('SOL_ACC_VER_POSICION_MECANISMO').then(conPerfil(s, 'ver_posiciones_mecanismo')),
      /* con hex (sqlColoresMuestra/01); porTipo con extra ordena por valor, que el riel no tiene */
      q('select id, tipo_id, codigo, nombre, hex from dbo.SOL_ACC_VER_COLOR_RIEL where activo = 1 order by orden, nombre').then(conPerfil(s, 'ver_colores_riel')),
      q(`select id, tipo_id, codigo, nombre, ${anchoMinVer} as ancho_min from dbo.SOL_ACC_VER_ACCIONAMIENTO
         where activo = 1 order by orden, nombre`).then(conPerfil(s, 'ver_accionamientos')),
      porTipo('SOL_ACC_VER_SOPORTE').then(conPerfil(s, 'ver_soportes')),
      porTipo('SOL_ACC_VER_RECOGIDA').then(conPerfil(s, 'ver_recogidas')),
      q('select vt.tipo_id, vt.tejido from dbo.SOL_ACC_VER_TIPO_TEJIDO vt join dbo.SOL_TEJIDOS_MAESTRO m on m.idrow = vt.tejido and m.activo = 1'),
      /* una fila por tejido + color + criterio, solo los que tiene algún tipo */
      q(`select m.idrow as id, m.nombre, m.color, m.criterio, m.grupo, isnull(m.impresion_digital, 0) as impresion_digital, t.descripcion as tipo
         from dbo.SOL_TEJIDOS_MAESTRO m
         left join dbo.SOL_TEJIDOS_TIPOS t on t.idrow = m.tipo_tejido
         where m.activo = 1 and exists (select 1 from dbo.SOL_ACC_VER_TIPO_TEJIDO vt where vt.tejido = m.idrow)
         order by t.descripcion, m.nombre, m.color, m.criterio`)
    ]);

    /* Solo se enlazan modalidades activas */
    const modA = new Set(modalidades.map(m => m.id));
    const modPorTipo = agrupar(tipoMod, 'tipo_id', 'modalidad_id');
    const tejPorTipo = agrupar(tipoTej.filter(r => s.veTejido('VER', r.tejido)), 'tipo_id', 'tejido');
    const de = (filas, tipo) => filas.filter(f => f.tipo_id === tipo).map(f => {
      const { tipo_id, ...resto } = f;
      return resto;
    });

    /* sqlLeroy/20-23: rejilla del cliente (Leroy: su tarifa de siempre), combinada por tipo (sqlLeroy/21), códigos 48 del
       cliente y, con rejilla, la foto del tejido de su pantalla de siempre. Sin los scripts, como antes */
    const rejillaFilas = await q(`select tejido, impresion from dbo.SOL_ACC_TARIFA_REJILLA where cliente = ${cliente} and producto = 3`)
      .catch(() => []);
    const combinadas = await q(`select tipo_id from dbo.SOL_ACC_VER_COMBINADA where codigo = 'COMBINADA' and activo = 1`)
      .catch(() => null);
    const codigosFilas = await q(`select catalogo, clave, codigo from dbo.CFG_CLIENTE_CODIGO where cliente = ${cliente} and ambito = 'OPCION'`)
      .catch(() => []);
    const codigos = {};
    codigosFilas.forEach(c => { (codigos[c.catalogo] = codigos[c.catalogo] || {})[c.clave] = c.codigo; });
    const tejidosPerfil = s.filtrarTejidos('VER', tejidos);
    if (rejillaFilas.length) {
      /* con rejilla, solo se imprime lo que tiene tarifa «con impresión» en su rejilla (también con combinada) */
      const conImpresion = new Set(rejillaFilas.filter(f => f.impresion === true || f.impresion === 1).map(f => f.tejido));
      tejidosPerfil.forEach(t => { t.impresion_digital = conImpresion.has(t.id) ? 1 : 0; });
      const antiguos = await q(`select tejido_maestro, tejido_antiguo, color_antiguo from dbo.CFG_TEJIDO_EQUIVALENCIA
        where cliente = ${cliente} and producto = 3 and tejido_maestro is not null and origen <> 'EXCLUIDO'
        order by tejido_maestro, color_antiguo`).catch(() => []);
      const porMaestro = {};
      antiguos.forEach(a => { if (!porMaestro[a.tejido_maestro]) porMaestro[a.tejido_maestro] = { tejido: a.tejido_antiguo, color: a.color_antiguo }; });
      tejidosPerfil.forEach(t => { t.antiguo = porMaestro[t.id] || null; });
    }
    const conCombinada = combinadas ? new Set(combinadas.map(c => c.tipo_id)) : null;

    res.status(200).send({
      tipos: tipos.map(t => Object.assign(t, {
        modalidades: (modPorTipo[t.id] || []).filter(id => modA.has(id)),
        anchosLama: de(lamas, t.id),
        posiciones: de(posiciones, t.id),
        coloresRiel: de(rieles, t.id),
        accionamientos: de(accionamientos, t.id),
        soportes: de(soportes, t.id),
        recogidas: de(recogidas, t.id),
        tejidos: tejPorTipo[t.id] || [],
        /* sqlLeroy/21: admite combinada (sin el script, solo la Normal, como antes) */
        combinada: conCombinada ? conCombinada.has(t.id) : t.codigo === 'NORMAL'
      })),
      modalidades,
      tejidos: tejidosPerfil,
      /* sqlLeroy/20-23: el cliente valora con su rejilla (el solo riel pide ancho de lama, la impresión admite combinada y la
         inclinada) y sus códigos 48 por lista (ver_mecanismo: por tipo de vertical) */
      rejilla: rejillaFilas.length > 0,
      codigos
    });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* Precio de una línea de Vertical con sp_acc_ver_precio_linea (sqlVertical/03 y 10): base por tipo + ancho de lama +
   tejido (mecanismo y tejido, cada uno una línea del desglose; sin tarifa, 0 y aviso) + suplementos de sus listas. Misma respuesta que precioLineaMini. En la inclinada el alto es el máximo */
async function precioLineaVer(pool, cliente, l) {
  const n = l.nver || {};
  const alto = medidaVer(l.alto) !== null ? medidaVer(l.alto) : medidaVer(n.alto_max);
  const d = (nombre) => [nombre, sql.Decimal(12, 2)];
  const request = pool.request()
    .input('cliente', sql.Int, cliente)
    .input('tipo', sql.Int, entero(n.tipo))
    .input('modalidad', sql.Int, entero(n.modalidad))
    .input('ancho', sql.Decimal(12, 2), medidaVer(l.ancho))
    .input('alto', sql.Decimal(12, 2), alto)
    .input('cantidad', sql.Int, entero(l.cantidad) || 1)
    .input('ancho_lama', sql.Int, entero(n.ancho_lama))
    .input('posicion_mecanismo', sql.Int, entero(n.posicion_mecanismo))
    .input('color_riel', sql.Int, entero(n.color_riel))
    .input('accionamiento', sql.Int, entero(n.accionamiento))
    .input('soporte', sql.Int, entero(n.soporte))
    .input('recogida', sql.Int, entero(n.recogida))
    .input('tejido', sql.Int, entero(n.tejido))
    .input('tejido2', sql.Int, entero(n.tejido2))
    .input('desglose', sql.Bit, 1)
    /* impresión digital: importe fijo por cortina del producto, solo completa sin combinada (sqlImpresion/02) */
    .input('impresion', sql.Int, l.impresion === true || l.impresion === 1 ? 1 : 0)
    .output('tarifa', sql.Int)
    .output('mensaje', sql.VarChar(250))
    .output('aviso', sql.VarChar(250));
  [d('base'), d('importe_impresion'), d('suplementos'), d('unitario'), d('total')].forEach(([nombre, tipo]) => request.output(nombre, tipo));
  /* sqlLeroy/22: alto mínimo de la inclinada (30°), C1 por concepto y columnas de la línea; sin el script no se mandan */
  const nuevo = await spTiene(pool, 'sp_acc_ver_precio_linea', 'c1_total');
  if (nuevo) {
    request.input('alto_min', sql.Decimal(12, 2), medidaVer(n.alto_min));
    [d('c1_unitario'), d('c1_total'), d('c1_tejido'), d('c1_combinada'), d('c1_soporte'), d('col_tejido'), d('col_combinada'),
     d('col_soporte')].forEach(([nombre, tipo]) => request.output(nombre, tipo));
    request.output('c1', sql.VarChar(25)).output('num_soportes', sql.Int);
  }
  const r = await request.execute('sp_acc_ver_precio_linea');
  const o = r.output;
  if (r.returnValue !== 0) {
    return { codigo: r.returnValue, mensaje: o.mensaje || 'No se puede calcular el precio', aviso: o.aviso || null };
  }
  const columnas = nuevo ? { tejido: o.col_tejido, combinada: o.col_combinada, soporte: o.col_soporte, num_soportes: o.num_soportes } : null;
  return {
    codigo: 0,
    aviso: o.aviso || null,
    tipo_tarifa: null,
    tarifa: o.tarifa,
    base: o.base, impresion: o.importe_impresion, suplementos: o.suplementos, unitario: o.unitario, total: o.total,
    /* sqlLeroy/22: C1 (solo perfiles con coeficiente_c1; si no, null) y columnas de siempre de la línea (por unidad) */
    columnas,
    c1: nuevo ? o.c1 || null : null, c1_unitario: nuevo ? o.c1_unitario : null, c1_total: nuevo ? o.c1_total : null,
    c1_columnas: nuevo && o.c1_unitario !== null ? { tejido: o.c1_tejido, combinada: o.c1_combinada, soporte: o.c1_soporte } : null,
    /* sqlLeroy/18-23: código 48 del mecanismo del cliente (solo riel, combinada o soportes cobrados), como lo grabará el alta */
    codigo_48: nuevo ? await codigo48Ver(pool, cliente, n, columnas) : null,
    desglose: await nombresPerfilDesgloseVer(pool, cliente, n, (r.recordset || []).map(f => ({
      concepto: f.concepto, elemento: f.elemento, detalle: f.detalle, importe: f.importe, c1: f.c1 === undefined ? null : f.c1
    })))
  };
}

/* sqlLeroy/23: el código 48 del mecanismo que pondrá sp_acc_t3_codigo_48 (CFG_CLIENTE_CODIGO, ver_mecanismo, clave = tipo) */
async function codigo48Ver(pool, cliente, n, columnas) {
  try {
    const r = await pool.request().input('cliente', sql.Int, cliente).input('tipo', sql.VarChar(50), String(entero(n.tipo)))
      .input('modalidad', sql.Int, entero(n.modalidad))
      .query(`select (select codigo from dbo.CFG_CLIENTE_CODIGO where cliente = @cliente and ambito = 'OPCION' and catalogo = 'ver_mecanismo'
                       and clave = @tipo) as codigo,
                     (select codigo from dbo.SOL_ACC_VER_MODALIDAD where id = @modalidad) as modalidad`);
    const f = r.recordset[0] || {};
    if (!f.codigo) return null;
    const toca = f.modalidad === 'SOLO_MECANISMO' || entero(n.tejido2) || (columnas && Number(columnas.num_soportes) > 0);
    return toca ? f.codigo : null;
  } catch (err) {
    return null;
  }
}

/* sqlLeroy/22: el desglose sale del SP con los nombres del maestro (Normal, Cordón, Pared 80 MM): se pasan a los del perfil del
   cliente (Leroy: Vertical, Cordón, Pared 8 cm), en pantalla y en lo que se graba. Sin nombre propio, el del maestro */
async function nombresPerfilDesgloseVer(pool, cliente, n, desglose) {
  try {
    const s = await surtido.surtidoDeCliente(pool, cliente);
    const opcion = (catalogo, id, nombre) => {
      if (!id || !nombre) return nombre;
      const r = s.filtrarOpciones(catalogo, [{ id, nombre }]);
      return r.length ? r[0].nombre : nombre;
    };
    const porConcepto = {
      'Base': ['ver_tipos', 'tipo'], 'Mecanismo': ['ver_tipos', 'tipo'], 'Tipo de vertical': ['ver_tipos', 'tipo'],
      'Modalidad': ['ver_modalidades', 'modalidad'], 'Ancho de lama': ['ver_anchos_lama', 'ancho_lama'],
      'Posición del mecanismo': ['ver_posiciones_mecanismo', 'posicion_mecanismo'], 'Color del riel': ['ver_colores_riel', 'color_riel'],
      'Accionamiento': ['ver_accionamientos', 'accionamiento'], 'Soporte': ['ver_soportes', 'soporte'], 'Recogida': ['ver_recogidas', 'recogida']
    };
    return desglose.map(f => {
      const c = porConcepto[f.concepto];
      return c ? Object.assign({}, f, { elemento: opcion(c[0], entero(n[c[1]]), f.elemento) }) : f;
    });
  } catch (err) {
    console.error('desglose del vertical: no se pudieron aplicar los nombres del perfil', err.message);
    return desglose;
  }
}

/* POST /acc_cfg/ver/precio/:cliente   body: una línea de Vertical. No graba nada */
async function ver_precio(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  const l = req.body || {};
  if (!l.nver) return res.status(400).send({ message: 'Falta la selección del Vertical' });
  const errorM = errorMedidasVer(l);
  if (errorM) return res.status(400).send({ message: errorM });
  try {
    const pool = await sql.connect();
    if (!await verActivo(pool, cliente)) {
      return res.status(403).send({ message: 'El cliente no tiene activado el configurador nuevo del Vertical' });
    }
    /* Fase 2: lo que el perfil del cliente no ve, o medidas fuera de los límites del tejido */
    const errorPerfil = (await surtido.surtidoDeCliente(pool, cliente)).validarLinea('VER', l);
    if (errorPerfil) return res.status(400).send({ message: errorPerfil });
    /* sqlAccionamientos/43: ancho mínimo del motor */
    const errorMotor = await errorAnchoMotor(pool, 'VER', l);
    if (errorMotor) return res.status(400).send({ message: errorMotor });
    const p = await precioLineaVer(pool, cliente, l);
    if (p.codigo !== 0) return res.status(400).send({ message: p.mensaje, codigo: p.codigo, aviso: p.aviso });
    res.status(200).send(p);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* Alta de una línea de Vertical dentro de la transacción del documento */
async function altaLineaVer(transaction, doc, idDocumento, l, p) {
  const n = l.nver || {};
  const req = new sql.Request(transaction)
    .input(doc.id, sql.Int, idDocumento)
    .input('centro', sql.Int, entero(l.codeCentro) || 1)
    .input('tipo', sql.Int, entero(n.tipo))
    .input('modalidad', sql.Int, entero(n.modalidad))
    .input('ancho', sql.Decimal(12, 2), medidaVer(l.ancho))
    .input('alto', sql.Decimal(12, 2), medidaVer(l.alto))
    .input('cantidad', sql.Int, entero(l.cantidad))
    .input('alto_min', sql.Decimal(12, 2), medidaVer(n.alto_min))
    .input('alto_max', sql.Decimal(12, 2), medidaVer(n.alto_max))
    .input('ancho_lama', sql.Int, entero(n.ancho_lama))
    .input('posicion_mecanismo', sql.Int, entero(n.posicion_mecanismo))
    .input('color_riel', sql.Int, entero(n.color_riel))
    .input('accionamiento', sql.Int, entero(n.accionamiento))
    .input('soporte', sql.Int, entero(n.soporte))
    .input('recogida', sql.Int, entero(n.recogida))
    .input('tejido', sql.Int, entero(n.tejido))
    .input('tejido2', sql.Int, entero(n.tejido2))
    .input('instrucciones', sql.VarChar(250), texto(l.instrucciones, 250))
    .input('estancia_id', sql.Int, enteroAntiguo(l.estancia_id))
    .input('estancia', sql.VarChar(2500), texto(l.estancia_obs, 2500))
    .input('pvp_unitario', sql.Decimal(12, 2), p.unitario)
    .input('desglose', sql.Xml, desgloseXml(p.desglose))
    /* sqlImpresion/03 */
    .input('impresion', sql.Int, l.impresion === true || l.impresion === 1 ? 1 : 0)
    .input('impresion_imagen', sql.VarChar(250), texto(l.impresion_imagen, 250));
  /* sqlLeroy/23: importes y C1 de cada columna de siempre (por unidad) y el total de la línea, si el SP ya los admite. El total
     solo se manda cuando no es unitario × cantidad (solo tejido con rejilla: todas las lamas juntas) */
  if (p.columnas && await spTiene({ request: () => new sql.Request(transaction) }, doc.lineaVer, 'pvp_tejido')) {
    const c = p.columnas, c1 = p.c1_columnas || {};
    const cantidad = entero(l.cantidad) || 1;
    const porCantidad = Math.round(Number(p.unitario) * cantidad * 100) / 100;
    req.input('pvp_tejido', sql.Decimal(12, 2), c.tejido)
      .input('pvp_combinada', sql.Decimal(12, 2), c.combinada)
      .input('pvp_soporte', sql.Decimal(12, 2), c.soporte)
      .input('num_soportes', sql.Int, c.num_soportes)
      .input('c1_tejido', sql.Decimal(12, 2), p.c1_columnas ? c1.tejido : null)
      .input('c1_combinada', sql.Decimal(12, 2), p.c1_columnas ? c1.combinada : null)
      .input('c1_soporte', sql.Decimal(12, 2), p.c1_columnas ? c1.soporte : null)
      .input('pvp_total', sql.Decimal(12, 2), Number(p.total) !== porCantidad ? p.total : null)
      .input('c1_total', sql.Decimal(12, 2), p.c1_columnas ? p.c1_total : null);
  }
  return req.execute(doc.lineaVer);
}

/* ---------------- PANEL JAPONÉS (sqlPanelJapones 01-06; interruptor propio SOL_ACC_PJ_CLIENTE; tipo 2) ---------------- */

/* Mensajes de los códigos de sp_acc_pj_pedido_tipo_2_add / sp_acc_pj_presupuesto_tipo_2_add (sqlPanelJapones/05) */
const ERRORES_PJ = {
  '-1': 'El documento no existe',
  '-2': 'El cliente no tiene activado el configurador nuevo del panel japonés',
  '-21': 'Precio de la línea incoherente',
  '-22': 'Desglose del precio no válido',
  '-70': 'Tipo de pedido no válido',
  '-71': 'Número de vías no válido (la completa y el solo riel lo necesitan; el solo tejido no lo lleva)',
  '-72': 'Portatelas o lamas no válidas: las portatelas van de las vías al doble y, en la completa, hay tantas lamas como portatelas',
  '-73': 'Color del mecanismo no válido para ese tipo de pedido',
  '-74': 'Posición del mando no válida para ese tipo de pedido',
  '-75': 'Tipo de recogida no válido para ese tipo de pedido',
  '-76': 'Contrapeso no válido para ese tipo de pedido',
  '-77': 'Tipo de soporte no válido para ese tipo de pedido',
  '-78': 'El tejido no está disponible para el panel japonés (o el tipo de pedido no lleva tejido)',
  '-79': 'Colores de las lamas no válidos: uno por lama y del mismo tejido (sin combinación, todos el del tejido)',
  '-80': 'Medidas no válidas para ese tipo de pedido',
  '-81': 'La cantidad tiene que ser mayor que 0',
  '-82': 'La impresión digital solo se puede pedir con tejido y con colores que la admitan'
};

/* Interruptor del panel japonés (sqlPanelJapones/02), independiente de los demás productos */
async function pjActivo(pool, cliente) {
  const result = await pool.request().input('cliente', sql.Int, cliente)
    .query('select 1 as ok from dbo.SOL_ACC_PJ_CLIENTE where cliente = @cliente and activo = 1');
  return result.recordset.length > 0;
}

/* Número > 0 con como mucho dos decimales (ancho de portatela = ancho / vías + 5, alto de lama, altura del mando):
   null si no llega o no vale */
function medidaLibre(value) {
  const n = decimal(value);
  return n === null || n <= 0 ? null : Math.round(n * 100) / 100;
}

/* Medidas del panel: el ancho y el alto de la línea en pasos de 0,5 (la completa y el solo riel); las de la lama y la
   altura del mando, números > 0. Qué lleva cada tipo de pedido lo comprueba el SP (-80). Cantidad: entero > 0 */
function errorMedidasPj(l) {
  const n = l.npj || {};
  const vacio = (v) => v === null || v === undefined || v === '';
  if (!vacio(l.ancho) && medida(l.ancho) === null) return 'El ancho tiene que ser mayor que 0 y en múltiplos de 0,5 cm';
  if (!vacio(l.alto) && medida(l.alto) === null) return 'El alto tiene que ser mayor que 0 y en múltiplos de 0,5 cm';
  const libres = { 'ancho de portatela': n.ancho_portatela, 'alto de lama': n.alto_lama, 'altura del mando': n.altura_mando };
  for (const nombre of Object.keys(libres)) {
    if (!vacio(libres[nombre]) && medidaLibre(libres[nombre]) === null) return `El ${nombre} tiene que ser mayor que 0`;
  }
  const cantidad = Number(l.cantidad);
  if (!Number.isInteger(cantidad) || cantidad <= 0) return 'La cantidad tiene que ser un número entero mayor que 0';
  return '';
}

/* Colores de las lamas: array de ids del maestro (o "id,id") → "id,id,id"; null si no llega ninguno */
function coloresPj(valor) {
  const lista = Array.isArray(valor) ? valor : (valor === null || valor === undefined ? [] : String(valor).split(','));
  const ids = lista.map(v => entero(v));
  if (ids.length === 0) return null;
  return ids.map(v => (v === null ? '' : String(v))).join(',');
}

/* GET /acc_cfg/pj/activo/:cliente — ante cualquier duda, false */
async function pj_activo(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(200).send({ activo: false });
  try {
    const pool = await sql.connect();
    res.status(200).send({ activo: await pjActivo(pool, cliente) });
  } catch (err) {
    console.error(err);
    res.status(200).send({ activo: false });
  }
}

/* GET /acc_cfg/pj/opciones/:cliente — tipos de pedido, listas del mecanismo y tejidos activos (una fila por tejido +
   color: los colores de las lamas son las filas del mismo tejido) */
async function pj_opciones(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  try {
    const pool = await sql.connect();
    if (!await pjActivo(pool, cliente)) {
      return res.status(403).send({ message: 'El cliente no tiene activado el configurador nuevo del panel japonés' });
    }
    /* Lo que ve el perfil del cliente y con qué nombre (Fase 2) */
    const s = await surtido.surtidoDeCliente(pool, cliente, surtido.idiomaDe(req));
    const q = async (consulta) => (await pool.request().query(consulta)).recordset;
    const lista = (tabla) => q(`select id, codigo, nombre from dbo.${tabla} where activo = 1 order by orden, nombre`);
    const [modalidades, vias, colores, mandos, recogidas, contrapesos, soportes, tejidos] = await Promise.all([
      lista('SOL_ACC_PJ_MODALIDAD').then(conPerfil(s, 'pj_modalidades')),
      /* vías: el nombre es opcional; si no lo hay, "3 vías" */
      q(`select id, codigo, cast(valor as int) as valor, isnull(nombre, cast(cast(valor as int) as varchar(10)) + ' vías') as nombre
         from dbo.SOL_ACC_PJ_VIAS where activo = 1 order by orden, valor`).then(conPerfil(s, 'pj_vias')),
      /* con hex (sqlColoresMuestra/01); aquí lista() no admite columnas extra */
      q('select id, codigo, nombre, hex from dbo.SOL_ACC_PJ_COLOR_MECANISMO where activo = 1 order by orden, nombre').then(conPerfil(s, 'pj_colores_mecanismo')),
      lista('SOL_ACC_PJ_POSICION_MANDO').then(conPerfil(s, 'pj_posiciones_mando')),
      lista('SOL_ACC_PJ_RECOGIDA').then(conPerfil(s, 'pj_recogidas')),
      lista('SOL_ACC_PJ_CONTRAPESO').then(conPerfil(s, 'pj_contrapesos')),
      lista('SOL_ACC_PJ_SOPORTE').then(conPerfil(s, 'pj_soportes')),
      q(`select m.idrow as id, m.nombre, m.color, m.criterio, m.grupo, isnull(m.impresion_digital, 0) as impresion_digital, t.descripcion as tipo
         from dbo.SOL_ACC_PJ_TEJIDO pt
         join dbo.SOL_TEJIDOS_MAESTRO m on m.idrow = pt.tejido and m.activo = 1
         left join dbo.SOL_TEJIDOS_TIPOS t on t.idrow = m.tipo_tejido
         order by t.descripcion, m.nombre, m.color, m.criterio`)
    ]);
    /* sqlLeroy/05-07: un cliente con rejilla propia (Leroy) solo puede imprimir los colores aptos en el maestro que
       además tienen tarifa "con impresión" en su rejilla (el precio rechaza los demás); para el resto, el dato del
       maestro, como siempre */
    const tejidosPerfil = s.filtrarTejidos('PJ', tejidos);
    const rejilla = await q(`select tejido, impresion from dbo.SOL_ACC_TARIFA_REJILLA where cliente = ${cliente} and producto = 2`)
      .catch(() => []);   // sin sqlLeroy/05 la tabla no existe
    if (rejilla.length) {
      const conImpresion = new Set(rejilla.filter(f => f.impresion === true || f.impresion === 1).map(f => f.tejido));
      tejidosPerfil.forEach(t => { t.impresion_digital = t.impresion_digital && conImpresion.has(t.id) ? 1 : 0; });
    }
    /* rejilla: el cliente valora con su rejilla (Leroy): la pantalla no pide la tarifa T1/T2 ni el tipo de tejido */
    res.status(200).send({ modalidades, vias, coloresMecanismo: colores, posicionesMando: mandos, recogidas, contrapesos, soportes,
      tejidos: tejidosPerfil, rejilla: rejilla.length > 0 });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* Precio de una línea del panel con sp_acc_pj_precio_linea (sqlPanelJapones/04): completa y solo tejido con la tarifa
   del generador (T1/T2, l.tipo_tarifa), solo riel con su tarifa propia; más suplementos e impresión. Misma respuesta
   que precioLineaMini */
async function precioLineaPj(pool, cliente, l) {
  const n = l.npj || {};
  const d = (nombre) => [nombre, sql.Decimal(12, 2)];
  const request = pool.request()
    .input('cliente', sql.Int, cliente)
    .input('modalidad', sql.Int, entero(n.modalidad))
    .input('ancho', sql.Decimal(12, 2), medidaVer(l.ancho))
    .input('alto', sql.Decimal(12, 2), medidaVer(l.alto))
    .input('cantidad', sql.Int, entero(l.cantidad) || 1)
    .input('vias', sql.Int, entero(n.vias))
    .input('num_lamas', sql.Int, entero(n.num_lamas))
    .input('ancho_lama', sql.Decimal(12, 2), medidaLibre(n.ancho_portatela))
    .input('alto_lama', sql.Decimal(12, 2), medidaLibre(n.alto_lama))
    .input('color_mecanismo', sql.Int, entero(n.color_mecanismo))
    .input('posicion_mando', sql.Int, entero(n.posicion_mando))
    .input('recogida', sql.Int, entero(n.recogida))
    .input('contrapeso', sql.Int, entero(n.contrapeso))
    .input('soporte', sql.Int, entero(n.soporte))
    .input('tejido', sql.Int, entero(n.tejido))
    .input('tipo_tarifa', sql.VarChar(2), TIPOS_TARIFA.includes(l.tipo_tarifa) ? l.tipo_tarifa : null)
    .input('impresion', sql.Int, l.impresion === true || l.impresion === 1 ? 1 : 0)
    .input('desglose', sql.Bit, 1)
    /* sqlLeroy/07: tienda (promoción de la tienda en la rejilla del cliente) */
    .input('centro', sql.Int, entero(l.codeCentro) > 0 ? entero(l.codeCentro) : null)
    .output('tarifa', sql.Int)
    .output('mensaje', sql.VarChar(250))
    .output('aviso', sql.VarChar(250))
    .output('c1', sql.VarChar(25));
  [d('base'), d('importe_impresion'), d('suplementos'), d('unitario'), d('total'), d('c1_unitario'), d('c1_total')]
    .forEach(([nombre, tipo]) => request.output(nombre, tipo));
  const r = await request.execute('sp_acc_pj_precio_linea');
  const o = r.output;
  if (r.returnValue !== 0) {
    return { codigo: r.returnValue, mensaje: o.mensaje || 'No se puede calcular el precio', aviso: o.aviso || null };
  }
  return {
    codigo: 0,
    aviso: o.aviso || null,
    tipo_tarifa: l.tipo_tarifa || null,
    tarifa: o.tarifa,
    base: o.base, impresion: o.importe_impresion, suplementos: o.suplementos, unitario: o.unitario, total: o.total,
    /* sqlLeroy/07: C1 (solo perfiles con coeficiente_c1; si no, null) */
    c1: o.c1 || null, c1_unitario: o.c1_unitario, c1_total: o.c1_total,
    desglose: await nombresPerfilDesglosePj(pool, cliente, n, (r.recordset || []).map(f => ({
      concepto: f.concepto, elemento: f.elemento, detalle: f.detalle, importe: f.importe,
      c1: f.c1 === undefined ? null : f.c1
    })))
  };
}

/* El desglose sale del SP con los nombres del maestro (IBIZA 380, "Completa (mecanismo y tejido)"): se pasan a los
   nombres del perfil del cliente (Leroy: SOLAR 5 %, "Mecanismo + tejido"), tanto en pantalla como en lo que se graba.
   Sin nombre propio en el perfil se queda el del maestro (cliente 4 igual que antes). */
async function nombresPerfilDesglosePj(pool, cliente, n, desglose) {
  try {
    const s = await surtido.surtidoDeCliente(pool, cliente);
    const opcion = (catalogo, id, nombre) => {
      if (!id || !nombre) return nombre;
      const r = s.filtrarOpciones(catalogo, [{ id, nombre }]);
      return r.length ? r[0].nombre : nombre;
    };
    const porConcepto = {
      'Tipo de pedido': ['pj_modalidades', entero(n.modalidad)],
      'Número de vías': ['pj_vias', entero(n.vias)],
      'Riel': ['pj_vias', entero(n.vias)],
      'Color del mecanismo': ['pj_colores_mecanismo', entero(n.color_mecanismo)],
      'Posición del mando': ['pj_posiciones_mando', entero(n.posicion_mando)],
      'Tipo de recogida': ['pj_recogidas', entero(n.recogida)],
      'Contrapeso': ['pj_contrapesos', entero(n.contrapeso)],
      'Tipo de soporte': ['pj_soportes', entero(n.soporte)]
    };
    const tejido = entero(n.tejido);
    return desglose.map(f => {
      if (porConcepto[f.concepto]) {
        const [catalogo, id] = porConcepto[f.concepto];
        return Object.assign({}, f, { elemento: opcion(catalogo, id, f.elemento) });
      }
      if (f.concepto === 'Base' && tejido && f.elemento) {
        const t = s.filtrarTejidos('PJ', [{ id: tejido, nombre: f.elemento, color: '' }]);
        return t.length ? Object.assign({}, f, { elemento: t[0].nombre }) : f;
      }
      return f;
    });
  } catch (err) {
    console.error('desglose del panel japonés: no se pudieron aplicar los nombres del perfil', err.message);
    return desglose;
  }
}

/* POST /acc_cfg/pj/precio/:cliente   body: una línea del panel japonés. No graba nada */
async function pj_precio(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  const l = req.body || {};
  if (!l.npj) return res.status(400).send({ message: 'Falta la selección del panel japonés' });
  const errorM = errorMedidasPj(l);
  if (errorM) return res.status(400).send({ message: errorM });
  try {
    const pool = await sql.connect();
    if (!await pjActivo(pool, cliente)) {
      return res.status(403).send({ message: 'El cliente no tiene activado el configurador nuevo del panel japonés' });
    }
    /* Fase 2: lo que el perfil del cliente no ve, o medidas fuera de los límites del tejido */
    const errorPerfil = (await surtido.surtidoDeCliente(pool, cliente)).validarLinea('PJ', l);
    if (errorPerfil) return res.status(400).send({ message: errorPerfil });
    const p = await precioLineaPj(pool, cliente, l);
    if (p.codigo !== 0) return res.status(400).send({ message: p.mensaje, codigo: p.codigo, aviso: p.aviso });
    res.status(200).send(p);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* Alta de una línea del panel japonés dentro de la transacción del documento */
async function altaLineaPj(transaction, doc, idDocumento, l, p) {
  const n = l.npj || {};
  return new sql.Request(transaction)
    .input(doc.id, sql.Int, idDocumento)
    .input('centro', sql.Int, entero(l.codeCentro) || 1)
    .input('modalidad', sql.Int, entero(n.modalidad))
    .input('ancho', sql.Decimal(12, 2), medidaVer(l.ancho))
    .input('alto', sql.Decimal(12, 2), medidaVer(l.alto))
    .input('cantidad', sql.Int, entero(l.cantidad))
    .input('vias', sql.Int, entero(n.vias))
    .input('portatelas', sql.Int, entero(n.portatelas))
    .input('altura_mando', sql.Decimal(12, 2), medidaLibre(n.altura_mando))
    .input('color_mecanismo', sql.Int, entero(n.color_mecanismo))
    .input('posicion_mando', sql.Int, entero(n.posicion_mando))
    .input('recogida', sql.Int, entero(n.recogida))
    .input('contrapeso', sql.Int, entero(n.contrapeso))
    .input('soporte', sql.Int, entero(n.soporte))
    .input('ancho_portatela', sql.Decimal(12, 2), medidaLibre(n.ancho_portatela))
    .input('num_lamas', sql.Int, entero(n.num_lamas))
    .input('alto_lama', sql.Decimal(12, 2), medidaLibre(n.alto_lama))
    .input('tejido', sql.Int, entero(n.tejido))
    .input('combinacion', sql.Bit, n.combinacion === true || n.combinacion === 1 ? 1 : 0)
    .input('colores', sql.VarChar(4000), coloresPj(n.colores))
    .input('instrucciones', sql.VarChar(250), texto(l.instrucciones, 250))
    .input('estancia_id', sql.Int, enteroAntiguo(l.estancia_id))
    .input('estancia', sql.VarChar(2500), texto(l.estancia_obs, 2500))
    .input('impresion', sql.Int, l.impresion === true || l.impresion === 1 ? 1 : 0)
    .input('impresion_imagen', sql.VarChar(250), texto(l.impresion_imagen, 250))
    .input('pvp_unitario', sql.Decimal(12, 2), p.unitario)
    .input('desglose', sql.Xml, desgloseXml(p.desglose))
    /* sqlPanelJapones/02 y 05: tarifa elegida (T1/T2), para recalcular al cargar un presupuesto */
    .input('tipo_tarifa', sql.VarChar(2), p.tipo_tarifa)
    /* sqlLeroy/08: C1 por unidad (T2_Tejido_C1 y T2_PVP_C1); null si el perfil no tiene coeficiente_c1 */
    .input('c1_unitario', sql.Decimal(12, 2), p.c1_unitario === undefined ? null : p.c1_unitario)
    .execute(doc.lineaPj);
}

/*
 * HoneyComb (tipo 7). Dos clases de línea:
 *
 * 1. HoneyComb NUEVA (sql/sqlHoney/31-35, 2026-12-02): l.nhc = { color_perfil, accionamiento, tejido } con los ids de las
 *    listas de Productos (SOL_ACC_HC_COLOR_PERFIL / SOL_ACC_HC_ACCIONAMIENTO) y del maestro (SOL_ACC_HC_TEJIDO). Solo con el
 *    interruptor SOL_ACC_HC_CLIENTE (perfil con la HoneyComb y motor NUEVO). Precio = tarifa del generador + suplementos
 *    (sp_acc_hc_precio_linea, con desglose); alta con sp_acc_hc_pedido_tipo_7_add / sp_acc_hc_presupuesto_tipo_7_add.
 *    La fabricación es la de siempre: la línea lleva el código del color de perfil en color_perfil_text.
 * 2. HoneyComb de SIEMPRE (sin nhc: tej_tipo_id, tej_color_id, color_perfil_id, hc_accionamiento_id de las tablas
 *    SOL_ARTICULOS_HONEYCOMB_*): un cliente con la HoneyComb en motor ANTIGUO y otro producto en NUEVO manda toda la cesta
 *    a este flujo (problema P1, 2026-11-18). Se graba como el configurador de siempre, con su precio de siempre
 *    (honeycomb.precioHoneycomb) y su SP (sol_pedidos_cola_tipo_7_add). Con el motor NUEVO no se admite.
 *
 *   GET  /api/sm/acc_cfg/hc/activo/:cliente     ¿usa la HoneyComb nueva?
 *   GET  /api/sm/acc_cfg/hc/opciones/:cliente   colores de perfil, accionamientos y tejidos que ve el perfil, con sus nombres
 *   POST /api/sm/acc_cfg/hc/precio/:cliente     precio de una línea nueva (no graba nada)
 *   Línea nueva: { TipoCortina: 7, ancho, alto, cantidad, codeCentro, nhc: { color_perfil, accionamiento, tejido } }
 */
const HoneyComb = require('./honeycomb');

const ERRORES_HC = {
  '-1': 'El documento no existe',
  '-2': 'El cliente no tiene activado el configurador nuevo de la HoneyComb',
  '-21': 'Precio de la línea incoherente',
  '-22': 'Desglose del precio no válido',
  '-91': 'Color de perfil de la HoneyComb no válido',
  '-92': 'Accionamiento de la HoneyComb no válido',
  '-93': 'El tejido no está disponible para la HoneyComb',
  '-94': 'Medidas no válidas',
  '-95': 'La cantidad tiene que ser mayor que 0'
};

/* Medidas de la HoneyComb: ancho 40-120, alto 40-280, de 0,1 en 0,1 (los límites de cada tejido los pone el perfil) */
const MEDIDAS_HC = { ancho_min: 40, ancho_max: 120, alto_min: 40, alto_max: 280, paso: 0.1 };

const esHoneyComb = (l) => entero(l.TipoCortina) === 7;
const esHcNuevo = (l) => esHoneyComb(l) && !!l.nhc;

async function hcActivo(pool, cliente) {
  const result = await pool.request().input('cliente', sql.Int, cliente)
    .query('select 1 as ok from dbo.SOL_ACC_HC_CLIENTE where cliente = @cliente and activo = 1');
  return result.recordset.length > 0;
}

/* Número > 0 en múltiplos de 0,1 → con un decimal; null si no vale */
function medidaHc(value) {
  const n = decimal(value);
  if (n === null || n <= 0) return null;
  return Math.abs(n * 10 - Math.round(n * 10)) < 1e-6 ? Math.round(n * 10) / 10 : null;
}

/* lim: límites del tejido en el perfil del cliente (surtido.limitesTejido), o null. En la HoneyComb SUSTITUYEN a los de
   siempre (también para abrirlos: Leroy, ancho mínimo 30 en su perfil, sqlLeroy/25, como su configurador de siempre) */
function errorMedidasHc(l, lim) {
  const ancho = medidaHc(l.ancho);
  const alto = medidaHc(l.alto);
  const m = Object.assign({}, MEDIDAS_HC);
  Object.keys(lim || {}).forEach(k => { if (lim[k] !== null && lim[k] !== undefined) m[k] = Number(lim[k]); });
  if (ancho === null) return 'El ancho tiene que ser mayor que 0 y en múltiplos de 0,1 cm';
  if (alto === null) return 'El alto tiene que ser mayor que 0 y en múltiplos de 0,1 cm';
  if (ancho < m.ancho_min || ancho > m.ancho_max) return `El ancho debe estar entre ${m.ancho_min} y ${m.ancho_max} cm`;
  if (alto < m.alto_min || alto > m.alto_max) return `El alto debe estar entre ${m.alto_min} y ${m.alto_max} cm`;
  const cantidad = Number(l.cantidad);
  if (!Number.isInteger(cantidad) || cantidad <= 0) return 'La cantidad tiene que ser un número entero mayor que 0';
  return '';
}

/* GET /acc_cfg/hc/activo/:cliente — ante cualquier duda, false */
async function hc_activo(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(200).send({ activo: false });
  try {
    const pool = await sql.connect();
    res.status(200).send({ activo: await hcActivo(pool, cliente) });
  } catch (err) {
    console.error(err);
    res.status(200).send({ activo: false });
  }
}

/* GET /acc_cfg/hc/opciones/:cliente — listas de la HoneyComb nueva que ve el perfil, con sus nombres (Productos → HoneyComb).
   Tejidos: los de SOL_ACC_HC_TEJIDO activos en el maestro, una fila por tejido + color, con el nombre, los límites y el
   código del perfil */
async function hc_opciones(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  try {
    const pool = await sql.connect();
    if (!await hcActivo(pool, cliente)) return res.status(403).send({ message: ERRORES_HC['-2'] });
    const s = await surtido.surtidoDeCliente(pool, cliente, surtido.idiomaDe(req));
    const q = async (consulta) => (await pool.request().query(consulta)).recordset;
    const lista = (tabla) => q(`select id, codigo, nombre from dbo.${tabla} where activo = 1 order by orden, nombre`);
    const [perfiles, accionamientos, tejidos] = await Promise.all([
      q('select id, codigo, nombre, hex from dbo.SOL_ACC_HC_COLOR_PERFIL where activo = 1 order by orden, nombre').then(conPerfil(s, 'hc_colores_perfil')),
      lista('SOL_ACC_HC_ACCIONAMIENTO').then(conPerfil(s, 'hc_accionamientos')),
      q(`select m.idrow as id, m.nombre, m.color, m.cod_solupyme, t.descripcion as tipo
         from dbo.SOL_ACC_HC_TEJIDO x
         join dbo.SOL_TEJIDOS_MAESTRO m on m.idrow = x.tejido and m.activo = 1
         left join dbo.SOL_TEJIDOS_TIPOS t on t.idrow = m.tipo_tejido
         order by m.nombre, m.color`)
    ]);
    res.status(200).send({ coloresPerfil: perfiles, accionamientos, tejidos: s.filtrarTejidos('HC', tejidos), medidas: MEDIDAS_HC });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* Precio de una línea nueva con sp_acc_hc_precio_linea (sqlHoney/34): tarifa del generador + suplementos. Misma respuesta
   que el resto de productos (unitario, total, desglose, C1) y, además, lo que guarda la línea de siempre (precios) */
async function precioLineaHc(pool, cliente, l) {
  const n = l.nhc || {};
  const d = (nombre) => [nombre, sql.Decimal(12, 2)];
  const request = pool.request()
    .input('cliente', sql.Int, cliente)
    .input('ancho', sql.Decimal(12, 2), medidaHc(l.ancho))
    .input('alto', sql.Decimal(12, 2), medidaHc(l.alto))
    .input('cantidad', sql.Int, entero(l.cantidad) || 1)
    .input('color_perfil', sql.Int, entero(n.color_perfil))
    .input('accionamiento', sql.Int, entero(n.accionamiento))
    .input('tejido', sql.Int, entero(n.tejido))
    .input('desglose', sql.Bit, 1)
    .output('tarifa', sql.Int)
    .output('mensaje', sql.VarChar(250))
    .output('aviso', sql.VarChar(250))
    .output('c1', sql.VarChar(25));
  [d('base'), d('suplementos'), d('unitario'), d('total'), d('c1_unitario'), d('c1_total')]
    .forEach(([nombre, tipo]) => request.output(nombre, tipo));
  const r = await request.execute('sp_acc_hc_precio_linea');
  const o = r.output;
  if (r.returnValue !== 0) {
    return { codigo: r.returnValue, mensaje: o.mensaje || 'No se puede calcular el precio', aviso: o.aviso || null };
  }
  return {
    codigo: 0,
    aviso: o.aviso || null,
    tarifa: o.tarifa,
    base: o.base, suplementos: o.suplementos, unitario: o.unitario, total: o.total,
    c1: o.c1 || null, c1_unitario: o.c1_unitario, c1_total: o.c1_total,
    desglose: await nombresPerfilDesgloseHc(pool, cliente, n, (r.recordset || []).map(f => ({
      concepto: f.concepto, elemento: f.elemento, detalle: f.detalle, importe: f.importe,
      c1: f.c1 === undefined ? null : f.c1
    })))
  };
}

/* El desglose sale del SP con los nombres de Productos y del maestro: se pasan a los del perfil del cliente (en pantalla y
   en lo que se graba). Sin nombre propio en el perfil, el de Productos */
async function nombresPerfilDesgloseHc(pool, cliente, n, desglose) {
  try {
    const s = await surtido.surtidoDeCliente(pool, cliente);
    const opcion = (catalogo, id, nombre) => {
      if (!id || !nombre) return nombre;
      const r = s.filtrarOpciones(catalogo, [{ id, nombre }]);
      return r.length ? r[0].nombre : nombre;
    };
    const tejido = entero(n.tejido);
    return desglose.map(f => {
      if (f.concepto === 'Color de perfil') return Object.assign({}, f, { elemento: opcion('hc_colores_perfil', entero(n.color_perfil), f.elemento) });
      if (f.concepto === 'Accionamiento') return Object.assign({}, f, { elemento: opcion('hc_accionamientos', entero(n.accionamiento), f.elemento) });
      if (f.concepto === 'Base' && tejido && f.elemento) {
        const t = s.filtrarTejidos('HC', [{ id: tejido, nombre: f.elemento, color: '' }]);
        return t.length ? Object.assign({}, f, { elemento: t[0].nombre }) : f;
      }
      return f;
    });
  } catch (err) {
    console.error('desglose de la HoneyComb: no se pudieron aplicar los nombres del perfil', err.message);
    return desglose;
  }
}

/* POST /acc_cfg/hc/precio/:cliente   body: una línea de la HoneyComb nueva. No graba nada */
async function hc_precio(req, res) {
  const cliente = entero(req.params.cliente);
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  const l = req.body || {};
  if (!l.nhc) return res.status(400).send({ message: 'Falta la selección de la HoneyComb' });
  try {
    const pool = await sql.connect();
    if (!await hcActivo(pool, cliente)) return res.status(403).send({ message: ERRORES_HC['-2'] });
    const s = await surtido.surtidoDeCliente(pool, cliente);
    /* medidas: las de la HoneyComb o las del tejido en el perfil del cliente */
    const errorM = errorMedidasHc(l, s.limitesTejido('HC', entero(l.nhc.tejido)));
    if (errorM) return res.status(400).send({ message: errorM });
    /* lo que el perfil del cliente no ve, o medidas fuera de los límites del tejido */
    const errorPerfil = s.validarLinea('HC', l);
    if (errorPerfil) return res.status(400).send({ message: errorPerfil });
    const p = await precioLineaHc(pool, cliente, l);
    if (p.codigo !== 0) return res.status(400).send({ message: p.mensaje, codigo: p.codigo, aviso: p.aviso });
    res.status(200).send(p);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

/* Alta de una línea de la HoneyComb nueva dentro de la transacción del documento */
async function altaLineaHc(transaction, doc, idDocumento, l, p) {
  const n = l.nhc || {};
  const centro = entero(l.codeCentro);
  return new sql.Request(transaction)
    .input(doc.id, sql.Int, idDocumento)
    .input('centro', sql.Int, centro !== null && centro > 0 ? centro : null)
    .input('ancho', sql.Decimal(12, 2), medidaHc(l.ancho))
    .input('alto', sql.Decimal(12, 2), medidaHc(l.alto))
    .input('cantidad', sql.Int, entero(l.cantidad))
    .input('color_perfil', sql.Int, entero(n.color_perfil))
    .input('accionamiento', sql.Int, entero(n.accionamiento))
    .input('tejido', sql.Int, entero(n.tejido))
    .input('pvp_unitario', sql.Decimal(12, 2), p.unitario)
    .input('desglose', sql.Xml, desgloseXml(p.desglose))
    .input('c1_unitario', sql.Decimal(12, 2), p.c1_unitario === undefined ? null : p.c1_unitario)
    /* sqlHoney/35: el total calculado (Leroy: redondeado como siempre) */
    .input('pvp_total', sql.Decimal(12, 2), p.total)
    .execute(doc.lineaHc);
}

/* ---------- HoneyComb de SIEMPRE en el flujo nuevo (problema P1) ---------- */

/* Ids de la línea de siempre con los nombres de sus tablas */
async function datosLineaHcAntigua(pool, l) {
  const ids = {
    tipo_tejido: entero(l.tej_tipo_id), color_tejido: entero(l.tej_color_id),
    color_perfil: entero(l.color_perfil_id), accionamiento: entero(l.hc_accionamiento_id)
  };
  const r = (await pool.request()
    .input('tipo', sql.Int, ids.tipo_tejido).input('color', sql.Int, ids.color_tejido)
    .input('perfil', sql.Int, ids.color_perfil).input('acc', sql.Int, ids.accionamiento)
    .query(`select
        (select TipoTejido from dbo.SOL_ARTICULOS_HONEYCOMB_TIPOSTEJIDO where idTipoTejido = @tipo) as tipo_text,
        (select ColorTejido from dbo.SOL_ARTICULOS_HONEYCOMB_COLORESTEJIDO where idColorTejido = @color and idTipoTejido = @tipo) as color_text,
        (select ColorPerfil from dbo.SOL_ARTICULOS_HONEYCOMB_COLORESPERFIL where idColorPerfil = @perfil) as perfil_text,
        (select TipoAccionamiento from dbo.SOL_ARTICULOS_HONEYCOMB_TIPOSACCIONAMIENTO where idTipoAccionamiento = @acc) as acc_text`))
    .recordset[0];
  if (!r.tipo_text) return { codigo: -1, mensaje: 'Tipo de tejido de la HoneyComb no válido' };
  if (!r.color_text) return { codigo: -1, mensaje: 'Color de tejido no válido para ese tipo de tejido' };
  if (!r.perfil_text) return { codigo: -1, mensaje: 'Color de perfil de la HoneyComb no válido' };
  if (!r.acc_text) return { codigo: -1, mensaje: 'Accionamiento de la HoneyComb no válido' };
  return { codigo: 0, ids, textos: { tipo: r.tipo_text, color: r.color_text, perfil: r.perfil_text, accionamiento: r.acc_text } };
}

/* Precio de siempre (honeycomb.precioHoneycomb, el del configurador de siempre): T7_PVP y T7_PVP_C1 de la línea entera */
async function precioLineaHcAntigua(pool, l) {
  const d = await datosLineaHcAntigua(pool, l);
  if (d.codigo !== 0) return d;
  const cantidad = entero(l.cantidad) || 1;
  const p = await HoneyComb.precioHoneycomb(pool, {
    ancho: medidaHc(l.ancho), alto: medidaHc(l.alto), cantidad, tipoTejido: d.ids.tipo_tejido,
    colorTejido: d.ids.color_tejido, colorPerfil: d.ids.color_perfil, accionamiento: d.ids.accionamiento
  });
  if (p.codigo !== 0) return { codigo: -1, mensaje: 'No hay tarifa de la HoneyComb para esas medidas' };
  return { codigo: 0, datos: d, cantidad, precios: { T7_PVP: Number(p.pvp.toFixed(2)), T7_PVP_C1: p.c1, T7_Fecha_Entrega: '', T7_Transporte: 0 } };
}

/* Alta con el SP de siempre, con los ids y los nombres de las tablas de la HoneyComb y la tienda como la manda el
   configurador de siempre (-1 si no hay) */
async function altaLineaHcAntigua(transaction, doc, idDocumento, l, p) {
  const d = p.datos;
  const centro = l.codeCentro === null || l.codeCentro === undefined ? -1 : entero(l.codeCentro);
  const r = await new sql.Request(transaction)
    .input('id', sql.Int, 0)
    .input('idrow', sql.Int, idDocumento)
    .input('ancho', sql.Decimal(12, 2), medidaHc(l.ancho))
    .input('alto', sql.Decimal(12, 2), medidaHc(l.alto))
    .input('cantidad', sql.Int, p.cantidad)
    .input('tej_tipo_id', sql.Int, d.ids.tipo_tejido)
    .input('tej_tipo_text', sql.VarChar(250), d.textos.tipo)
    .input('tej_color_id', sql.Int, d.ids.color_tejido)
    .input('tej_color_text', sql.VarChar(250), d.textos.color)
    .input('color_perfil_id', sql.Int, d.ids.color_perfil)
    .input('color_perfil_text', sql.VarChar(250), d.textos.perfil)
    .input('hc_accionamiento_id', sql.Int, d.ids.accionamiento)
    .input('hc_accionamiento_text', sql.VarChar(250), d.textos.accionamiento)
    .input('T7_PVP', sql.Decimal(12, 2), p.precios.T7_PVP)
    .input('T7_PVP_C1', sql.VarChar(25), p.precios.T7_PVP_C1)
    .input('T7_Fecha_Entrega', sql.VarChar(25), p.precios.T7_Fecha_Entrega)
    .input('T7_Transporte', sql.VarChar(25), String(p.precios.T7_Transporte))
    .input('centro', sql.Int, centro === null ? -1 : centro)
    .execute(doc.lineaHcAntigua);
  const fila = (r.recordset || [])[0] || {};
  return Number(fila.idrow) > 0 ? 1 : -1;
}

/* Pedido y presupuesto se graban igual; solo cambian los SPs y el nombre de sus parámetros */
const DOCUMENTOS = {
  pedido:      { cabecera: 'sp_acc_pedido_add', ref: 'refPedido', linea: 'sp_acc_pedido_tipo_1_add',
                 lineaMini: 'sp_acc_mini_pedido_tipo_4_add', lineaZip: 'sp_acc_zip_pedido_tipo_6_add',
                 lineaVer: 'sp_acc_ver_pedido_tipo_3_add', lineaPj: 'sp_acc_pj_pedido_tipo_2_add',
                 /* sql/sqlHoney/35: HoneyComb nueva; la de siempre (problema P1) con su SP de siempre */
                 lineaHc: 'sp_acc_hc_pedido_tipo_7_add', lineaHcAntigua: 'sol_pedidos_cola_tipo_7_add',
                 id: 'idPedido', nombre: 'pedido' },
  presupuesto: { cabecera: 'sp_acc_presupuesto_add', ref: 'refPresupuesto', linea: 'sp_acc_presupuesto_tipo_1_add',
                 lineaMini: 'sp_acc_mini_presupuesto_tipo_4_add', lineaZip: 'sp_acc_zip_presupuesto_tipo_6_add',
                 lineaVer: 'sp_acc_ver_presupuesto_tipo_3_add', lineaPj: 'sp_acc_pj_presupuesto_tipo_2_add',
                 lineaHc: 'sp_acc_hc_presupuesto_tipo_7_add', lineaHcAntigua: 'sol_presupuestos_cola_tipo_7_add',
                 id: 'idPresupuesto', nombre: 'presupuesto' }
};

const esEnrollableNuevo = (l) => entero(l.TipoCortina) === 1 && !!l.nacc;
const esMiniNuevo = (l) => entero(l.TipoCortina) === 4 && !!l.nmini;
const esZipNuevo = (l) => entero(l.TipoCortina) === 6 && !!l.nzip;
const esVerNuevo = (l) => entero(l.TipoCortina) === 3 && !!l.nver;
const esPjNuevo = (l) => entero(l.TipoCortina) === 2 && !!l.npj;

/* Alta de una línea de Solar Mini dentro de la transacción del documento */
async function altaLineaMini(transaction, doc, idDocumento, l, p) {
  const n = l.nmini || {};
  const posicion = String(n.posicion || '').toUpperCase();
  const req = new sql.Request(transaction)
    .input(doc.id, sql.Int, idDocumento)
    .input('centro', sql.Int, entero(l.codeCentro) || 1)
    .input('junquillo', sql.Int, entero(n.junquillo))
    .input('ancho', sql.Decimal(12, 2), n.ancho_cristal)
    .input('ancho2', sql.Decimal(12, 2), n.ancho_exterior || 0)
    .input('alto', sql.Decimal(12, 2), n.alto_cristal)
    /* sqlSolarMini/11 */
    .input('ancho_cristal', sql.Decimal(12, 2), n.ancho_cristal)
    .input('alto_cristal', sql.Decimal(12, 2), n.alto_cristal)
    .input('ancho_exterior', sql.Decimal(12, 2), n.ancho_exterior)
    .input('alto_exterior', sql.Decimal(12, 2), n.alto_exterior)
    .input('cantidad', sql.Int, entero(l.cantidad))
    .input('color_perfil', sql.Int, entero(n.color_perfil))
    .input('color_ral', sql.Int, entero(n.color_ral))
    .input('color_cadena', sql.Int, entero(n.color_cadena))
    .input('altura_cadena', sql.Decimal(10, 2), decimal(n.altura_cadena))
    .input('posicion', sql.VarChar(3), posicion.substring(0, 3))
    .input('color_tapa', sql.Int, entero(n.color_tapa))
    .input('tejido', sql.Int, entero(n.tejido))
    /* sqlSolarMini/14: guía y su color */
    .input('guia', sql.Int, entero(n.guia))
    .input('color_guia', sql.Int, entero(n.color_guia))
    .input('instrucciones', sql.VarChar(250), texto(l.instrucciones, 250))
    .input('estancia_id', sql.Int, enteroAntiguo(l.estancia_id))
    .input('estancia', sql.VarChar(2500), texto(l.estancia_obs, 2500))
    .input('impresion', sql.Int, l.impresion === true || l.impresion === 1 ? 1 : 0)
    .input('impresion_imagen', sql.VarChar(250), texto(l.impresion_imagen, 250))
    .input('pvp_unitario', sql.Decimal(12, 2), p.unitario)
    .input('desglose', sql.Xml, desgloseXml(p.desglose))
    .input('tipo_tarifa', sql.VarChar(2), p.tipo_tarifa);
  /* sqlLeroy/32: el C1 de toda la línea (clientes con rejilla), si el SP ya lo admite */
  if (p.c1_total !== null && p.c1_total !== undefined
      && await spTiene({ request: () => new sql.Request(transaction) }, doc.lineaMini, 'c1_total')) {
    req.input('c1_total', sql.Decimal(12, 2), p.c1_total);
  }
  return req.execute(doc.lineaMini);
}

/* Alta de una línea de enrollable nuevo dentro de la transacción del documento (sacada de alta() para usarla también
   desde la fabricación de pedidos B2B, b2b_pedidos.js). p = precio de precioLinea(); con p.unitario null la línea se
   graba sin precio */
async function altaLineaEnr(pool, transaction, doc, idDocumento, l, p) {
  const n = l.nacc || {};
  const cols = p.columnas || {};
  const r = await new sql.Request(transaction)
    .input(doc.id, sql.Int, idDocumento)
    .input('centro', sql.Int, entero(l.codeCentro) || 1)
    .input('ancho', sql.Decimal(12, 2), medida(l.ancho))
    .input('alto', sql.Decimal(12, 2), medida(l.alto))
    .input('cantidad', sql.Int, entero(l.cantidad))
    .input('accionamiento', sql.Int, entero(n.accionamiento))
    .input('sistema', sql.Int, entero(n.sistema))
    .input('tipo_cadena', sql.Int, entero(n.tipo_cadena))
    .input('altura', sql.Int, entero(n.altura))
    .input('cadena_longitud', sql.Decimal(10, 2), decimal(n.cadena_longitud))
    .input('color_cadena', sql.Int, entero(n.color_cadena))
    .input('tipo_motor', sql.Int, entero(n.tipo_motor))
    .input('modelo_motor', sql.Int, entero(n.modelo_motor))
    .input('mando', sql.Int, entero(n.mando))
    .input('cargador', sql.Int, entero(n.cargador))
    .input('bateria', sql.Int, entero(n.bateria))
    .input('soporte', sql.Int, entero(n.soporte))
    .input('soporte_color', sql.Int, entero(n.soporte_color))
    .input('tapa', sql.Int, entero(n.tapa))
    .input('tapa_color', sql.Int, entero(n.tapa_color))
    .input('contrapeso', sql.Int, entero(n.contrapeso))
    .input('contrapeso_color', sql.Int, entero(n.contrapeso_color))
    /* script 30: tejido del maestro */
    .input('tejido', sql.Int, entero(n.tejido))
    .input('acc_tubo_id', sql.Int, enteroAntiguo(l.acc_tubo_id))
    .input('acc_posicion_id', sql.Int, enteroAntiguo(l.acc_posicion_id))
    .input('tej_tipo_id', sql.Int, enteroAntiguo(l.tej_tipo_id))
    .input('tej_color_id', sql.Int, enteroAntiguo(l.tej_color_id))
    .input('tej_salida_id', sql.Int, enteroAntiguo(l.tej_salida_id))
    .input('idcajon', sql.Int, enteroAntiguo(l.Tipo1_Cajon))
    .input('idguia', sql.Int, enteroAntiguo(l.Tipo1_Guia))
    .input('impresion', sql.Int, l.impresion === true || l.impresion === 1 ? 1 : 0)
    .input('impresion_imagen', sql.VarChar(250), texto(l.impresion_imagen, 250))
    .input('instrucciones', sql.VarChar(250), texto(l.instrucciones, 250))
    .input('estancia_id', sql.Int, enteroAntiguo(l.estancia_id))
    .input('estancia', sql.VarChar(2500), texto(l.estancia_obs, 2500))
    .input('pvp_unitario', sql.Decimal(12, 2), p.unitario)
    .input('pvp_tejido', sql.Decimal(12, 2), cols.tejido)
    .input('pvp_mando', sql.Decimal(12, 2), cols.mando)
    .input('pvp_cargador', sql.Decimal(12, 2), cols.cargador)
    .input('pvp_contrapeso', sql.Decimal(12, 2), cols.contrapeso)
    .input('pvp_cadena', sql.Decimal(12, 2), cols.cadena)
    .input('desglose', sql.Xml, desgloseXml(p.desglose))
    .input('tipo_tarifa', sql.VarChar(2), p.tipo_tarifa);
  /* sqlLeroy/16: Smart Home y C1 por cortina de cada columna (si el SP ya los admite) */
  if (await spTiene(pool, doc.linea, 'smart_home')) {
    const c1 = p.c1_columnas || {};
    const sh = entero(n.smart_home);
    r.input('smart_home', sql.Int, sh)
      .input('pvp_smart_home', sql.Decimal(12, 2), sh ? cols.smart_home : null)
      .input('c1_tejido', sql.Decimal(12, 2), p.c1_columnas ? c1.tejido : null)
      .input('c1_mando', sql.Decimal(12, 2), p.c1_columnas ? c1.mando : null)
      .input('c1_cargador', sql.Decimal(12, 2), p.c1_columnas ? c1.cargador : null)
      .input('c1_contrapeso', sql.Decimal(12, 2), p.c1_columnas ? c1.contrapeso : null)
      .input('c1_cadena', sql.Decimal(12, 2), p.c1_columnas ? c1.cadena : null)
      .input('c1_smart_home', sql.Decimal(12, 2), p.c1_columnas && sh ? c1.smart_home : null);
  }
  /* sqlTejidos/06: cara del tejido reversible, si el SP ya la admite */
  if (await spTiene(pool, doc.linea, 'tejido_cara')) {
    r.input('tejido_cara', sql.Char(1), caraLinea(n.tejido_cara));
  }
  return r.execute(doc.linea);
}

/* POST /acc_cfg/pedido/:cliente/:ref y /acc_cfg/presupuesto/:cliente/:ref   body: [ líneas ]
   Cada línea: { TipoCortina: 1, ancho, alto, cantidad, codeCentro, tipo_tarifa ('T1' o 'T2'),
                 nacc: { accionamiento, sistema, tipo_cadena, altura,
                         color_cadena, tipo_motor, modelo_motor, mando, cargador, bateria,
                         soporte, soporte_color, tapa, tapa_color, contrapeso, contrapeso_color,
                         cadena_longitud (cm, solo en la cadena a medida),
                         tejido (SOL_TEJIDOS_MAESTRO.idrow; con él tej_tipo_id/tej_color_id van a -1), tejido_cara (V / R, sqlTejidos/06) },
                 y los pasos que siguen en el modelo antiguo con los nombres de CortinaTipo:
                 acc_tubo_id, acc_posicion_id, tej_tipo_id, tej_color_id, tej_salida_id,
                 Tipo1_Cajon, Tipo1_Guia, impresion, impresion_imagen, instrucciones, estancia_id, estancia_obs }
   El precio lo calcula aquí el servidor (no se fía del navegador), ANTES de la transacción porque
   la rejilla sincronizada se lee de un servidor remoto; una línea sin precio rechaza el documento.
   Todo el documento va en una transacción: si una línea no es válida no se graba nada. */
async function alta(doc, req, res) {
  const cliente = entero(req.params.cliente);
  /* El configurador manda '-' cuando no hay referencia (la ruta necesita el segmento) */
  const referencia = req.params.ref === '-' ? '' : (texto(req.params.ref, 255) || '');
  const lineas = Array.isArray(req.body) ? req.body : [];
  if (cliente === null) return res.status(400).send({ message: 'Cliente no válido' });
  if (lineas.length === 0) return res.status(400).send({ message: `El ${doc.nombre} no tiene líneas` });

  /* sqlSolarMini/05, sqlCajonZip/05, sqlVertical/04 y sqlPanelJapones/05: enrollables (nacc), Solar Mini (nmini),
     Cajón ZIP (nzip), Vertical (nver) y panel japonés (npj) nuevos pueden ir en el mismo documento */
  /* sql/sqlHoney/21 y 35: y la HoneyComb (la nueva, nhc, o la de siempre: problema P1) */
  const otras = lineas.findIndex(l => !esEnrollableNuevo(l) && !esMiniNuevo(l) && !esZipNuevo(l) && !esVerNuevo(l) && !esPjNuevo(l)
    && !esHoneyComb(l));
  if (otras >= 0) {
    return res.status(400).send({ message: `Línea ${otras + 1}: el configurador nuevo, de momento, solo admite enrollables, Solar Mini, Cajón ZIP, Vertical, panel japonés y HoneyComb` });
  }
  for (let i = 0; i < lineas.length; i++) {
    /* el Vertical, el panel y la HoneyComb tienen sus propias medidas; las del Solar Mini, más abajo (dependen del junquillo) */
    if (esMiniNuevo(lineas[i])) continue;
    const errorM = esVerNuevo(lineas[i]) ? errorMedidasVer(lineas[i])
      : esPjNuevo(lineas[i]) ? errorMedidasPj(lineas[i])
      /* la HoneyComb nueva, más abajo (sus medidas dependen del perfil del cliente) */
      : esHcNuevo(lineas[i]) ? ''
      : esHoneyComb(lineas[i]) ? errorMedidasHc(lineas[i]) : errorMedidas(lineas[i]);
    if (errorM) return res.status(400).send({ message: `Línea ${i + 1}: ${errorM}` });
  }

  let transaction;
  try {
    const pool = await sql.connect();

    /* Cada producto con su interruptor (los SPs lo vuelven a comprobar) */
    if (lineas.some(esEnrollableNuevo) && !await clienteActivo(pool, cliente)) {
      return res.status(400).send({ message: ERRORES_LINEA['-2'] });
    }
    if (lineas.some(esMiniNuevo) && !await miniActivo(pool, cliente)) {
      return res.status(400).send({ message: ERRORES_MINI['-2'] });
    }
    if (lineas.some(esZipNuevo) && !await zipActivo(pool, cliente)) {
      return res.status(400).send({ message: ERRORES_ZIP['-2'] });
    }
    if (lineas.some(esVerNuevo) && !await verActivo(pool, cliente)) {
      return res.status(400).send({ message: ERRORES_VER['-2'] });
    }
    if (lineas.some(esPjNuevo) && !await pjActivo(pool, cliente)) {
      return res.status(400).send({ message: ERRORES_PJ['-2'] });
    }
    /* sql/sqlHoney/35: la HoneyComb nueva con su interruptor; la de siempre solo si el cliente no tiene la nueva */
    const hcNuevo = lineas.some(esHoneyComb) && await hcActivo(pool, cliente);
    if (lineas.some(esHcNuevo) && !hcNuevo) {
      return res.status(400).send({ message: ERRORES_HC['-2'] });
    }
    const hcVieja = lineas.findIndex(l => esHoneyComb(l) && !esHcNuevo(l));
    if (hcVieja >= 0 && hcNuevo) {
      return res.status(400).send({ message: `Línea ${hcVieja + 1}: esta HoneyComb es del configurador anterior: vuelva a configurarla` });
    }

    for (let i = 0; i < lineas.length; i++) {
      const errorM = esMiniNuevo(lineas[i]) ? await prepararMedidasMini(pool, lineas[i]) : '';
      if (errorM) return res.status(400).send({ message: `Línea ${i + 1}: ${errorM}` });
    }

    /* Fase 2: cada línea contra el perfil del cliente (lo que no ve y los límites de medida de cada tejido).
       La HoneyComb de siempre no (problema P1: el cliente la ve entera, como en su configurador de siempre) */
    for (const l of lineas.filter(esEnrollableNuevo)) await resolverSmartHome(pool, l);
    const s = await surtido.surtidoDeCliente(pool, cliente);
    for (let i = 0; i < lineas.length; i++) {
      const l = lineas[i];
      if (esHoneyComb(l) && !esHcNuevo(l)) continue;
      if (esHcNuevo(l)) {
        const errorHc = errorMedidasHc(l, s.limitesTejido('HC', entero((l.nhc || {}).tejido)));
        if (errorHc) return res.status(400).send({ message: `Línea ${i + 1}: ${errorHc}` });
      }
      const producto = esHcNuevo(l) ? 'HC' : esMiniNuevo(l) ? 'MINI' : esZipNuevo(l) ? 'ZIP' : esVerNuevo(l) ? 'VER' : esPjNuevo(l) ? 'PJ' : 'ENR';
      const errorPerfil = s.validarLinea(producto, l);
      if (errorPerfil) return res.status(400).send({ message: `Línea ${i + 1}: ${errorPerfil}` });
      /* sqlAccionamientos/43: ancho mínimo del motor (enrollable, Cajón ZIP y Vertical) */
      const errorMotor = await errorAnchoMotor(pool, producto, l);
      if (errorMotor) return res.status(400).send({ message: `Línea ${i + 1}: ${errorMotor}` });
    }

    /* Precio de cada línea, fuera de la transacción */
    const precios = [];
    for (let i = 0; i < lineas.length; i++) {
      const l = lineas[i];
      const p = esHcNuevo(l) ? await precioLineaHc(pool, cliente, l)
        : esHoneyComb(l) ? await precioLineaHcAntigua(pool, l)
        : esMiniNuevo(l) ? await precioLineaMini(pool, cliente, l)
        : esZipNuevo(l) ? await precioLineaZip(pool, cliente, l)
        : esVerNuevo(l) ? await precioLineaVer(pool, cliente, l)
        : esPjNuevo(l) ? await precioLineaPj(pool, cliente, l) : await precioLinea(pool, cliente, l);
      if (p.codigo !== 0) return res.status(400).send({ message: `Línea ${i + 1}: ${p.mensaje}` });
      precios.push(p);
    }

    transaction = new sql.Transaction(pool);
    await transaction.begin();

    const cabecera = await new sql.Request(transaction)
      .input('cliente', sql.Int, cliente)
      .input('referencia', sql.VarChar(255), referencia)
      .output(doc.ref, sql.VarChar(255))
      .execute(doc.cabecera);
    const idDocumento = cabecera.returnValue;
    if (!(idDocumento > 0)) {
      await transaction.rollback();
      return res.status(400).send({ message: ERRORES_LINEA[String(idDocumento)] || `No se pudo crear el ${doc.nombre}` });
    }
    await HechoPor.guardar(doc.nombre === 'pedido' ? 'pedido' : 'presupuesto', idDocumento, req, transaction);

    for (let i = 0; i < lineas.length; i++) {
      const l = lineas[i];
      if (esHcNuevo(l)) {
        const rn = await altaLineaHc(transaction, doc, idDocumento, l, precios[i]);
        if (!(rn.returnValue > 0)) {
          await transaction.rollback();
          const motivo = ERRORES_HC[String(rn.returnValue)] || 'Línea no válida';
          return res.status(400).send({ message: `Línea ${i + 1}: ${motivo}` });
        }
        continue;
      }
      if (esHoneyComb(l)) {
        const rh = await altaLineaHcAntigua(transaction, doc, idDocumento, l, precios[i]);
        if (!(rh > 0)) {
          await transaction.rollback();
          return res.status(400).send({ message: `Línea ${i + 1}: no se pudo grabar la HoneyComb` });
        }
        continue;
      }
      if (esMiniNuevo(l)) {
        const rm = await altaLineaMini(transaction, doc, idDocumento, l, precios[i]);
        if (!(rm.returnValue > 0)) {
          await transaction.rollback();
          const motivo = ERRORES_MINI[String(rm.returnValue)] || 'Línea no válida';
          return res.status(400).send({ message: `Línea ${i + 1}: ${motivo}` });
        }
        continue;
      }
      if (esVerNuevo(l)) {
        const rv = await altaLineaVer(transaction, doc, idDocumento, l, precios[i]);
        if (!(rv.returnValue > 0)) {
          await transaction.rollback();
          const motivo = ERRORES_VER[String(rv.returnValue)] || 'Línea no válida';
          return res.status(400).send({ message: `Línea ${i + 1}: ${motivo}` });
        }
        continue;
      }
      if (esPjNuevo(l)) {
        const rp = await altaLineaPj(transaction, doc, idDocumento, l, precios[i]);
        if (!(rp.returnValue > 0)) {
          await transaction.rollback();
          const motivo = ERRORES_PJ[String(rp.returnValue)] || 'Línea no válida';
          return res.status(400).send({ message: `Línea ${i + 1}: ${motivo}` });
        }
        continue;
      }
      if (esZipNuevo(l)) {
        const rz = await altaLineaZip(transaction, doc, idDocumento, l, precios[i]);
        if (!(rz.returnValue > 0)) {
          await transaction.rollback();
          const motivo = ERRORES_ZIP[String(rz.returnValue)] || 'Línea no válida';
          return res.status(400).send({ message: `Línea ${i + 1}: ${motivo}` });
        }
        continue;
      }
      const rl = await altaLineaEnr(pool, transaction, doc, idDocumento, l, precios[i]);
      if (!(rl.returnValue > 0)) {
        await transaction.rollback();
        const motivo = ERRORES_LINEA[String(rl.returnValue)] || 'Línea no válida';
        return res.status(400).send({ message: `Línea ${i + 1}: ${motivo}` });
      }
    }

    await transaction.commit();
    res.status(200).send({ message: 'OK', id: idDocumento, idPedido: idDocumento, referencia: cabecera.output[doc.ref] });
  } catch (err) {
    if (transaction) {
      try { await transaction.rollback(); } catch (e) { /* ya revertida */ }
    }
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

function pedido(req, res) { return alta(DOCUMENTOS.pedido, req, res); }
function presupuesto(req, res) { return alta(DOCUMENTOS.presupuesto, req, res); }

/* POST /acc_cfg/presupuesto_a_pedido/:id — solo presupuestos del configurador nuevo (sp_acc_presupuesto_a_pedido).
   Los demás se convierten con el botón de siempre, que no se toca */
const ERRORES_CONVERSION = {
  '-1': 'El presupuesto no existe',
  '-2': 'El cliente del presupuesto no tiene activado el configurador nuevo: use "Convertir a Pedido"',
  '-3': 'El presupuesto no es del configurador nuevo (o tiene líneas de otros productos): use "Convertir a Pedido"'
};

async function presupuesto_a_pedido(req, res) {
  const id = entero(req.params.id);
  if (id === null) return res.status(400).send({ message: 'Presupuesto no válido' });
  try {
    const pool = await sql.connect();
    const r = await pool.request().input('idPresupuesto', sql.Int, id).execute('sp_acc_presupuesto_a_pedido');
    if (r.returnValue > 0) {
      await HechoPor.copiarDePresupuesto(id, r.returnValue, pool);
      const p = await pool.request().input('id', sql.Int, r.returnValue)
        .query('select REFERENCIA as referencia from dbo.SOL_PEDIDOS_COLA where IDROW = @id');
      return res.status(200).send({ message: 'OK', idPedido: r.returnValue, referencia: (p.recordset[0] || {}).referencia });
    }
    res.status(400).send({ message: ERRORES_CONVERSION[String(r.returnValue)] || 'No se pudo convertir el presupuesto' });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: 'KO' });
  }
}

module.exports = {
  /* para la fabricación de pedidos B2B (b2b_pedidos.js) */
  DOCUMENTOS, ERRORES_LINEA, ERRORES_MINI, ERRORES_ZIP, altaLineaEnr, altaLineaMini, altaLineaZip, prepararMedidasMini,
  activo,
  opciones,
  precio,
  mini_activo,
  mini_opciones,
  mini_precio,
  zip_activo,
  zip_opciones,
  zip_precio,
  ver_activo,
  ver_opciones,
  ver_precio,
  pj_activo,
  pj_opciones,
  pj_precio,
  hc_activo,
  hc_opciones,
  hc_precio,
  pedido,
  presupuesto,
  presupuesto_a_pedido
};
