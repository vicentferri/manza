'use strict'

/*
 * Prueba del control de las tarifas del generador (controllers/sm/tarifas_control.js, triggers de
 * sql/sqlTarifasControl/01 y 02): firma, pérdida de la firma, observaciones, creación al clonar, registro de
 * los cambios hechos desde la ficha (cabecera, artículos y mano de obra) y columnas de la búsqueda. Con los controladores reales contra la BD local, dentro de una transacción que se deshace al
 * terminar (entorno de test/fabricacion). La actualización múltiple se prueba en test/tarifas_actualizacion.
 *
 *   node backend/test/tarifas_control/run.js
 */

const path = require('path');
const E = require('../fabricacion/lib/entorno');
const jwt = require(path.join(E.BACKEND, 'services', 'jwt'));

let fallos = 0;
function ok(condicion, texto) {
  console.log((condicion ? '  OK    ' : '  FALLO ') + texto);
  if (!condicion) fallos++;
}

const FOTO = `
  select (select count(*) from SOL_TARIFAS_SIMULATE) t, (select count(*) from SOL_TARIFAS_SIMULATE_LINES) l,
         (select count(*) from SOL_TARIFAS_SIMULATE_LOG) log_,
         (select checksum_agg(binary_checksum(idrow, nombre, preciom2, observaciones, firma_fecha, creada_fecha)) from SOL_TARIFAS_SIMULATE) ck`;

