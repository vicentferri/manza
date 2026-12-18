'use strict'

var express = require('express');
var Auth = require('../middlewares/authenticated');
/* Sección "Nuevo sistema" (accionamientos, maestro de tejidos, fabricación por reglas): solo usuarios autorizados */
var NuevoSistema = [Auth.ensureAuth, Auth.ensureNuevoSistema];

var multipart = require('connect-multiparty');
var md_upload = multipart({ uploadDir: './uploads/tarifas' });
var md_upload_images = multipart({ uploadDir: './uploads/honeycomb' });

const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');

// Directorio donde se guardan los banners
// Ajusta la ruta al directorio real de uploads del servidor
const BANNER_DIR = path.join(__dirname, '../uploads_banners/banners');
const UPLOADS_DIR = path.join(__dirname, '../uploads_banners');

// Crea el directorio si no existe
if (!fs.existsSync(BANNER_DIR)) {
    fs.mkdirSync(BANNER_DIR, { recursive: true });
  }
  
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, BANNER_DIR);
    },
    filename: (req, file, cb) => {
      // Nombre: banner_<idrow>.<extension>
      // Sobreescribe si ya existe uno anterior para el mismo idrow
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, 'banner_' + req.params.idrow + ext);
    }
  });
  
  const fileFilter = (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Formato de imagen no permitido'), false);
    }
  };
  
  const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 }  // 5 MB máximo
  });
  



var smapi = express.Router();

smapi.use('/uploads_banners', express.static(UPLOADS_DIR));

/* BULK und DBRawController */
var DBRawController = require('../controllers/haru/dbraw');
smapi.post('/update_table',DBRawController.UpdateTable);

var AccionamientosController = require('../controllers/sm/accionamientos');
smapi.get('/accionamientos', AccionamientosController.accionamientos);
smapi.get('/form_accionamientos', AccionamientosController.form_accionamientos);
smapi.get('/accionamientos_filter', AccionamientosController.accionamientos_filter);
smapi.get('/accionamientos_tipos/:idrow', AccionamientosController.accionamientos_tipos);
smapi.get('/accionamientos_tipos_form/:tipo', AccionamientosController.accionamientos_tipos_form);
smapi.get('/accionamientos_marcas_form', AccionamientosController.accionamientos_marcas_form);
smapi.get('/accionamientos_modelos_form', AccionamientosController.accionamientos_modelos_form);
smapi.get('/accionamientos_tipos_filter/:idrow', AccionamientosController.accionamientos_tipos_filter);
smapi.get('/accionamientos_tipos_colores/:id', AccionamientosController.accionamientos_tipos_colores);
smapi.post('/accionamiento', AccionamientosController.put_accionamiento);
smapi.get('/accionamientos_clientes', AccionamientosController.accionamientos_clientes);
smapi.post('/accionamientos_clientes', AccionamientosController.put_accionamientos_clientes);
smapi.get('/accionamientosmarcas_clientes', AccionamientosController.accionamientosmarcas_clientes);
smapi.post('/accionamientosmarcas_clientes_del', AccionamientosController.accionamientosmarcas_clientes_del); /* VFF 16.05.2022 */
smapi.get('/accionamientos_marcas', AccionamientosController.accionamientos_marcas);
smapi.get('/accionamientos_modelos/:tipo', AccionamientosController.accionamientos_modelos);
smapi.get('/accionamientos_mapa', AccionamientosController.accionamientos_mapa);
smapi.post('/accionamientos_mapa_del', AccionamientosController.accionamientos_mapa_delete);
smapi.post('/accionamientos_mapa', Auth.ensureAuth, AccionamientosController.accionamientos_mapa_add);
smapi.post('/accionamientos_clientes_traduccion', AccionamientosController.put_accionamientos_clientes_traduccion);
smapi.post('/accionamientos_clientes_traduccion_update', AccionamientosController.put_accionamientos_clientes_traduccion_update);
smapi.get('/accionamientostipos_config', AccionamientosController.accionamientostipo_config);
smapi.post('/accionamientostipos_config', AccionamientosController.put_accionamientostipo_config);
smapi.post('/accionamientos_clientes_tarifas', AccionamientosController.accionamientosclientestarifas);
smapi.post('/accionamientos_clientes_tarifas_del', AccionamientosController.accionamientosclientestarifas_del);
smapi.post('/accionamientos_radio_tipo', AccionamientosController.accionamientosradiotipo);
smapi.post('/accionamientos_radio_tipo_del', AccionamientosController.accionamientosradiotipo_del);
smapi.post('/accionamientos_radio_tipo_cliente', AccionamientosController.accionamientosradiotipocliente_v2);
smapi.post('/accionamientos_radio_tipo_cliente_del', AccionamientosController.accionamientosradiotipocliente_del);
smapi.get('/articulos_accionamientos_clientes_tarifas', AccionamientosController.articulos_accionamientosclientestarifas);
smapi.get('/articulos_accionamientos_radio_tipo', AccionamientosController.articulos_accionamientosradiotipo);
smapi.get('/articulos_accionamientos_radio_tipo_cliente', AccionamientosController.articulos_accionamientosradiotipocliente);
smapi.get('/accionamientos_radiotipo_form', AccionamientosController.accionamientos_radiotipo_form);
smapi.get('/guias_form', AccionamientosController.guia_form);
smapi.get('/cajones_form', AccionamientosController.cajon_form);

smapi.get('/grupomodelos', AccionamientosController.grupo_modelo);
smapi.post('/grupomodelo', AccionamientosController.put_grupo_modelo);

var ColoresController = require('../controllers/sm/colores');
smapi.get('/colores', ColoresController.colores_marcas);
smapi.get('/colores_form/:tipo', ColoresController.colores_marcas_form);
smapi.post('/color', ColoresController.put_color);

var ContrapesosController = require('../controllers/sm/contrapeso');
smapi.get('/contrapesos', ContrapesosController.contrapesos);
smapi.post('/contrapeso', ContrapesosController.put_contrapeso);
smapi.get('/contrapesosclientes', ContrapesosController.contrapesosclientes);
smapi.post('/contrapesosclientes', ContrapesosController.contrapesosclientes_put);
smapi.post('/contrapesosclientes_delete', ContrapesosController.contrapesoclientes_del);
smapi.get('/contrapesos_form', ContrapesosController.form_contrapesos);

smapi.get('/contrapesoscolores_clientes', ContrapesosController.contrapesoscoloresclientes);
smapi.post('/contrapesoscolor', ContrapesosController.contrapesoscolor_put);
smapi.post('/contrapesoscolor_delete', ContrapesosController.contrapesocolor_del);

smapi.post('/contrapeso_clientes_tarifas', ContrapesosController.contrapesoclientestarifas);
smapi.post('/contrapeso_clientes_tarifas_del', ContrapesosController.contrapesoclientestarifas_del);
smapi.get('/articulos_contrapeso_clientes_tarifas', ContrapesosController.articulos_contrapesoclientestarifas);
smapi.get('/contrapeso_form', ContrapesosController.contrapeso_form);

var SoportesController = require('../controllers/sm/soportes');
smapi.get('/soportes', SoportesController.soportes);
smapi.post('/soporte', SoportesController.put_soporte);
smapi.get('/soportesclientes', SoportesController.soportesclientes);
smapi.post('/soportesclientes', SoportesController.soportesclientes_put);
smapi.get('/soportes_form', SoportesController.form_soportes);
smapi.get('/soportescolores_clientes', SoportesController.soportescoloresclientes);
smapi.post('/soportesclientes_delete', SoportesController.soportesclientes_delete);
smapi.get('/soporte_form', SoportesController.soportesform);

smapi.post('/soportescolores', SoportesController.soportescolores_put);
smapi.post('/soportescolores_delete', SoportesController.soportesolores_delete);

var TapasController = require('../controllers/sm/tapas');
smapi.get('/tapas', TapasController.tapas);
smapi.post('/tapa', TapasController.put_tapa);
smapi.get('/tapasclientes', TapasController.tapasclientes);
smapi.post('/tapasclientes', TapasController.tapasclientes_put);
smapi.post('/tapasclientes_delete', TapasController.tapasclientes_delete);
smapi.get('/tapas_form', TapasController.tapasform);
smapi.get('/tapascolores_clientes', TapasController.tapasclientescolores);