async function main() {
  const bd = await E.conectar({});
  console.log('BD: ' + bd);
  const C = E.controlador('sm/tarifas_control');
  const T = E.controlador('sm/tarifas');

  const firmante = (await E.filas(`select IDROW as idrow, EMAIL as email from USERS where EMAIL = 'jmanzanera@solarmanes.es'`))[0];
  const otro = (await E.filas(`select top 1 IDROW as idrow, EMAIL as email from USERS
                               where isnull(EMAIL, '') <> '' and EMAIL <> 'jmanzanera@solarmanes.es' order by IDROW`))[0];
  const F = { email: firmante.email };
  const O = { email: otro.email };
  /* una T2 y una T1 con artículos y tiempos */
  const t2 = await E.valor(`select top 1 t.idrow from SOL_TARIFAS_SIMULATE t where t.grupotejido = 0
                            and exists (select 1 from SOL_TARIFAS_SIMULATE_LINES l where l.idrow = t.idrow)
                            and exists (select 1 from SOL_TARIFAS_SIMULATE_TIMES m where m.idrow = t.idrow) order by t.idrow`);
  const t1 = await E.valor(`select top 1 idrow from SOL_TARIFAS_SIMULATE where grupotejido = 1 order by idrow`);
  console.log(`Firmante ${firmante.idrow}, otro usuario ${otro.idrow}, tarifas T2 ${t2} y T1 ${t1}`);

  const antes = (await E.filas(FOTO))[0];
  const firma = async (id) => (await E.filas(`select firma_fecha, firma_usuario from SOL_TARIFAS_SIMULATE where idrow = @id`, { id }))[0];
  const ultimo = async (id) => (await E.filas(`select top 1 evento, usuario, detalle from SOL_TARIFAS_SIMULATE_LOG where idrow = @id order by id desc`, { id }))[0];
  const firmar = (id) => E.llamar(C.firmar, { body: { idrow: id, clave: 'manzasm' }, user: F });

  await E.enTransaccion(async () => {
    console.log('Firma');
    let r = await E.llamar(C.control, { params: { idrow: t2 }, user: O });
    ok(r.status === 200 && r.data.puede_firmar === false && Array.isArray(r.data.registro), 'control: otro usuario no puede firmar');
    r = await E.llamar(C.control, { params: { idrow: t2 }, user: F });
    ok(r.status === 200 && r.data.puede_firmar === true, 'control: jmanzanera puede firmar');
    r = await E.llamar(C.firmar, { body: { idrow: t2, clave: 'manzasm' }, user: O });
    ok(r.status === 403, 'firmar con otro usuario → 403');
    r = await E.llamar(C.firmar, { body: { idrow: t2, clave: 'mala' }, user: F });
    ok(r.status === 400 && /contraseña/.test(r.data.message), 'contraseña mala → 400');
    ok(!(await firma(t2)).firma_fecha, 'sigue sin firmar');
    r = await firmar(t2);
    let f = await firma(t2);
    ok(r.status === 200 && f.firma_fecha && f.firma_usuario === firmante.idrow, 'firmada con fecha y usuario ' + firmante.idrow);
    let u = await ultimo(t2);
    ok(u.evento === 'FIRMADA' && u.usuario === firmante.idrow, 'registro FIRMADA con el usuario');
    r = await firmar(t2);
    ok(r.status === 400 && /ya está firmada/.test(r.data.message), 'firmar otra vez → 400');

    console.log('Pérdida de la firma');
    await E.q(`update SOL_TARIFAS_SIMULATE set nombre = nombre + ' X', bloqueo = bloqueo, op_synchronized = op_synchronized where idrow = @id`, { id: t2 });
    ok(!!(await firma(t2)).firma_fecha, 'cambiar el nombre no la quita');
    await E.q(`update SOL_TARIFAS_SIMULATE set preciom2 = isnull(preciom2, 0) + 1 where idrow = @id`, { id: t2 });
    u = await ultimo(t2);
    ok(!(await firma(t2)).firma_fecha && u.evento === 'FIRMA PERDIDA' && /datos de la tarifa/.test(u.detalle), 'cambiar el coste de la tela la quita: ' + u.detalle);

    await firmar(t2);
    await E.q(`update SOL_TARIFAS_SIMULATE_LINES set descripcion = descripcion + ' ', bloqueo = 1 - isnull(bloqueo, 0) where idrow = @id`, { id: t2 });
    ok(!!(await firma(t2)).firma_fecha, 'cambiar descripción o bloqueo de los artículos no la quita');
    await E.q(`update top (1) SOL_TARIFAS_SIMULATE_LINES set precio = isnull(precio, 0) + 1 where idrow = @id`, { id: t2 });
    u = await ultimo(t2);
    ok(!(await firma(t2)).firma_fecha && /artículos/.test(u.detalle), 'cambiar el precio de un artículo la quita');

    await firmar(t2);
    await E.q(`delete top (1) from SOL_TARIFAS_SIMULATE_LINES where idrow = @id`, { id: t2 });
    ok(!(await firma(t2)).firma_fecha, 'borrar un artículo la quita');

    await firmar(t2);
    await E.q(`update top (1) SOL_TARIFAS_SIMULATE_TIMES set tiempo = tiempo + 1 where idrow = @id`, { id: t2 });
    u = await ultimo(t2);
    ok(!(await firma(t2)).firma_fecha && /tiempos/.test(u.detalle), 'cambiar un tiempo la quita');

    console.log('Clonar');
    await firmar(t2);
    await firmar(t1);
    const token = jwt.createToken({ email: otro.email });
    r = await E.llamar(T.clonate, { body: { idrow: t2, NuevoNombre: 'PRUEBA CONTROL CLON' }, user: O, headers: { authorization: token } });
    await E.esperar();
    const nuevo = r.data && r.data.value;
    ok(r.status === 200 && nuevo > 0, 'clonada: ' + nuevo);
    const c = (await E.filas(`select creada_fecha, creada_usuario, firma_fecha from SOL_TARIFAS_SIMULATE where idrow = @id`, { id: nuevo }))[0];
    ok(c && c.creada_fecha && c.creada_usuario === otro.idrow && !c.firma_fecha, 'la clonada tiene fecha y usuario de creación y no está firmada');
    u = await ultimo(nuevo);
    ok(u && u.evento === 'CREADA' && u.usuario === otro.idrow && /Clonada de la tarifa/.test(u.detalle), 'registro CREADA: ' + (u && u.detalle));
    ok(!!(await firma(t2)).firma_fecha && !!(await firma(t1)).firma_fecha,
      'clonar no quita la firma de otras (sp_clonate_tarifa normaliza grupo/tejido en todas)');

    console.log('Observaciones');
    r = await E.llamar(C.observaciones, { body: { idrow: t2, observaciones: 'Revisar en enero' }, user: O });
    const o = (await E.filas(`select observaciones, obs_fecha, obs_usuario, firma_fecha from SOL_TARIFAS_SIMULATE where idrow = @id`, { id: t2 }))[0];
    ok(r.status === 200 && o.observaciones === 'Revisar en enero' && o.obs_fecha && o.obs_usuario === otro.idrow, 'guardadas con fecha y usuario');
    ok(!!o.firma_fecha, 'las observaciones no quitan la firma');
    u = await ultimo(t2);
    ok(u.evento === 'OBSERVACIONES' && /\(vacías\)/.test(u.detalle), 'registro con el texto anterior: ' + u.detalle);
    r = await E.llamar(C.observaciones, { body: { idrow: t2, observaciones: ' Revisar en enero ' }, user: O });
    ok(r.status === 200 && r.data.message === 'SIN CAMBIOS', 'mismo texto → sin cambios');

    console.log('Quitar firma');
    r = await E.llamar(C.quitarFirma, { body: { idrow: t2 }, user: O });
    ok(r.status === 403, 'otro usuario → 403');
    r = await E.llamar(C.quitarFirma, { body: { idrow: t2 }, user: F });
    u = await ultimo(t2);
    ok(r.status === 200 && !(await firma(t2)).firma_fecha && u.evento === 'FIRMA QUITADA', 'quitada y registrada');
    r = await E.llamar(C.quitarFirma, { body: { idrow: t2 }, user: F });
    ok(r.status === 400, 'sin firma → 400');

    console.log('Registro de cambios desde la ficha (script 02)');
    const B = E.controlador('haru/bulk');
    const tokenO = jwt.createToken({ email: otro.email });
    const comoO = { user: O, headers: { authorization: tokenO } };
    const tx = await E.valor(`select top 1 t.idrow from SOL_TARIFAS_SIMULATE t where t.grupotejido = 0 and isnull(t.bloqueo, 0) = 0
                              and (select count(*) from SOL_TARIFAS_SIMULATE_LINES l where l.idrow = t.idrow) >= 2
                              and exists (select 1 from SOL_TARIFAS_SIMULATE_TIMES m where m.idrow = t.idrow) order by t.idrow`);
    console.log('  tarifa sin bloquear ' + tx);
    const eventos = async (evento) => E.filas(`select id, usuario, detalle, lote, linea from SOL_TARIFAS_SIMULATE_LOG
                                               where idrow = @id and evento = @evento order by id`, { id: tx, evento });
    const cuerpo = async () => {
      const t = (await E.filas(`select * from SOL_TARIFAS_SIMULATE where idrow = @id`, { id: tx }))[0];
      return { idrow: tx, nombreescandallo: t.nombre, margentej: t.margen1, margencli: t.margen2, margenmec: t.margen3, margenacc: t.margen4,
               tipo: t.tipo, marca: t.marca, tejido: t.tejido, criterio: t.criterio, preciom2: t.preciom2, preciomon: t.preciomontaje,
               bloqueo: t.bloqueo, desmultiplicador: t.desmultiplicador, desmultiplicador_trigger: t.desmultiplicador_trigger,
               desmultiplicador_value: t.desmultiplicador_value, tipoproducto: t.tipoproducto, grupo: t.grupo, grupotejido: t.grupotejido ? 1 : 0,
               sp_sistema: t.sp_sistema || '', sp_modelo: t.sp_modelo || '', sp_accionamiento: t.sp_accionamiento || '', sp_tejido: t.sp_tejido || '' };
    };

    /* Cabecera: guardar sin cambios no apunta nada; cambiar dos márgenes, sí, con el usuario */
    await firmar(tx);
    r = await E.llamar(T.Simulation, Object.assign({ body: await cuerpo() }, comoO));
    ok(r.status === 200 && (await eventos('CAMBIO TARIFA')).length === 0 && !!(await firma(tx)).firma_fecha,
      'guardar la tarifa sin cambios: sin apunte y sigue firmada');
    let b = await cuerpo();
    const m1 = Number(b.margentej), mon = Number(b.preciomon || 0);
    b.margentej = m1 + 0.5; b.preciomon = mon + 1;
    r = await E.llamar(T.Simulation, Object.assign({ body: b }, comoO));
    let ev = await eventos('CAMBIO TARIFA');
    ok(r.status === 200 && ev.length === 1 && ev[0].usuario === otro.idrow && /M\.Tejido: .+ → /.test(ev[0].detalle) && /Montaje: /.test(ev[0].detalle) && ev[0].lote,
      'cambiar márgenes: ' + (ev[0] && ev[0].detalle));
    u = await ultimo(tx);
    ok(!(await firma(tx)).firma_fecha && u.evento === 'FIRMA PERDIDA' && u.usuario === otro.idrow, 'y pierde la firma con el usuario');
    const ctx = await E.valor(`select isnull(datalength(nullif(context_info(), 0x)), 0)`);
    ok(!ctx, 'el contexto queda limpio después de la llamada');

    /* Artículos: añadir, editar una celda (/bulk) y quitar */
    const nuevoArt = await E.valor(`select top 1 a.IDROW from ARTICULOS a where a.precio_coste1 > 0
                                    and not exists (select 1 from SOL_TARIFAS_SIMULATE_LINES l where l.idrow = @id and l.articulo = a.IDROW) order by a.IDROW`, { id: tx });
    r = await E.llamar(T.tarifa_simulate_articles, Object.assign({ body: { idrow: tx, articles: String(nuevoArt), operation: 1 } }, comoO));
    ev = await eventos('ARTICULO AÑADIDO');
    ok(r.status === 200 && ev.length === 1 && ev[0].usuario === otro.idrow && ev[0].linea > 0 && ev[0].detalle.indexOf(String(nuevoArt)) === 0 && /Precio de coste/.test(ev[0].detalle),
      'añadir artículo: ' + (ev[0] && ev[0].detalle));
    const lineaNueva = ev[0] && ev[0].linea;
    ok((await eventos('CAMBIO ARTICULO')).every(x => x.linea !== lineaNueva), 'el precio que le pone el alta no se apunta como cambio');

    const linea = await E.valor(`select top 1 id from SOL_TARIFAS_SIMULATE_LINES where idrow = @id and id <> @n order by id`, { id: tx, n: lineaNueva });
    const cambiosAntes = (await eventos('CAMBIO ARTICULO')).length;
    r = await E.llamar(B.bulk, Object.assign({ body: { id: linea, table: 'SOL_TARIFAS_SIMULATE_LINES', column: 'id', field: 'precio', value: '12.3456',
                                                       type: 0, param1: -1, param2: -1, param3: -1 } }, comoO));
    ev = await eventos('CAMBIO ARTICULO');
    let e1 = ev[ev.length - 1];
    ok(r.status === 200 && ev.length === cambiosAntes + 1 && e1.linea === linea && e1.usuario === otro.idrow && /Precio: .+ → 12,3456/.test(e1.detalle),
      'editar el precio de un artículo: ' + (e1 && e1.detalle));
    r = await E.llamar(B.bulk, Object.assign({ body: { id: linea, table: 'SOL_TARIFAS_SIMULATE_LINES', column: 'id', field: 'precio', value: '12.3456',
                                                       type: 0, param1: -1, param2: -1, param3: -1 } }, comoO));
    ok(r.status === 200 && (await eventos('CAMBIO ARTICULO')).length === cambiosAntes + 1, 'el mismo valor otra vez: sin apunte');
    r = await E.llamar(B.bulk, { body: { id: linea, table: 'SOL_TARIFAS_SIMULATE_LINES', column: 'id', field: 'precio', value: '13',
                                         type: 0, param1: -1, param2: -1, param3: -1 } });
    ok(r.status === 200 && (await eventos('CAMBIO ARTICULO')).length === cambiosAntes + 1 &&
       Number(await E.valor(`select precio from SOL_TARIFAS_SIMULATE_LINES where id = @l`, { l: linea })) === 13,
      'sin usuario (sin sesión) el cambio se hace, pero sin detalle');

    r = await E.llamar(T.tarifa_simulate_articles, Object.assign({ body: { idrow: tx, articles: String(nuevoArt), operation: 0 } }, comoO));
    ev = await eventos('ARTICULO QUITADO');
    ok(r.status === 200 && ev.length === 1 && ev[0].linea === lineaNueva && /Precio: /.test(ev[0].detalle), 'quitar artículo: ' + (ev[0] && ev[0].detalle));

    /* Mano de obra: guardar los mismos tramos no apunta ni quita la firma; cambiar uno, sí */
    const tramos = await E.filas(`select desde, hasta, tiempo from SOL_TARIFAS_SIMULATE_TIMES where idrow = @id order by desde`, { id: tx });
    await firmar(tx);
    r = await E.llamar(T.tarifa_simulate_times_save, Object.assign({ body: { idrow: tx, tramos } }, comoO));
    ok(r.status === 200 && r.data.message === 'OK' && (await eventos('CAMBIO MANO DE OBRA')).length === 0 && !!(await firma(tx)).firma_fecha,
      'guardar los mismos tramos: sin apunte y sigue firmada');
    const tramos2 = tramos.map((x, i) => Object.assign({}, x, { tiempo: i === 0 ? Number(x.tiempo) + 5 : x.tiempo }));
    r = await E.llamar(T.tarifa_simulate_times_save, Object.assign({ body: { idrow: tx, tramos: tramos2 } }, comoO));
    ev = await eventos('CAMBIO MANO DE OBRA');
    ok(r.status === 200 && ev.length === 1 && ev[0].usuario === otro.idrow && /^Antes: .+ \| Después: .+/.test(ev[0].detalle) && !(await firma(tx)).firma_fecha,
      'cambiar un tramo: ' + (ev[0] && ev[0].detalle));
    u = await ultimo(tx);
    ok(u.evento === 'FIRMA PERDIDA' && /mano de obra/.test(u.detalle) && u.usuario === otro.idrow, 'y pierde la firma con el usuario');

    /* Sin la ficha (otros procesos): como antes, solo la firma */
    const total = await E.valor(`select count(*) from SOL_TARIFAS_SIMULATE_LOG where idrow = @id`, { id: tx });
    await E.q(`update SOL_TARIFAS_SIMULATE set margen2 = margen2 + 1 where idrow = @id`, { id: tx });
    ok(await E.valor(`select count(*) from SOL_TARIFAS_SIMULATE_LOG where idrow = @id`, { id: tx }) === total, 'un cambio fuera de la ficha (sin firma) no apunta nada');

    console.log('Búsqueda y registro');
    r = await E.llamar(T.tarifas_simulate_search, { params: { estado: '-1' } });
    await E.esperar();
    const fila = r.data && r.data.Table && r.data.Table.find(x => x.idrow === t2);
    ok(fila && fila.observaciones === 'Revisar en enero' && 'firma_fecha' in fila && 'creada_nombre' in fila && 'act_fecha' in fila,
      'la búsqueda trae las columnas de control');
    const filaClon = r.data.Table.find(x => x.idrow === nuevo);
    ok(filaClon && filaClon.creada_fecha && filaClon.creada_nombre, 'y la clonada con su creación: ' + (filaClon && filaClon.creada_nombre));
    r = await E.llamar(C.control, { params: { idrow: t2 }, user: F });
    u = await ultimo(t2);
    ok(r.status === 200 && r.data.registro.length >= 10 && r.data.registro[0].evento === u.evento && r.data.registro[0].detalle === u.detalle &&
       r.data.registro.some(x => x.evento === 'FIRMA QUITADA' && x.usuario_nombre),
      'registro de la tarifa, el último primero (' + r.data.registro.length + ' eventos)');
    r = await E.llamar(C.control, { params: { idrow: 999999999 }, user: F });
    ok(r.status === 404, 'tarifa que no existe → 404');
  });

  const despues = (await E.filas(FOTO))[0];
  ok(JSON.stringify(antes) === JSON.stringify(despues), 'la BD queda como estaba: ' + JSON.stringify(despues));
  await E.cerrar();
  console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo OK');
  process.exit(fallos ? 1 : 0);
}

main().catch(async e => { console.error(e); try { await E.cerrar(); } catch (x) { } process.exit(1); });