smapi.post('/tapascolores', TapasController.tapascolores_put);
smapi.post('/tapascolores_delete', TapasController.tapascolores_delete);
smapi.get('/tapas_form', TapasController.form_tapas);

var TubosController = require('../controllers/sm/tubos');
smapi.get('/tubos', TubosController.tubos);
smapi.get('/tubos_filter', TubosController.tubos_filter);
smapi.post('/tubo', TubosController.put_tubo);

var AlturaCadenaController = require('../controllers/sm/alturacadena');
smapi.get('/alturacadena', AlturaCadenaController.alturacadena);

var EstanciasController = require('../controllers/sm/estancias');
smapi.get('/estancias', EstanciasController.estancias);
smapi.post('/estancia', EstanciasController.put_estancia);

var EmbalajesController = require('../controllers/sm/embalajes');
smapi.get('/embalajes', EmbalajesController.embalajes);
smapi.post('/embalaje', EmbalajesController.put_embalaje);

var EmpaquetadosController = require('../controllers/sm/empaquetado');
smapi.post('/empaquetado', EmpaquetadosController.put_empaquetado);
smapi.get('/empaquetados', EmpaquetadosController.empaquetados);

var InstalacionesController = require('../controllers/sm/instalacion');
smapi.get('/instalaciones', InstalacionesController.instalaciones);
smapi.post('/instalacion', InstalacionesController.put_instalacion);

var PosicionmandoController = require('../controllers/sm/posicionmando');
smapi.get('/posicionmando', PosicionmandoController.posicionmando);
smapi.post('/posicionmando', PosicionmandoController.put_posicionmando);

var AncholamaController = require('../controllers/sm/ancholama');
smapi.get('/anchoslama', AncholamaController.anchoslama);

var TejidosController = require('../controllers/sm/tejidos');
smapi.get('/tejidos', TejidosController.tejidos);
smapi.get('/tejidos_salida', TejidosController.tejidos_salida);
smapi.get('/tejidos_cliente/:cliente', TejidosController.tejidos_clientes);
smapi.get('/tejidos_cliente_filter/:cliente', TejidosController.tejidos_clientes_filter);
smapi.post('/tejido', TejidosController.put_tejido);
smapi.post('/tejidos_cliente', TejidosController.put_tejidos_clientes);
smapi.get('/tejido_ext/:id', TejidosController.tejidos_ext);
smapi.post('/tejidos_ext_set', TejidosController.tejidos_ext_set);
smapi.post('/tejidos_colores', TejidosController.put_tejidos_colores);
smapi.post('/tejidos_colores_traduccion', TejidosController.put_tejidos_colores_traduccion);
smapi.post('/tejidos_colores_traduccion_del', TejidosController.del_tejidos_colores_traduccion);
smapi.get('/tejidos_colores', TejidosController.tejidos_colores);
smapi.get('/tejidos_colores_filtered/:tejido/:ops', TejidosController.tejidos_colores_filtered);
smapi.post('/tejidos_colores_assign', TejidosController.tejidos_colores_assign);
smapi.post('/tejidos_colores_delete', TejidosController.tejidos_colores_delete);
smapi.get('/tejidos_tarifas', TejidosController.tejidos_tarifas);
smapi.get('/tejidos_clientes_descripcion', TejidosController.tejidos_clientes_descripcion);
smapi.post('/tejidos_descripcion', TejidosController.put_tejidos_descripcion);
smapi.post('/tejidos_del', TejidosController.del_tejido);
smapi.post('/tejidos_cliente_del', TejidosController.del_tejido_cliente);
smapi.get('/tejidos_cliente_producto', TejidosController.tejidos_cliente_producto);
smapi.post('/tejidos_cliente_producto_operate', TejidosController.tejidos_cliente_producto_operate);

/* Maestro de tejidos (SOL_TEJIDOS_MAESTRO / SOL_TEJIDOS_TIPOS, ver tejidos.md) */
var TejidosMaestroController = require('../controllers/sm/tejidos_maestro');
smapi.get('/tejidos_maestro', NuevoSistema, TejidosMaestroController.lista);
smapi.post('/tejidos_maestro', NuevoSistema, TejidosMaestroController.guardar);
smapi.post('/tejidos_maestro/calcular', NuevoSistema, TejidosMaestroController.calcular);
smapi.post('/tejidos_maestro/ml', NuevoSistema, TejidosMaestroController.ml);
smapi.get('/tejidos_maestro/ml_config', NuevoSistema, TejidosMaestroController.ml_config);
smapi.post('/tejidos_maestro/precio_minuto', NuevoSistema, TejidosMaestroController.precio_minuto);
smapi.post('/tejidos_maestro/precio_minuto_montaje', NuevoSistema, TejidosMaestroController.precio_minuto_montaje);
smapi.post('/tejidos_maestro/activo', NuevoSistema, TejidosMaestroController.activo);
/* sqlTejidos/04: tejidos reversibles (cara V / R) y su interruptor por producto */
smapi.post('/tejidos_maestro/reverso', NuevoSistema, TejidosMaestroController.reverso);
smapi.get('/tejidos_maestro/reverso_productos', NuevoSistema, TejidosMaestroController.reverso_productos);
smapi.post('/tejidos_maestro/reverso_productos', NuevoSistema, TejidosMaestroController.reverso_producto_guardar);
smapi.get('/tejidos_maestro/tipos', NuevoSistema, TejidosMaestroController.tipos);
/* Lectura abierta a cualquier usuario con sesión: la usa tarifas-simulate */
smapi.get('/tejidos_maestro/series', Auth.ensureAuth, TejidosMaestroController.series);
smapi.post('/tejidos_maestro/tipos', NuevoSistema, TejidosMaestroController.tipo_guardar);

/* Imágenes de los colores de tejido de Leroy Merlín (SOL_TEJIDOS_COLORES_IMAGENES, ver sqlTejidos/05).
   caras e imagen van sin sesión: el configurador las pide desde <img> */
var TejidosImagenesController = require('../controllers/sm/tejidos_imagenes');
smapi.get('/tejidos_imagenes', NuevoSistema, TejidosImagenesController.lista);
smapi.get('/tejidos_imagenes/caras/:tejido/:color', TejidosImagenesController.caras);
smapi.get('/tejidos_imagenes/imagen/:tejido/:color/:cara', TejidosImagenesController.imagen);
smapi.post('/tejidos_imagenes/imagen/:tejido/:color/:cara', NuevoSistema, TejidosImagenesController.subir);
smapi.delete('/tejidos_imagenes/imagen/:tejido/:color/:cara', NuevoSistema, TejidosImagenesController.borrar);

/* Imágenes de los contrapesos del enrollable (SOL_ARTICULOS_CONTRAPESO_IMAGENES, ver sqlContrapesos/01).
   Sin sesión: el configurador las pide desde <img> */
var ContrapesosImagenesController = require('../controllers/sm/contrapesos_imagenes');
smapi.get('/contrapesos_imagenes/version/:id', ContrapesosImagenesController.version);
smapi.get('/contrapesos_imagenes/imagen/:id', ContrapesosImagenesController.imagen);

/* Fotos de ambiente de los productos del configurador nuevo (SOL_ACC_PRODUCTO_FOTO, ver sqlFotosAmbiente/01).
   info e imagen van sin sesión: el configurador las pide desde <img> */
var ProductosFotosController = require('../controllers/sm/productos_fotos');
smapi.get('/productos_fotos/todas', ProductosFotosController.todas);
smapi.get('/productos_fotos/info/:tipo', ProductosFotosController.info);
smapi.get('/productos_fotos/imagen/:tipo', ProductosFotosController.imagen);
smapi.post('/productos_fotos/imagen/:tipo', NuevoSistema, ProductosFotosController.subir);
smapi.post('/productos_fotos/pie/:tipo', NuevoSistema, ProductosFotosController.pie);
smapi.delete('/productos_fotos/imagen/:tipo', NuevoSistema, ProductosFotosController.borrar);

smapi.get('/tejidos_atributos', TejidosController.tejidos_atributos);
smapi.post('/tejidos_atributos_put', TejidosController.put_tejidos_atributos);
smapi.post('/tejidos_atributod_del', TejidosController.del_tejido_atributos);

var ColoresController = require('../controllers/sm/colores');
smapi.get('/colores_tejidos_atributos', ColoresController.colores_tejidos_atributos);
smapi.get('/colores_tejidos_atributos_clientes/:cli/:tej', ColoresController.colores_tejidos_atributos_clientes);

var ClientesController = require('../controllers/sm/clientes');
smapi.get('/clientesapi', ClientesController.clientes);
smapi.get('/clientesapi_filter', ClientesController.clientes_filter);
smapi.post('/clienteapi', ClientesController.put_cliente);
smapi.post('/clienteapi_del', ClientesController.del_cliente);
smapi.get('/clientesapi_tiendas/:cliente', ClientesController.clientes_tiendas);
smapi.get('/paises_filter', ClientesController.paises_filter);

smapi.get('/clientes_import', ClientesController.clientes_import);
smapi.get('/clientes_promociones', ClientesController.clientes_promociones);
smapi.get('/clientes_promociones_cliente/:cliente', ClientesController.clientes_promociones_cliente);
smapi.post('/clientes_promociones', ClientesController.clientes_promociones_set);
smapi.post('/clientes_promociones_del', ClientesController.clientes_promociones_del);


smapi.post('/clientes_promociones_program', ClientesController.clientes_promociones_program);
smapi.post('/promocion_banner/:idrow',upload.single('image'),ClientesController.clientes_promociones_banner);

smapi.get('/promociones_activas', ClientesController.clientes_promociones_activas);
smapi.get('/pedidos_promocion', ClientesController.clientes_pedidos_promocion);


smapi.post('/domicilios', ClientesController.domicilios);
smapi.post('/domicilios_del', ClientesController.domicilios_del);



var TarifasController = require('../controllers/sm/tarifas');
smapi.post('/tarifas', TarifasController.put_tarifa);
smapi.get('/tarifas', TarifasController.tarifas_search);
smapi.get('/tarifa/:idrow', TarifasController.tarifa);
smapi.get('/tarifa_lineas/:idrow', TarifasController.tarifa_lineas);
smapi.post('/tarifa_map', TarifasController.put_tarifa_map);
smapi.post('/tarifa_file/:idrow/:type', md_upload, TarifasController.tarifa_file);
smapi.post('/tarifa_paste/:idrow/:type', TarifasController.tarifa_paste);
smapi.get('/tarifa_file_process/:name/:idrow/:type', TarifasController.process);
smapi.get('/tarifa_deletelines/:idrow', TarifasController.delete_lines);
smapi.post('/tarifa_delete_all', TarifasController.delete_all);
smapi.post('/tarifa_regenerate', TarifasController.regenerate);
smapi.post('/tarifa_regenerate2', TarifasController.regenerate2);
smapi.get('/tarifa_calculate/:cliente/:tubo/:tejido/:marca/:ancho/:alto/:ancholama/:producto', TarifasController.calculate);
smapi.get('/tarifa_export/:tarifas', TarifasController.tarifas_export);
smapi.post('/tarifa_simulate', TarifasController.Simulation);
smapi.post('/tarifa_simulate_cliente', TarifasController.Simulation_Cliente);
smapi.post('/tarifa_simulate_del', TarifasController.Simulation_Del);
smapi.post('/tarifa_simulate_del_multiple', TarifasController.Simulation_Del_Multiple);

smapi.post('/tarifa_simulate_cliente_del', TarifasController.Simulation_cliente_Del);
smapi.get('/tarifa_simulate/:idrow', TarifasController.tarifa_simulate);
smapi.get('/tarifa_simulate_cli/:idrow', TarifasController.tarifa_simulate_cli);
smapi.get('/tarifa_simulate_search/:estado', TarifasController.tarifas_simulate_search);
smapi.get('/tarifa_simulate_cli_search', TarifasController.tarifas_simulate_cli_search);
smapi.get('/tarifas_simulate_export/:tipo/:tarifas', TarifasController.tarifas_simulate_export);
smapi.post('/tarifas_simulate_export_v2', TarifasController.tarifas_simulate_export_v2);
smapi.post('/tarifas_simulate_cliente_export_v2', TarifasController.tarifas_simulate_cliente_export_v2);
smapi.post('/tarifas_genera_cliente', TarifasController.tarifas_genera_cliente);
smapi.get('/tarifa_simulate_export_types', TarifasController.tarifa_simulate_export_types);
smapi.post('/tarifa_simulate_articles', TarifasController.tarifa_simulate_articles);
smapi.get('/tarifa_simulate_lines/:idrow', TarifasController.tarifa_simulate_lines);
smapi.get('/tarifa_simulate_line/:id', TarifasController.tarifa_simulate_line);
smapi.get('/tarifa_simulate_times/:idrow', TarifasController.tarifa_simulate_times);
smapi.post('/tarifa_simulate_times_save', Auth.ensureAuth, TarifasController.tarifa_simulate_times_save);
smapi.get('/tarifa_simulate_table/:idrow/:bloque', TarifasController.tarifa_simulate_table);
smapi.get('/tarifa_simulate_cliente_table/:idrow/:bloque', TarifasController.tarifa_simulate_cliente_table);
smapi.get('/tarifa_simulate_table_details/:tarifa/:row/:col', TarifasController.tarifa_simulate_table_details);
smapi.get('/tarifa_simulate_table_details_articles/:tarifa/:row/:col/:type', TarifasController.tarifa_simulate_table_details_articles);
smapi.get('/tarifa_simulate_table_sync/:idrow', TarifasController.tarifa_simulate_table_sync);
smapi.get('/tarifa_simulate_table_sync_lm/:idrow', TarifasController.tarifa_simulate_table_sync_lm);
smapi.get('/tarifa_simulate_table_sync_cue', TarifasController.tarifa_simulate_table_sync_cue);
smapi.get('/tarifa_simulate_table_sync_cue_lm', TarifasController.tarifa_simulate_table_sync_cue_lm);

smapi.post('/tarifa_simulate_table_sync_operate', TarifasController.tarifa_simulate_table_sync_operate);
smapi.post('/tarifa_simulate_table_sync_operate_lm', TarifasController.tarifa_simulate_table_sync_operate_lm);
smapi.post('/tarifa_cliente_simulate_table_sync_operate', TarifasController.tarifa_cliente_simulate_table_sync_operate);
smapi.get('/tarifa_cliente_simulate_table_sync_cue', TarifasController.tarifa_cliente_simulate_table_sync_cue);
smapi.get('/tarifa_cliente_simulate_table_sync/:idrow', TarifasController.tarifa_cliente_simulate_table_sync);

smapi.post('/tarifa_clonate', TarifasController.clonate);
smapi.post('/tarifa_bulk', TarifasController.bulk);
smapi.post('/tarifa_operation', TarifasController.operation);
smapi.post('/tarifa_genera_multiple', TarifasController.tarifas_genera_multiple);
smapi.post('/tarifas_articulos_comunes', TarifasController.tarifas_articulos_comunes);
smapi.post('/tarifas_articulos_borrar_multiple', TarifasController.tarifas_articulos_borrar_multiple);
smapi.post('/tarifas_articulos_agregar_multiple', TarifasController.tarifas_articulos_agregar_multiple);
smapi.post('/tarifas_articulos_actualizar_multiple', TarifasController.tarifas_articulos_actualizar_multiple);
smapi.post('/tarifas_parametros_export', TarifasController.tarifas_parametros_export);
smapi.post('/tarifas_parametros_export_cliente', TarifasController.tarifas_parametros_export_cliente);
smapi.post('/tarifas_parametros_export_lm', TarifasController.tarifas_parametros_export_lm);

smapi.post('/tarifas_update_coste', Auth.ensureAuth, TarifasController.tarifas_update_coste);
smapi.post('/tarifas_update_manoobra', Auth.ensureAuth, TarifasController.tarifas_update_manoobra);
smapi.get('/tarifas_update_manoobra_apply', TarifasController.tarifas_update_manoobra_apply);

/* Actualización múltiple de tarifas con historial y ZIP (sql/sqlTarifasActualizacion) */
var TarifasActualizacionController = require('../controllers/sm/tarifas_actualizacion');
smapi.post('/tarifas_act/validar', Auth.ensureAuth, TarifasActualizacionController.validar);
smapi.post('/tarifas_act/resolver', Auth.ensureAuth, TarifasActualizacionController.resolver);
smapi.post('/tarifas_act/articulos', Auth.ensureAuth, TarifasActualizacionController.articulos);
smapi.post('/tarifas_act', Auth.ensureAuth, TarifasActualizacionController.crear);
smapi.get('/tarifas_act/:id', Auth.ensureAuth, TarifasActualizacionController.estado);
smapi.get('/tarifas_act/:id/tarifa/:idrow', Auth.ensureAuth, TarifasActualizacionController.detalle);
smapi.get('/tarifas_act/:id/zip', Auth.ensureAuth, TarifasActualizacionController.zip);
smapi.get('/tarifas_act_historial/:idrow', Auth.ensureAuth, TarifasActualizacionController.historial);
/* Control de las tarifas del generador: observaciones, firma, creación y actualización múltiple (sql/sqlTarifasControl) */
var TarifasControlController = require('../controllers/sm/tarifas_control');
smapi.get('/tarifa_control/:idrow', Auth.ensureAuth, TarifasControlController.control);
smapi.post('/tarifa_control/observaciones', Auth.ensureAuth, TarifasControlController.observaciones);
smapi.post('/tarifa_control/firmar', Auth.ensureAuth, TarifasControlController.firmar);
smapi.post('/tarifa_control/quitar_firma', Auth.ensureAuth, TarifasControlController.quitarFirma);

smapi.post('/accesorios_tarifas', TarifasController.accesoriostarifas);
smapi.post('/accesorios_tarifas_del', TarifasController.accesoriostarifas_del);
smapi.post('/tarifa_mecanismo_vertical', TarifasController.tarifamecanismovertical);
smapi.post('/tarifa_mecanismo_vertical_del', TarifasController.tarifamecanismovertical_del);
smapi.post('/tarifa_tejido_vertical', TarifasController.tarifatejidovertical);
smapi.post('/tarifa_tejido_vertical_del', TarifasController.tarifatejidovertical_del);
smapi.get('/articulos_accesorios_tarifas', TarifasController.articulos_accesoriostarifas);
smapi.get('/articulos_tarifa_mecanismo_vertical', TarifasController.articulos_tarifamecanismovertical);
smapi.get('/articulos_tarifa_tejido_vertical', TarifasController.articulos_tarifatejidovertical);

var GruposTejidosController = require('../controllers/sm/grupos');
smapi.get('/grupos', GruposTejidosController.grupostejidos);
smapi.post('/grupos', GruposTejidosController.grupostejidos_add);
smapi.post('/grupos_del', GruposTejidosController.grupostejidos_del);

smapi.post('/tejidosgrupos', GruposTejidosController.grupostejidos_tejidos);
smapi.post('/tejidosgrupos_del', GruposTejidosController.grupostejidos_tejidos_del);
smapi.get('/tejidosgrupos/:idrow', GruposTejidosController.tejidosgrupo);
//nuevos endpoints
smapi.get('/tejidos_grupos_all', GruposTejidosController.tejidos_grupos_all);
smapi.post('/tejidosgrupos_asignar', GruposTejidosController.tejidosgrupos_asignar);
smapi.post('/tejidosgrupos_quitar', GruposTejidosController.tejidosgrupos_quitar);



var SimulateController = require('../controllers/sm/simulate');
smapi.get('/simulate_origin_info', SimulateController.simulate_origin_info);
smapi.get('/simulate_processed_info', SimulateController.simulate_processed_info);
smapi.get('/simulate_sim_info', SimulateController.simulate_sim_info);

var CortinaDecorController = require('../controllers/sm/cortinadecor');
smapi.get('/cd_model_productos', CortinaDecorController.get_model_lines);
smapi.get('/cd_model_productos_colores/:idrow', CortinaDecorController.get_model_lines_colores);
smapi.post('/cd_model_productos_colores', CortinaDecorController.set_model_lines_colores);
smapi.get('/cd_model_productos_assign/:id/:producto/:tejido', CortinaDecorController.set_model_assign);
smapi.get('/cd_model_productos_create/:name/:producto/:tejido', CortinaDecorController.set_model_create);
smapi.post('/cd_model_productos_delete', CortinaDecorController.set_model_delete);

smapi.get('/cd_model_colores_assign/:id/:color', CortinaDecorController.set_model_colores);
smapi.get('/cd_bestellung_detail/:id', CortinaDecorController.cd_bestellung_detail);

smapi.get('/cd_bestellung_signal/:id', CortinaDecorController.Signal);
smapi.get('/cd_articulos/:attr', CortinaDecorController.Atributos_Articulos);
smapi.get('/cd_articulos_ddl', CortinaDecorController.Atributos_Articulos_ddl);
smapi.post('/cd_articulo_assign', CortinaDecorController.Atributos_Articulos_Assign);
smapi.post('/cd_articulo_delete', CortinaDecorController.Atributos_Articulos_Delete);
smapi.post('/cd_articulo_update', CortinaDecorController.Atributos_Articulos_Update);

smapi.post('/cd_model_atributes_add', CortinaDecorController.Atributos_Articulos_Add);
smapi.post('/cd_model_atributes_new', CortinaDecorController.Atributos_Articulos_New);

/* REVISIÓN DE PRECIOS CORTINADECOR (solo informativa): tarifa en SOL_CD_TARIFAS*, resultado en SOL_CD_REVISION */
var CortinaDecorPreciosController = require('../controllers/sm/cortinadecor_precios');
smapi.get('/cd_revision/:idrow', Auth.ensureAuth, CortinaDecorPreciosController.revision_pedido);
smapi.post('/cd_revision/lote', Auth.ensureAuth, CortinaDecorPreciosController.revision_lote);
smapi.post('/cd_revision/:idrow/precio', Auth.ensureAuth, CortinaDecorPreciosController.precio_pedido);

/* PEDIDOS B2B POR API (VENETIANS, contrato v3): los recibe el servidor B2B (proyecto CD) en SOL_B2B_*; aquí se consultan */
var B2BPedidosController = require('../controllers/sm/b2b_pedidos');
smapi.get('/b2b/pedidos', Auth.ensureAuth, B2BPedidosController.pedidos);
smapi.get('/b2b/pedido/:id', Auth.ensureAuth, B2BPedidosController.pedido);
smapi.post('/b2b/pedido/:id/estado', Auth.ensureAuth, B2BPedidosController.pedido_estado);
smapi.post('/b2b/linea/:id/estado', Auth.ensureAuth, B2BPedidosController.linea_estado);
smapi.post('/b2b/borrar_pruebas', Auth.ensureAuth, B2BPedidosController.borrar_pruebas);
smapi.get('/b2b/recepciones', Auth.ensureAuth, B2BPedidosController.recepciones);
/* sqlB2B/08-09: pasar un pedido B2B a fabricación (comprobar deshace todo; fabricar confirma) */
var B2BFabricarController = require('../controllers/sm/b2b_fabricar');
smapi.post('/b2b/pedido/:id/comprobar', Auth.ensureAuth, B2BFabricarController.comprobar);
smapi.post('/b2b/pedido/:id/fabricar', Auth.ensureAuth, B2BFabricarController.fabricar);

/* Panel Cortinadecor > Tarifas: reglas Referencia + color -> tabla e incrementos */
var CortinaDecorTarifasController = require('../controllers/sm/cortinadecor_tarifas');
smapi.get('/cd_tarifas/referencias', Auth.ensureAuth, CortinaDecorTarifasController.referencias);
smapi.get('/cd_tarifas/referencia', Auth.ensureAuth, CortinaDecorTarifasController.referencia);
smapi.get('/cd_tarifas/tablas', Auth.ensureAuth, CortinaDecorTarifasController.tablas);
smapi.get('/cd_tarifas/tabla/:id', Auth.ensureAuth, CortinaDecorTarifasController.tabla);
smapi.post('/cd_tarifas/reglas', Auth.ensureAuth, CortinaDecorTarifasController.regla_guardar);
smapi.delete('/cd_tarifas/reglas/:id', Auth.ensureAuth, CortinaDecorTarifasController.regla_borrar);
smapi.get('/cd_tarifas/incrementos', Auth.ensureAuth, CortinaDecorTarifasController.incrementos);
smapi.post('/cd_tarifas/incrementos/reglas', Auth.ensureAuth, CortinaDecorTarifasController.incremento_guardar);
smapi.delete('/cd_tarifas/incrementos/reglas/:id', Auth.ensureAuth, CortinaDecorTarifasController.incremento_borrar);
smapi.post('/cd_tarifas/incrementos/articulos', Auth.ensureAuth, CortinaDecorTarifasController.articulo_guardar);
smapi.delete('/cd_tarifas/incrementos/articulos/:codigo', Auth.ensureAuth, CortinaDecorTarifasController.articulo_borrar);
smapi.get('/cd_tarifas/atributos', Auth.ensureAuth, CortinaDecorTarifasController.atributos);

var ConfigController = require('../controllers/sm/config');
smapi.get('/configuracion', ConfigController.configuracion_get);
smapi.post('/configuracion', ConfigController.configuracion_post);
smapi.post('/configuracion_sm', ConfigController.configuracion_sm_post);


var ExportController = require('../controllers/sm/export');
smapi.get('/export_file/', ExportController.exportFile);
smapi.get('/export_csv/:id/:cli', ExportController.exportCSV);
smapi.get('/detail/:id/:cli/:force', ExportController.getDetail);
smapi.get('/detail_sim/:id/:cli/:force', ExportController.getDetailSIM);

smapi.get('/parameters/:id/:cli/:force', ExportController.getDetailParameters);
smapi.get('/detail_id/:idrow/:cli/:id', ExportController.getDetail_ID);
smapi.post('/ordenfabricacion_articulos', ExportController.ordenfabricacion_articulos);
smapi.post('/ordenfabricacion_articulos_edit', ExportController.ordenfabricacion_articulos_edit);

var TablaTejidos = require('../controllers/sm/precio_tejidos');
smapi.get('/tabla_precio_tejidos/:criterio/:margen/:preciom2', TablaTejidos.tabla_tejidos);

var TiendasControllers = require('../controllers/sm/tiendas');
smapi.get('/tiendas_cliente/:cliente', TiendasControllers.Tiendas);
smapi.post('/pedido_tienda', TiendasControllers.Tienda);
smapi.post('/pedido_referencia', TiendasControllers.Referencia);


/* GESTIO D'USUARIS */
var UsersController = require('../controllers/common/users');
smapi.get('/users', UsersController.users);
smapi.post('/register', UsersController.register);
smapi.post('/user_del', UsersController.user_del);
smapi.post('/authenticate', UsersController.Authenticate);

/* Permisos de usuarios internos (solo admin) */
smapi.get('/users/:id/permisos', UsersController.getPermisos);
smapi.post('/users/:id/permisos', UsersController.savePermisos);

/* CLIENTES_USERS: Gestión de clientes externos */
smapi.get('/clientes_users', ClientesController.getClientesUsers);
smapi.post('/client_register', ClientesController.client_register);
smapi.post('/clientes_users_del', ClientesController.clientes_users_del);


var BulkController = require('../controllers/haru/bulk');
smapi.post('/bulk', BulkController.bulk);

var BackupController = require('../controllers/sm/backup');
smapi.get('/backup_list', BackupController.search);
smapi.post('/backup_create', BackupController.backup_create);
smapi.post('/backup_delete', BackupController.backup_delete);
smapi.post('/backup_recover', BackupController.search);


var ImportController = require('../controllers/sm/import');
smapi.post('/import_tables', ImportController.import_tables);
smapi.get('/import_tables/:table', ImportController.gettables);


var PanelJaponesController = require('../controllers/sm/paneljapones');
smapi.get('/japones_tarifa_cliente/:cliente', PanelJaponesController.tarifa_cliente);
smapi.post('/japones_tarifa_cliente', PanelJaponesController.tarifa_cliente_update);

smapi.post('/mecanismo_japones_tarifas', PanelJaponesController.mecanismojaponestarifas);
smapi.post('/mecanismo_japones_tarifas_del', PanelJaponesController.mecanismojaponestarifas_del);
smapi.get('/articulos_mecanismo_japones_tarifas', PanelJaponesController.articulos_mecanismojaponestarifas);

var IncrementosController = require('../controllers/sm/incrementos');
smapi.get('/tipo_incrementos', IncrementosController.tipo_incrementos);
smapi.get('/incrementosG', IncrementosController.articulos_incrementos_genericos);
smapi.get('/producto_incrementos/:tabla', IncrementosController.producto_incrementos);
smapi.post('/incrementos', IncrementosController.producto_tabla_incrementos);
smapi.post('/producto_incremento_update', IncrementosController.producto_incremento_update);
smapi.post('/incremetosgenericos', IncrementosController.incremetosgenericos);
smapi.post('/incremetosG_del', IncrementosController.incrementosG_del);
smapi.post('/articulosincrementos', IncrementosController.incremetos);
smapi.post('/incremetos_del', IncrementosController.incrementos_del);
smapi.get('/articulos_incrementos', IncrementosController.articulos_incrementos);
smapi.post('/articulosincrementoscajones', IncrementosController.incremetos_cajones);
smapi.post('/incremetoscajones_del', IncrementosController.incrementos_cajones_del);
smapi.get('/articulos_incrementos_cajones', IncrementosController.articulos_incrementos_cajones);
smapi.get('/articulos_incrementos_lacados', IncrementosController.articulos_incrementos_lacados);
smapi.post('/articulosincrementoslacados', IncrementosController.incremetos_lacados);
smapi.post('/incremetos_lacados_del', IncrementosController.incrementoslacados_del);

var LM = require('../controllers/sm/lm/leroymerlin');
smapi.get('/cajones:cli/:tipo', LM.cajones);
smapi.get('/guias/:cli/:tipo', LM.guias);

smapi.post('/cajones_del', LM.cajones_del);
smapi.post('/guias_del', LM.guias_del);

smapi.get('/guia', LM.guia);
smapi.get('/cajon', LM.cajon);
smapi.get('/cajoncliente', LM.cajon_cliente);

smapi.post('/put_guia', LM.put_guia);
smapi.post('/put_cajon', LM.put_cajon);
smapi.post('/put_cajoncliente', LM.put_cajon_cliente);
smapi.post('/cajoncliente_del', LM.cajon_cliente_del);


/* SECCION DE ARTICULOS SM */
var SM_Articulos = require('../controllers/sm/articulos');
smapi.post('/articulos', SM_Articulos.search_articulos);
smapi.post('/articulos/sincronizar_erp', Auth.ensureAuth, SM_Articulos.sincronizar_erp);

/* MANDOS */
var CargadorController = require('../controllers/sm/mandos');
smapi.delete('/mandos_cargador/:id',Auth.ensureAuth, CargadorController.mandos_cargador_del); 
smapi.post('/mandos_cargador',Auth.ensureAuth, CargadorController.mandos_cargador_set); 
smapi.get('/mandos_cargadores',Auth.ensureAuth, CargadorController.mandos_cargadores_get); 



/* VFF 12.02.2026 HONEYCOMB */
var HoneyCombController = require('../controllers/sm/honeycomb');

smapi.delete('/honeycomb_delete_image/:tipo/:id', HoneyCombController.honeycomb_delete_image);

smapi.get('/honeycomb_obtener_tarifa', HoneyCombController.honeycomb_obtener_tarifa);

/* FABRICACION POR REGLAS (motor v3: HoneyComb y futuros sistemas) - pantalla artikeln_fab_cd_v3 */
var FabricacionReglasController = require('../controllers/sm/fabricacion_reglas');
smapi.get('/fabricacion/productos', NuevoSistema, FabricacionReglasController.productos);
smapi.get('/fabricacion/sistemas', NuevoSistema, FabricacionReglasController.sistemas);
smapi.post('/fabricacion/sistemas', NuevoSistema, FabricacionReglasController.sistema_add);
/* sqlCajonZip/07: código y descripción del producto por defecto del juego */
smapi.post('/fabricacion/sistemas/defecto', NuevoSistema, FabricacionReglasController.sistema_defecto);
smapi.post('/fabricacion/sistemas/delete', NuevoSistema, FabricacionReglasController.sistema_delete);
smapi.get('/fabricacion/clientes', NuevoSistema, FabricacionReglasController.clientes);
smapi.get('/fabricacion/articulos', NuevoSistema, FabricacionReglasController.articulos);
smapi.get('/fabricacion/reglas', NuevoSistema, FabricacionReglasController.reglas);
smapi.post('/fabricacion/reglas', NuevoSistema, FabricacionReglasController.regla_add);
smapi.post('/fabricacion/reglas/update', NuevoSistema, FabricacionReglasController.regla_update);
smapi.post('/fabricacion/reglas/save', NuevoSistema, FabricacionReglasController.regla_save);
smapi.post('/fabricacion/reglas/delete', NuevoSistema, FabricacionReglasController.regla_delete);
smapi.post('/fabricacion/reglas/copiar', NuevoSistema, FabricacionReglasController.regla_copiar);
smapi.get('/fabricacion/parametros', NuevoSistema, FabricacionReglasController.parametros);
smapi.get('/fabricacion/parametros/valores', NuevoSistema, FabricacionReglasController.parametros_valores);
smapi.get('/fabricacion/columnas', NuevoSistema, FabricacionReglasController.columnas);
smapi.post('/fabricacion/parametros', NuevoSistema, FabricacionReglasController.parametro_edit);
smapi.post('/fabricacion/parametros/delete', NuevoSistema, FabricacionReglasController.parametro_delete);
smapi.post('/fabricacion/simular', NuevoSistema, FabricacionReglasController.simular);
smapi.get('/fabricacion/busquedas', NuevoSistema, FabricacionReglasController.busquedas);
smapi.get('/fabricacion/tablas', NuevoSistema, FabricacionReglasController.tablas);
smapi.get('/fabricacion/tablas/valores', NuevoSistema, FabricacionReglasController.tabla_valores);
smapi.post('/fabricacion/tablas', NuevoSistema, FabricacionReglasController.tabla_guardar);
smapi.post('/fabricacion/tablas/delete', NuevoSistema, FabricacionReglasController.tabla_delete);

/* Modelo nuevo de accionamientos (SOL_ACC_*). Las rutas de relaciones van antes que las de catálogo */
var AccionamientosNuevoController = require('../controllers/sm/accionamientos_nuevo');
/* Tejidos disponibles por sistema (script 36): antes de /acc/:catalogo para que no la tape */
smapi.get('/acc/tejidos/:sistema', NuevoSistema, AccionamientosNuevoController.tejidos);
smapi.post('/acc/tejidos/:sistema', NuevoSistema, AccionamientosNuevoController.tejidos_guardar);
smapi.post('/acc/tejidos/:sistema/copiar', NuevoSistema, AccionamientosNuevoController.tejidos_copiar);
/* Tejidos del Solar Mini (sqlSolarMini/01): una sola lista, sin sistema; se puede copiar de un sistema del enrollable */
smapi.get('/acc/mini/tejidos', NuevoSistema, AccionamientosNuevoController.mini_tejidos);
smapi.post('/acc/mini/tejidos', NuevoSistema, AccionamientosNuevoController.mini_tejidos_guardar);
smapi.post('/acc/mini/tejidos/copiar', NuevoSistema, AccionamientosNuevoController.mini_tejidos_copiar);
/* Tejidos del Cajón ZIP (sqlCajonZip/01): una sola lista para todos los modelos de cajón, como el Solar Mini */
smapi.get('/acc/zip/tejidos', NuevoSistema, AccionamientosNuevoController.zip_tejidos);
smapi.post('/acc/zip/tejidos', NuevoSistema, AccionamientosNuevoController.zip_tejidos_guardar);
smapi.post('/acc/zip/tejidos/copiar', NuevoSistema, AccionamientosNuevoController.zip_tejidos_copiar);
/* Tejidos del panel japonés (sqlPanelJapones/01): una sola lista */
smapi.get('/acc/pj/tejidos', NuevoSistema, AccionamientosNuevoController.pj_tejidos);
smapi.post('/acc/pj/tejidos', NuevoSistema, AccionamientosNuevoController.pj_tejidos_guardar);
smapi.post('/acc/pj/tejidos/copiar', NuevoSistema, AccionamientosNuevoController.pj_tejidos_copiar);
/* HoneyComb nueva (sql/sqlHoney/31) */
smapi.get('/acc/hc/tejidos', NuevoSistema, AccionamientosNuevoController.hc_tejidos);
smapi.post('/acc/hc/tejidos', NuevoSistema, AccionamientosNuevoController.hc_tejidos_guardar);
smapi.post('/acc/hc/tejidos/copiar', NuevoSistema, AccionamientosNuevoController.hc_tejidos_copiar);
/* Tarifa del solo riel del panel japonés (sqlPanelJapones/03) */
smapi.get('/acc/pj/tarifa_riel', NuevoSistema, AccionamientosNuevoController.pj_tarifa_riel);
smapi.post('/acc/pj/tarifa_riel', NuevoSistema, AccionamientosNuevoController.pj_tarifa_riel_guardar);
/* Tejidos del Vertical (sqlVertical/01): una lista por tipo de vertical; se puede copiar de otro tipo */
smapi.get('/acc/ver/tejidos/:tipo', NuevoSistema, AccionamientosNuevoController.ver_tejidos);
smapi.post('/acc/ver/tejidos/:tipo', NuevoSistema, AccionamientosNuevoController.ver_tejidos_guardar);
smapi.post('/acc/ver/tejidos/:tipo/copiar', NuevoSistema, AccionamientosNuevoController.ver_tejidos_copiar);
/* Impresión digital: importe fijo por producto (sqlImpresion/01) */
smapi.get('/acc/impresion/:producto', NuevoSistema, AccionamientosNuevoController.impresion);
smapi.post('/acc/impresion/:producto', NuevoSistema, AccionamientosNuevoController.impresion_guardar);
/* Tarifa base del Vertical: tipo + ancho de lama + tejido (sqlVertical/10) */
smapi.get('/acc/ver/tarifa/:tipo', NuevoSistema, AccionamientosNuevoController.ver_tarifa);
smapi.post('/acc/ver/tarifa/:tipo/mecanismo', NuevoSistema, AccionamientosNuevoController.ver_tarifa_mecanismo);
smapi.post('/acc/ver/tarifa/:tipo/tejido', NuevoSistema, AccionamientosNuevoController.ver_tarifa_tejido);
smapi.post('/acc/ver/tarifa/:tipo/copiar', NuevoSistema, AccionamientosNuevoController.ver_tarifa_copiar);
smapi.get('/acc/rel/:relacion/:id', NuevoSistema, AccionamientosNuevoController.relacion);
smapi.post('/acc/rel/:relacion/:id', NuevoSistema, AccionamientosNuevoController.relacion_guardar);
smapi.get('/acc/matriz/motores', NuevoSistema, AccionamientosNuevoController.matriz_motores);
smapi.post('/acc/matriz/motores', NuevoSistema, AccionamientosNuevoController.matriz_motores_guardar);
smapi.get('/acc/suplementos', NuevoSistema, AccionamientosNuevoController.suplementos_resumen);
smapi.get('/acc/clientes', NuevoSistema, AccionamientosNuevoController.clientes);
smapi.get('/acc/sup/:catalogo/:id', NuevoSistema, AccionamientosNuevoController.suplementos);
smapi.post('/acc/sup/:catalogo/:id', NuevoSistema, AccionamientosNuevoController.suplementos_guardar);
smapi.post('/acc/sup/:catalogo/:id/fijo', NuevoSistema, AccionamientosNuevoController.suplemento_fijo);
/* Solo la lista de sistemas queda abierta a cualquier usuario con sesión: la usa tarifas-simulate */
smapi.get('/acc/sistemas', Auth.ensureAuth, function (req, res) {
    req.params.catalogo = 'sistemas';
    AccionamientosNuevoController.lista(req, res);
});
/* Ídem los modelos de cajón del Cajón ZIP (sqlCajonZip/03): el generador de tarifas les asigna su tarifa */
smapi.get('/acc/zip_modelos', Auth.ensureAuth, function (req, res) {
    req.params.catalogo = 'zip_modelos_cajon';
    AccionamientosNuevoController.lista(req, res);
});
smapi.get('/acc/:catalogo', NuevoSistema, AccionamientosNuevoController.lista);
smapi.post('/acc/:catalogo', NuevoSistema, AccionamientosNuevoController.guardar);
smapi.post('/acc/:catalogo/visible', NuevoSistema, AccionamientosNuevoController.visible);
smapi.post('/acc/:catalogo/orden', NuevoSistema, AccionamientosNuevoController.orden);
smapi.post('/acc/:catalogo/delete', NuevoSistema, AccionamientosNuevoController.borrar);
/* Copia los registros de un padre a otro (listas del Vertical: de un tipo de vertical a otro) */
smapi.post('/acc/:catalogo/copiar', NuevoSistema, AccionamientosNuevoController.copiar);
/* Colores RAL desde el Excel (hex y tipo): vista previa o aplicar (sqlColoresRal) */
smapi.post('/acc/:catalogo/importar-ral', NuevoSistema, AccionamientosNuevoController.importar_ral);

/* Perfil de configurador del cliente: productos, motor, nombres, documentos y parámetros (sqlPerfiles 01-08) */
var CfgPerfilController = require('../controllers/sm/cfg_perfil');
smapi.get('/cfg/perfil/:cliente', CfgPerfilController.perfil);
/* Pantalla Productos -> Perfiles (solo "Nuevo sistema"); cada cambio queda en CFG_AUDITORIA */
smapi.get('/cfg/admin/perfiles', NuevoSistema, CfgPerfilController.admin_perfiles);
smapi.get('/cfg/admin/clientes', NuevoSistema, CfgPerfilController.admin_clientes);
smapi.get('/cfg/admin/perfil/:id', NuevoSistema, CfgPerfilController.admin_perfil);
smapi.get('/cfg/admin/perfil/:id/vista', NuevoSistema, CfgPerfilController.admin_vista);
smapi.post('/cfg/admin/perfil', NuevoSistema, CfgPerfilController.admin_guardar_perfil);
smapi.post('/cfg/admin/perfil/:id/duplicar', NuevoSistema, CfgPerfilController.admin_duplicar);
smapi.post('/cfg/admin/cliente_perfil', NuevoSistema, CfgPerfilController.admin_cliente_perfil);
smapi.post('/cfg/admin/perfil/:id/producto', NuevoSistema, CfgPerfilController.admin_producto);
smapi.post('/cfg/admin/perfil/:id/documento', NuevoSistema, CfgPerfilController.admin_documento);
smapi.post('/cfg/admin/perfil/:id/documento/:doc/borrar', NuevoSistema, CfgPerfilController.admin_borrar_documento);
smapi.post('/cfg/admin/perfil/:id/parametro', NuevoSistema, CfgPerfilController.admin_parametro);
/* Fase 2: surtido de cada perfil (opciones y tejidos visibles, nombres, mín/máx) y códigos de cliente (sqlPerfiles 10-14) */
smapi.get('/cfg/admin/perfil/:id/opciones/:catalogo', NuevoSistema, CfgPerfilController.admin_opciones);
smapi.post('/cfg/admin/perfil/:id/opciones/:catalogo', NuevoSistema, CfgPerfilController.admin_guardar_opciones);
smapi.post('/cfg/admin/perfil/:id/opciones/:catalogo/todo', NuevoSistema, CfgPerfilController.admin_opciones_todo);
smapi.get('/cfg/admin/perfil/:id/tejidos/:producto', NuevoSistema, CfgPerfilController.admin_tejidos);
smapi.post('/cfg/admin/perfil/:id/tejidos/:producto', NuevoSistema, CfgPerfilController.admin_guardar_tejidos);
smapi.post('/cfg/admin/perfil/:id/tejidos/:producto/todo', NuevoSistema, CfgPerfilController.admin_tejidos_todo);
/* sqlAccionamientos/42: medidas del enrollable por sistema, copiadas de otro perfil y/o sistema */
smapi.post('/cfg/admin/perfil/:id/tejidos/ENR/copiar_medidas', NuevoSistema, CfgPerfilController.admin_copiar_medidas);
smapi.post('/cfg/admin/perfil/:id/copiar_surtido', NuevoSistema, CfgPerfilController.admin_copiar_surtido);
smapi.get('/cfg/admin/perfil/:id/avisos', NuevoSistema, CfgPerfilController.admin_avisos);
smapi.get('/cfg/admin/cliente/:cliente/codigos', NuevoSistema, CfgPerfilController.admin_codigos);
/* "Pedir como cliente": clientes y tiendas para los internos (el permiso lo comprueba la pantalla) y la marca por cliente */
smapi.get('/cfg/como/clientes', Auth.ensureAuth, CfgPerfilController.como_clientes);
smapi.get('/cfg/como/tiendas/:cliente', Auth.ensureAuth, CfgPerfilController.como_tiendas);
smapi.post('/cfg/admin/cliente_pedir_como', NuevoSistema, CfgPerfilController.admin_cliente_pedir_como);
smapi.post('/cfg/admin/cliente/:cliente/codigos', NuevoSistema, CfgPerfilController.admin_guardar_codigos);

/* Configurador nuevo de accionamientos (clientes con el interruptor SOL_ACC_CLIENTE; Leroy no pasa por aquí) */
var AccConfiguradorController = require('../controllers/sm/acc_configurador');
smapi.get('/acc_cfg/activo/:cliente', Auth.ensureAuth, AccConfiguradorController.activo);
smapi.get('/acc_cfg/opciones/:cliente', Auth.ensureAuth, AccConfiguradorController.opciones);
smapi.post('/acc_cfg/precio/:cliente', Auth.ensureAuth, AccConfiguradorController.precio);
smapi.post('/acc_cfg/pedido/:cliente/:ref', Auth.ensureAuth, AccConfiguradorController.pedido);
smapi.post('/acc_cfg/presupuesto/:cliente/:ref', Auth.ensureAuth, AccConfiguradorController.presupuesto);
smapi.post('/acc_cfg/presupuesto_a_pedido/:id', Auth.ensureAuth, AccConfiguradorController.presupuesto_a_pedido);
/* Solar Mini con el configurador nuevo (sqlSolarMini 01-05); el pedido y el presupuesto son los de arriba */
smapi.get('/acc_cfg/mini/activo/:cliente', Auth.ensureAuth, AccConfiguradorController.mini_activo);
smapi.get('/acc_cfg/mini/opciones/:cliente', Auth.ensureAuth, AccConfiguradorController.mini_opciones);
smapi.post('/acc_cfg/mini/precio/:cliente', Auth.ensureAuth, AccConfiguradorController.mini_precio);
/* Cajón ZIP (sqlCajonZip; interruptor propio SOL_ACC_ZIP_CLIENTE): el alta va por /acc_cfg/pedido y /acc_cfg/presupuesto */
smapi.get('/acc_cfg/zip/activo/:cliente', Auth.ensureAuth, AccConfiguradorController.zip_activo);
smapi.get('/acc_cfg/zip/opciones/:cliente', Auth.ensureAuth, AccConfiguradorController.zip_opciones);
smapi.post('/acc_cfg/zip/precio/:cliente', Auth.ensureAuth, AccConfiguradorController.zip_precio);
/* Vertical (sqlVertical; interruptor propio SOL_ACC_VER_CLIENTE): el alta va por /acc_cfg/pedido y /acc_cfg/presupuesto */
smapi.get('/acc_cfg/ver/activo/:cliente', Auth.ensureAuth, AccConfiguradorController.ver_activo);
smapi.get('/acc_cfg/ver/opciones/:cliente', Auth.ensureAuth, AccConfiguradorController.ver_opciones);
smapi.post('/acc_cfg/ver/precio/:cliente', Auth.ensureAuth, AccConfiguradorController.ver_precio);
/* Panel japonés (sqlPanelJapones; interruptor propio SOL_ACC_PJ_CLIENTE): el alta va por /acc_cfg/pedido y /acc_cfg/presupuesto */
smapi.get('/acc_cfg/pj/activo/:cliente', Auth.ensureAuth, AccConfiguradorController.pj_activo);
smapi.get('/acc_cfg/pj/opciones/:cliente', Auth.ensureAuth, AccConfiguradorController.pj_opciones);
smapi.post('/acc_cfg/pj/precio/:cliente', Auth.ensureAuth, AccConfiguradorController.pj_precio);
/* HoneyComb (sql/sqlHoney/21; interruptor SOL_ACC_HC_CLIENTE): el alta va por /acc_cfg/pedido y /acc_cfg/presupuesto */
smapi.get('/acc_cfg/hc/activo/:cliente', Auth.ensureAuth, AccConfiguradorController.hc_activo);
smapi.get('/acc_cfg/hc/opciones/:cliente', Auth.ensureAuth, AccConfiguradorController.hc_opciones);
smapi.post('/acc_cfg/hc/precio/:cliente', Auth.ensureAuth, AccConfiguradorController.hc_precio);
smapi.get('/honeycomb/obtener_precio_lote', Auth.ensureAuth, HoneyCombController.honeycomb_obtener_precio_lote);
smapi.get('/honeycomb/obtener_tarifa_tipotejido', Auth.ensureAuth, HoneyCombController.honeycomb_obtener_tarifa_tipotejido);
smapi.post('/honeycomb/actualizar_tarifa_tipotejido', Auth.ensureAuth, HoneyCombController.honeycomb_actualizar_tarifa_tipotejido);
smapi.get('/honeycomb/snapshot', Auth.ensureAuth, HoneyCombController.honeycomb_snapshot);
smapi.get('/honeycomb/historial', Auth.ensureAuth, HoneyCombController.honeycomb_historial);
smapi.get('/honeycomb/historial_restaurar', Auth.ensureAuth, HoneyCombController.honeycomb_historial_restaurar);

/* Impresión HoneyComb en PDF (Puppeteer). doc = pedido | presupuesto; el resto de productos sigue con Crystal */
var ImpresionHoneyCombController = require('../controllers/sm/impresion_honeycomb');
smapi.get('/honeycomb/impresion/info/:doc/:id', Auth.ensureAuth, ImpresionHoneyCombController.impresion_honeycomb_info);
smapi.get('/honeycomb/impresion/pdf/:doc/:id', Auth.ensureAuth, ImpresionHoneyCombController.impresion_honeycomb_pdf);

// Impresión PDF de enrollable + HoneyComb en un único documento (Puppeteer)
var ImpresionDocumentoController = require('../controllers/sm/impresion/documento');
smapi.get('/impresion/info/:doc/:id', Auth.ensureAuth, ImpresionDocumentoController.impresion_documento_info);
smapi.get('/impresion/pdf/:doc/:id', Auth.ensureAuth, ImpresionDocumentoController.impresion_documento_pdf);

smapi.get('/honeycomb_tipostejido', HoneyCombController.honeycomb_tipostejido);
smapi.get('/honeycomb_colorestejido/:tipotejido', HoneyCombController.honeycomb_colorestejido);
smapi.get('/honeycomb_coloresperfil', HoneyCombController.honeycomb_coloresperfil);
smapi.get('/honeycomb_tiposaccionamiento', HoneyCombController.honeycomb_tiposaccionamiento);


// Gestión de imágenes
smapi.get('/honeycomb_obtener_imagen/:tipo/:id', HoneyCombController.honeycomb_obtener_imagen);
smapi.post('/honeycomb_upload_image/:tipo/:id', md_upload_images, HoneyCombController.honeycomb_upload_image);
smapi.post('/honeycomb_upload_image_base64/:tipo/:id', Auth.ensureAuth, HoneyCombController.honeycomb_upload_image_base64);
smapi.get('/honeycomb_list_images', HoneyCombController.honeycomb_list_images);

// Rutas CRUD - Tipos de Tejido
smapi.post('/honeycomb_tipotejido_insert', Auth.ensureAuth, HoneyCombController.honeycomb_tipotejido_insert);
smapi.post('/honeycomb_tipotejido_update', Auth.ensureAuth, HoneyCombController.honeycomb_tipotejido_update);
smapi.delete('/honeycomb_tipotejido_delete/:id', Auth.ensureAuth, HoneyCombController.honeycomb_tipotejido_delete);

// Rutas CRUD - Colores de Tejido
smapi.get('/honeycomb_colortejido_getall', HoneyCombController.honeycomb_colortejido_getall);
smapi.get('/honeycomb_tejidos_maestro', Auth.ensureAuth, HoneyCombController.honeycomb_tejidos_maestro);
smapi.get('/honeycomb_articulos_buscar', Auth.ensureAuth, HoneyCombController.honeycomb_articulos_buscar);
smapi.get('/honeycomb_articulos_existen', Auth.ensureAuth, HoneyCombController.honeycomb_articulos_existen);
smapi.post('/honeycomb_colortejido_insert', Auth.ensureAuth, HoneyCombController.honeycomb_colortejido_insert);
smapi.post('/honeycomb_colortejido_update', Auth.ensureAuth, HoneyCombController.honeycomb_colortejido_update);
smapi.delete('/honeycomb_colortejido_delete/:id', Auth.ensureAuth, HoneyCombController.honeycomb_colortejido_delete);

// Rutas CRUD - Colores de Perfil
smapi.post('/honeycomb_colorperfil_insert', Auth.ensureAuth, HoneyCombController.honeycomb_colorperfil_insert);
smapi.post('/honeycomb_colorperfil_update', Auth.ensureAuth, HoneyCombController.honeycomb_colorperfil_update);
smapi.delete('/honeycomb_colorperfil_delete/:id', Auth.ensureAuth, HoneyCombController.honeycomb_colorperfil_delete);

// Rutas CRUD - Tipos de Accionamiento
smapi.post('/honeycomb_tipoaccionamiento_insert', Auth.ensureAuth, HoneyCombController.honeycomb_tipoaccionamiento_insert);
smapi.post('/honeycomb_tipoaccionamiento_update', Auth.ensureAuth, HoneyCombController.honeycomb_tipoaccionamiento_update);
smapi.delete('/honeycomb_tipoaccionamiento_delete/:id', Auth.ensureAuth, HoneyCombController.honeycomb_tipoaccionamiento_delete);


// Rutas Import/Export
smapi.post('/honeycomb_import_excel', Auth.ensureAuth, HoneyCombController.honeycomb_import_excel);
smapi.get('/honeycomb_export_excel', HoneyCombController.honeycomb_export_excel);

// Rutas Tarifas
smapi.get('/honeycomb_tarifas_get', HoneyCombController.honeycomb_tarifas_get);
smapi.post('/honeycomb_tarifa_update', Auth.ensureAuth, HoneyCombController.honeycomb_tarifa_update);
smapi.post('/honeycomb_tarifas_update', Auth.ensureAuth, HoneyCombController.honeycomb_tarifas_update);

  // Tipos artículo
  smapi.get('/honeycomb_tipo_articulo',           HoneyCombController.getTiposArticulo);
  smapi.post('/honeycomb_tipo_articulo',           Auth.ensureAuth, HoneyCombController.saveTipoArticulo);
  smapi.put('/honeycomb_tipo_articulo/:id',        Auth.ensureAuth, HoneyCombController.updateTipoArticulo);
  smapi.delete('/honeycomb_tipo_articulo/:id',     Auth.ensureAuth, HoneyCombController.deleteTipoArticulo);

  // Atributos
  smapi.get('/honeycomb_tipo_atributo/:idTipo',    HoneyCombController.getAtributosByTipo);
  smapi.post('/honeycomb_tipo_atributo',           Auth.ensureAuth, HoneyCombController.saveTipoAtributo);
  smapi.put('/honeycomb_tipo_atributo/:id',        Auth.ensureAuth, HoneyCombController.updateTipoAtributo);
  smapi.delete('/honeycomb_tipo_atributo/:id',     Auth.ensureAuth, HoneyCombController.deleteTipoAtributo);

  // Artículos
  smapi.get('/honeycomb_articulos',                HoneyCombController.getArticulos);
  smapi.post('/honeycomb_articulos/asignar_tipo',  Auth.ensureAuth, HoneyCombController.asignarTipoArticulo);
  smapi.post('/honeycomb_articulos/asignar_tipo_masivo', Auth.ensureAuth, HoneyCombController.asignarTipoMasivo);

  // Valores
  smapi.get('/honeycomb_articulos/:idArticuloERP/valores',  HoneyCombController.getValoresArticulo);
  smapi.post('/honeycomb_articulos/:idArticuloERP/valores', Auth.ensureAuth, HoneyCombController.saveValoresArticulo);

  // FK dinámico
  smapi.get('/honeycomb_fk_options',               HoneyCombController.getFKOptions);
  smapi.get('/honeycomb_tablas_fk',          HoneyCombController.getTablasFK);
  smapi.post('/honeycomb_tablas_fk',         Auth.ensureAuth, HoneyCombController.saveTablaFK);
  smapi.put('/honeycomb_tablas_fk/:id',      Auth.ensureAuth, HoneyCombController.updateTablaFK);
  smapi.delete('/honeycomb_tablas_fk/:id',   Auth.ensureAuth, HoneyCombController.deleteTablaFK);


module.exports = smapi;