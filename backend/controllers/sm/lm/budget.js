'use strict'

var sql = require('mssql');
/* Quién da de alta el documento (sqlPerfiles/15) */
var HechoPor = require('../../../services/hecho_por');
var fs = require('fs');
var path = require('path');
 
var idPedido = -1;

function ExecuteSQL(query,res)
{
  	new sql.Request().query(query, (err2,result) => {

      if (err2 == null)
      {
        	res.status(200).send(result.recordset);
      }
      else
      {
        	res.status(500).send({ message : err2 });	
      }
  });
}
 
function Check(value,defValue)
{
    return (value == null) ? defValue : value;
}
 
function Add_Tipo_1(idrow,values){
 
    var id                = 0
   
    var instrucciones     =  Check(values.instrucciones,-1);
    var ancho             =  Check(values.ancho,-1);
    var alto              =  Check(values.alto,-1);
    var cantidad          =  Check(values.cantidad,-1);
    var acc_tipo_id       =  Check(values.acc_tipo_id,-1);
    var acc_tipo_text     =  Check(values.acc_tipo_text,-1);
    var acc_marca_id      =  Check(values.acc_marca_id,-1);
    var acc_marca_text    =  Check(values.acc_marca_text,-1);
    var acc_tubo_id       =  Check(values.acc_tubo_id,-1);
    var acc_tubo_text     =  Check(values.acc_tubo_text,-1);
    var acc_modelo_id     =  Check(values.acc_modelo_id,-1);
    var acc_modelo_text   =  Check(values.acc_modelo_text,-1);
    var acc_posicion_id   =  Check(values.acc_posicion_id,-1);
    var acc_posicion_text =  Check(values.acc_posicion_text,-1);
    var sop_tipo_id       =  Check(values.sop_tipo_id,-1);
    var sop_tipo_text     =  Check(values.sop_tipo_text,-1);
    var sop_color_id      =  Check(values.sop_color_id,-1);
    var sop_color_text    =  Check(values.sop_color_text,-1);
    var tej_tipo_id       =  Check(values.tej_tipo_id,-1);
    var tej_tipo_text     =  Check(values.tej_tipo_text,-1);
    var tej_color_id      =  Check(values.tej_color_id,-1);
    var tej_color_text    =  Check(values.tej_color_text,-1);
    var tej_salida_id     =  Check(values.tej_salida_id ,-1);
    var tej_salida_text   =  Check(values.tej_salida_text,-1);
    var con_tipo_id       =  Check(values.con_tipo_id,-1);
    var con_tipo_text     =  Check(values.con_tipo_text,-1);
    var tap_tipo_id       =  Check(values.tap_tipo_id,-1);
    var tap_tipo_text     =  Check(values.tap_tipo_text,-1);
    var tap_color_id      =  Check(values.tap_color_id,-1);
    var tap_color_text    =  Check(values.tap_color_text,-1);

    var cad_altura_id     =  Check(values.cad_altura_id,-1);
    var cad_altura_text   =  Check(values.cad_altura_text,-1);
    var cad_color_id      =  Check(values.cad_color_id,-1);
    var cad_color_text    =  Check(values.cad_color_text,-1);
    var cad_Altura        =  Check(values.cad_Altura,-1);

    var cad_Tipo          =  Check(values.cad_Tipo,-1);
    var con_color_id      =  Check(values.con_color_id,-1);
    var con_color_text    =  Check(values.con_color_id,-1);
    var impresion         =  Check(values.impresion,-1);
    var impresion_imagen  =  Check(values.impresion_imagen,-1);
    var mando_id          =  Check(values.mando_id,-1);
    var mando_text        =  Check(values.mando_text,-1);
    var codeCentro        =  Check(values.codeCentro,-1);
    var Estancia_ID    =  Check(values.estancia_id, -1);
    var Estancia    =  Check(values.estancia_obs, -1);
    var idcajon             =  Check(values.Tipo1_Cajon,-1);
    var idguia             =  Check(values.Tipo1_Guia,-1);
    var cargador          = Check(values.Tipo1_Cargador, -1);
    var smart_home        = Check(values.Tipo1_SmartHome, -1);

    var FechaEntrega      =  Check(values.precios.T1_Fecha_Entrega);

    var T1_Cantidad		  			=  Check(values.precios.T1_Cantidad);
	var T1_Tejido       			=  Check(values.precios.T1_Tejido);
	var T1_Tejido_C1	  			=  Check(values.precios.T1_Tejido_C1);
	var T1_Inc_CadenaMetalica 		=  Check(values.precios.T1_Inc_CadenaMetalica);
	var T1_Inc_CadenaMetalica_C1 	=  Check(values.precios.T1_Inc_CadenaMetalica_C1);
	var T1_Inc_Contrapeso 			=  Check(values.precios.T1_Inc_Contrapeso);
	var T1_Inc_Contrapeso_C1 		=  Check(values.precios.T1_Inc_Contrapeso_C1);
	var T1_Inc_Mando 				=  Check(values.precios.T1_Inc_Mando);
	var T1_Inc_Mando_C1 			=  Check(values.precios.T1_Inc_Mando_C1);
	var T1_Inc_Impresion 			=  Check(values.precios.T1_Inc_Impresion);
	var T1_Inc_Impresion_C1			=  Check(values.precios.T1_Inc_Impresion_C1);
	var T1_PVP 						=  Check(values.precios.T1_PVP);
	var T1_PVP_C1					=  Check(values.precios.T1_PVP_C1);
	var T1_Fecha_Entrega 			=  Check(values.precios.T1_Fecha_Entrega);
	var T1_Transporte				=  Check(values.precios.T1_Transporte);
	var T1_Inc_Cargador				=  Check(values.precios.T1_Inc_Cargador);
	var T1_Inc_Cargador_C1			=  Check(values.precios.T1_Inc_Cargador_C1);
	var T1_Inc_SmartHome = Check(values.precios.T1_Inc_SmartHome, '');
	var T1_Inc_SmartHome_C1 = Check(values.precios.T1_Inc_SmartHome_C1, '');

         
    var request = new sql.Request();
     request.input('id',sql.Int,id);   
     request.input('idrow',sql.Int,idrow);
     request.input('ancho',sql.Decimal(12,2),ancho);
     request.input('alto',sql.Decimal(12,2),alto);
     request.input('cantidad',sql.Int,cantidad);
     request.input('acc_tipo_id',sql.Int,acc_tipo_id);
     request.input('acc_tipo_text',sql.VarChar(250),acc_tipo_text);
     request.input('acc_marca_id',sql.Int,acc_marca_id);
     request.input('acc_marca_text',sql.VarChar(250),acc_marca_text);
     request.input('acc_tubo_id',sql.Int,acc_tubo_id);
     request.input('acc_tubo_text',sql.VarChar(250),acc_tubo_text);
     request.input('acc_modelo_id',sql.Int,acc_modelo_id);
     request.input('acc_modelo_text',sql.VarChar(250),acc_modelo_text);
     request.input('acc_posicion_id',sql.Int,acc_posicion_id);
     request.input('acc_posicion_text',sql.VarChar(250),acc_posicion_text);
     request.input('sop_tipo_id',sql.Int,sop_tipo_id);
     request.input('sop_tipo_text',sql.VarChar(250),sop_tipo_text);
     request.input('sop_color_id',sql.Int,sop_color_id);
     request.input('sop_color_text',sql.VarChar(250),sop_color_text);
     request.input('tej_tipo_id',sql.Int,tej_tipo_id);
     request.input('tej_tipo_text',sql.VarChar(250),tej_tipo_text);
     request.input('tej_color_id',sql.Int,tej_color_id);
     request.input('tej_color_text',sql.VarChar(250),tej_color_text);
     request.input('tej_salida_id',sql.Int,tej_salida_id);
     request.input('tej_salida_text',sql.VarChar(250),tej_salida_text);
     request.input('con_tipo_id',sql.Int,con_tipo_id);
     request.input('con_tipo_text',sql.VarChar(250),con_tipo_text);
     request.input('tap_tipo_id',sql.Int,tap_tipo_id);
     request.input('tap_tipo_text',sql.VarChar(250),tap_tipo_text);
     request.input('tap_color_id',sql.Int,tap_color_id);
     request.input('tap_color_text',sql.VarChar(250),tap_color_text);
     request.input('cad_altura_id',sql.Int,cad_altura_id);
     request.input('cad_altura_text',sql.VarChar(250),cad_altura_text);
     request.input('cad_color_id',sql.Int,cad_color_id);
     request.input('cad_color_text',sql.VarChar(250),cad_color_text);
     request.input('cad_Altura',sql.VarChar(250),cad_Altura);
     request.input('cad_Tipo',sql.VarChar(250),cad_Tipo);
     request.input('con_color_id',sql.Int,con_color_id);
     request.input('con_color_text',sql.VarChar(250),con_color_text);
     if (impresion == true) 
      request.input('impresion',sql.Int,1);
     else
      request.input('impresion',sql.Int,0);
 
     request.input('impresion_imagen',sql.VarChar(250),impresion_imagen);
     request.input('mando_id',sql.Int,mando_id);
     request.input('mando_text',sql.VarChar(250),mando_text);
     request.input('instrucciones',sql.VarChar(250),instrucciones);
     request.input('centro',sql.Int,codeCentro);
     request.input('strFechaEntrega',sql.VarChar(10),FechaEntrega);

     request.input('T1_Cantidad',sql.VarChar(25),T1_Cantidad);
	 request.input('T1_Tejido',sql.VarChar(25),T1_Tejido);
	 request.input('T1_Tejido_C1',sql.VarChar(25),T1_Tejido_C1);
	 request.input('T1_Inc_CadenaMetalica',sql.VarChar(25),T1_Inc_CadenaMetalica);
	 request.input('T1_Inc_CadenaMetalica_C1',sql.VarChar(25),T1_Inc_CadenaMetalica_C1);
	 request.input('T1_Inc_Contrapeso',sql.VarChar(25),T1_Inc_Contrapeso);
	 request.input('T1_Inc_Contrapeso_C1',sql.VarChar(25),T1_Inc_Contrapeso_C1);
	 request.input('T1_Inc_Mando',sql.VarChar(25),T1_Inc_Mando);
	 request.input('T1_Inc_Mando_C1',sql.VarChar(25),T1_Inc_Mando_C1);
	 request.input('T1_Inc_Impresion',sql.VarChar(25),T1_Inc_Impresion);
	 request.input('T1_Inc_Impresion_C1',sql.VarChar(25),T1_Inc_Impresion_C1);
	 request.input('T1_PVP',sql.VarChar(25),T1_PVP);
	 request.input('T1_PVP_C1',sql.VarChar(25),T1_PVP_C1);
	 request.input('T1_Fecha_Entrega',sql.VarChar(25),T1_Fecha_Entrega);
	 request.input('T1_Transporte',sql.VarChar(25),T1_Transporte);
     request.input('Estancia_ID',sql.Int,Estancia_ID);
  request.input('Estancia',sql.VarChar(250),Estancia);
  request.input('idcajon',sql.Int,idcajon);
   request.input('idguia',sql.Int,idguia);
   request.input('cargador',sql.Int,cargador);
   request.input('T1_Inc_Cargador',sql.VarChar(25),T1_Inc_Cargador);
   request.input('T1_Inc_Cargador_C1',sql.VarChar(25),T1_Inc_Cargador_C1);
   request.input('smart_home',sql.Int,smart_home);
   request.input('T1_Inc_SmartHome',sql.VarChar(25),T1_Inc_SmartHome);
   request.input('T1_Inc_SmartHome_C1',sql.VarChar(25),T1_Inc_SmartHome_C1);
     // Devuelve una promesa que se resuelve al terminar el alta de la línea (los errores solo se registran)
  return new Promise(function (resolve) {
  request.execute('sp_sol_presupuestos_cola_tipo_1_add',
        function(err, recordsets, returnValue) {
 
            if (err){
                console.log(err);
            }
           resolve();
       });
  });
     
}
 
function Add_Tipo_2(idrow,values){
 
 
    var id                = 0
  
    var PJ_TipoJapones     = -1;
    var PJ_Ancho_1         = -1;
    var PJ_Alto_1          = -1;
    var PJ_Cantidad_1      = -1;
    var PJ_Contrapeso_1    = -1;
    var pj_tejidos_id      = -1;
    var pj_tejidos_text    = '';
    var pj_tejidosC_id     = -1;
    var pj_tejidosC_text   = '';
    var PJ_Ancho_2         = -1;
    var PJ_NumeroVias_2    = -1;
    var PJ_PosicionMando_2 = -1;
    var PJ_TipoRecogida_2  = '';
    var PJ_ColorRiel_2     = -1;
    var PJ_TipoSoporte_2   = -1;
    var PJ_Impresion       = 0;
    var PJ_ID_Imagen       = '';
    var PJ_Estancia        = -1;
    var PJ_Estancia_Obs    = '';
    var PJ_NumeroPortatelas = 0;
    var PJ_NumeroLamas      = 0;
    var PJ_AnchoLama        = 0;
    var PJ_AltoLamaTerminada = 0;
 
 
        PJ_TipoJapones    = values.PJ_TipoJapones;
        PJ_Ancho_1        = values.PJ_Ancho_1;
        PJ_Alto_1         = values.PJ_Alto_1;
        PJ_Cantidad_1     = values.PJ_Cantidad_1;
        PJ_Contrapeso_1   = values.PJ_Contrapeso_1;
        pj_tejidos_id     = values.PJ_tejidos_id;
        pj_tejidos_text   = values.PJ_tejidos_text;
        pj_tejidosC_id    = values.PJ_tejidosC_id;
        pj_tejidosC_text  = values.PJ_tejidosC_text;
        PJ_Ancho_2        = values.PJ_Ancho_2;
        PJ_NumeroVias_2     = values.PJ_NumeroVias_2;
        PJ_PosicionMando_2  = values.PJ_PosicionMando_2;
        PJ_TipoRecogida_2   = values.PJ_TipoRecogida_2;

        PJ_ColorRiel_2      = values.PJ_ColorRiel_2;
        PJ_TipoSoporte_2    = values.PJ_TipoSoporte_2;
        PJ_Estancia         = values.PJ_Estancia,
        PJ_Estancia_Obs     = values.PJ_Estancia_Obs,
        PJ_NumeroPortatelas = values.PJ_NumeroPortatelas;
        PJ_NumeroLamas      = values.PJ_NumeroLamas;
        PJ_AnchoLama        = values.PJ_AnchoLama;
        PJ_AltoLamaTerminada = values.PJ_AltoLamaTerminada;
        if (values.impresion == true)
        PJ_Impresion         = 1;
        else
        PJ_Impresion         = 0;
 
        PJ_ID_Imagen  = values.impresion_imagen;
   
        var T2_TejidoColor_2    = values.Tipo2_TejidoColor_2;
        var T2_TejidoColor_3    = values.Tipo2_TejidoColor_3;
        var T2_TejidoColor_4    = values.Tipo2_TejidoColor_4;
        var T2_TejidoColor_5    = values.Tipo2_TejidoColor_5;
        var PJ_CombinarColores  = values.PJ_CombinarColores;

        var iCombinarColores = 0;
        if (PJ_CombinarColores == true) iCombinarColores = 1;

 
        var instrucciones   = values.instrucciones;

        var codeCentro        =  Check(values.codeCentro,-1);
        var FechaEntrega      =  Check(values.precios.T2_Fecha_Entrega);
       
        var T2_Cantidad			=  Check(values.precios.T2_Cantidad);
		var T2_Tejido			=  Check(values.precios.T2_Tejido);
		var T2_Tejido_C1		=  Check(values.precios.T2_Tejido_C1);
		var T2_NumeroVias		=  Check(values.precios.T2_NumeroVias);
		var T2_NumeroVias_C1	=  Check(values.precios.T2_NumeroVias_C1);
		var T2_NumSoportes		=  Check(values.precios.T2_NumSoportes);
		var T2_TipoSoporte		=  Check(values.precios.T2_TipoSoporte);
		var T2_TipoSoporte_C1	=  Check(values.precios.T2_TipoSoporte_C1);
		var T2_Inc_Impresion	=  Check(values.precios.T2_Inc_Impresion);
		var T2_Inc_Impresion_C1	=  Check(values.precios.T2_Inc_Impresion_C1);
		var T2_PVP				=  Check(values.precios.T2_PVP);
		var T2_PVP_C1			=  Check(values.precios.T2_PVP_C1);
		var T2_FechaEntrega		=  Check(values.precios.T2_FechaEntrega);
		var T2_Transporte		=  Check(values.precios.T2_Transporte);
		var T2_SoporteTotal		=  Check(values.precios.T2_SoporteTotal);
 
        var request = new sql.Request();
        request.input('id',sql.Int,id);   
        request.input('idrow',sql.Int,idrow);
        request.input('TipoJapones',sql.Int,PJ_TipoJapones);
        request.input('PJ_Ancho_1',sql.Decimal(12,2),PJ_Ancho_1);
        request.input('PJ_Alto_1',sql.Decimal(12,2),PJ_Alto_1);
        request.input('PJ_Cantidad_1',sql.Int,PJ_Cantidad_1);
        request.input('PJ_Contrapeso_1',PJ_Contrapeso_1);
        request.input('pj_tejidos_id',sql.Int,pj_tejidos_id);
        request.input('pj_tejidos_text',sql.VarChar(250),pj_tejidos_text);
        request.input('pj_tejidosC_id',sql.Int,pj_tejidosC_id);
        request.input('pj_tejidosC_text',sql.VarChar(250),pj_tejidosC_text);
        request.input('PJ_Ancho_2',sql.Decimal(12,2),PJ_Ancho_2);
        request.input('PJ_NumeroVias_2',sql.VarChar(250),PJ_NumeroVias_2);
        request.input('PJ_PosicionMando_2',sql.VarChar(250),PJ_PosicionMando_2);
        request.input('PJ_TipoRecogida_2',sql.VarChar(250),PJ_TipoRecogida_2);
        request.input('PJ_ColorRiel_2',sql.VarChar(250),PJ_ColorRiel_2);
        request.input('PJ_TipoSoporte_2',sql.VarChar(250),PJ_TipoSoporte_2);
        request.input('PJ_Estancia_ID',sql.Int,PJ_Estancia);
        request.input('PJ_Estancia',sql.VarChar(250),PJ_Estancia_Obs);
        request.input('PJ_NumeroPortatelas',sql.Int,PJ_NumeroPortatelas);
        request.input('PJ_NumeroLamas',sql.Int,PJ_NumeroLamas);
        request.input('PJ_AnchoLama',sql.Decimal(12,2),PJ_AnchoLama);
        request.input('PJ_AltoLamaTerminada',sql.Decimal(12,2),PJ_AltoLamaTerminada);
        request.input('impresion',sql.Int,PJ_Impresion);
        request.input('impresion_imagen',sql.VarChar(250),PJ_ID_Imagen);
        request.input('instrucciones',sql.VarChar(250),instrucciones);
        request.input('centro',sql.Int,codeCentro);
        request.input('strFechaEntrega',sql.VarChar(10),FechaEntrega);
        request.input('T2_Cantidad',sql.Int,T2_Cantidad);
		request.input('T2_Tejido',sql.VarChar(25),T2_Tejido);
		request.input('T2_Tejido_C1',sql.VarChar(25),T2_Tejido_C1);
		request.input('T2_NumeroVias',sql.VarChar(25),T2_NumeroVias);
		request.input('T2_NumeroVias_C1',sql.VarChar(25),T2_NumeroVias_C1);
		request.input('T2_NumSoportes',sql.VarChar(25),T2_NumSoportes);
		request.input('T2_TipoSoporte',sql.VarChar(25),T2_TipoSoporte);
		request.input('T2_TipoSoporte_C1',sql.VarChar(25),T2_TipoSoporte_C1);
		request.input('T2_Inc_Impresion',sql.VarChar(25),T2_Inc_Impresion);
		request.input('T2_Inc_Impresion_C1',sql.VarChar(25),T2_Inc_Impresion_C1);
		request.input('T2_PVP',sql.VarChar(25),T2_PVP);
		request.input('T2_PVP_C1',sql.VarChar(25),T2_PVP_C1);
		request.input('T2_FechaEntrega',sql.VarChar(25),T2_FechaEntrega);
		request.input('T2_Transporte',sql.VarChar(25),T2_Transporte);
		request.input('T2_SoporteTotal',sql.VarChar(25),T2_SoporteTotal);
        request.input('T2_TejidoColor_2',sql.VarChar(10),T2_TejidoColor_2);
        request.input('T2_TejidoColor_3',sql.VarChar(10),T2_TejidoColor_3);
        request.input('T2_TejidoColor_4',sql.VarChar(10),T2_TejidoColor_4);
        request.input('T2_TejidoColor_5',sql.VarChar(10),T2_TejidoColor_5);
        request.input('iCombinarColores',sql.Int,iCombinarColores);
        // Devuelve una promesa que se resuelve al terminar el alta de la línea (los errores solo se registran)
  return new Promise(function (resolve) {
  request.execute('sol_presupuestos_cola_tipo_2_add',
        function(err, recordsets, returnValue) {
 
            if (err){
                console.log(err);
            }
                        
           resolve();
                        
       });
  });
 
}
 
/* sqlLeroy/24: ¿el alta antigua del presupuesto del vertical ya tiene @TipoVertical? Se mira una vez y, cuando lo tiene, se
   recuerda; con el SP de antes no se manda (mssql daría error por un parámetro que no existe) */
var presupuestoT3ConTipoVertical = false;
function presupuestoT3TieneTipoVertical() {
  if (presupuestoT3ConTipoVertical) return Promise.resolve(true);
  return new sql.Request()
    .query("select count(*) as n from sys.parameters where object_id = object_id('dbo.sol_presupuestos_cola_tipo_3_add') and name = '@TipoVertical'")
    .then(function (r) { presupuestoT3ConTipoVertical = r.recordset[0].n > 0; return presupuestoT3ConTipoVertical; })
    .catch(function () { return false; });
}

function Add_Tipo_3(idrow,values){
 
    //console.log(values);
    var instrucciones = values.instrucciones;
    //console.log(instrucciones);
    var id                = 0
   
    var isel1 = 0;
    var isel2 = 0;
 
    var PV_Ancho_1 = -1;
    var PV_Alto_1 = -1;
    var PV_Cantidad_1 = -1;
    var PV_AnchoLama_1= -1;
    var PV_PosicionMecanismo_1= -1;
    var PV_ColorRiel_1 = -1;
    var PV_Accionamiento_1 = -1;
    var PV_TipoSoporte_1 = -1;
    var PV_TipoRecogida_1 = -1;
    var PV_Tejido_id = -1;
    var PV_Tejido_text = -1;
    var PV_Tejido_c1_id = -1;
    var PV_Tejido_c1_text = -1;
    var PV_Tejido_c2_id = -1;
    var PV_Tejido_c2_text = -1;
 
    var PV_Ancho_2 = -1;
    var PV_Cantidad_2 = -1;
    var PV_AlturaMin_2 = -1;
    var PV_AlturaMax_2 = -1;
    var PV_AnchoLama_2 = -1;
    var PV_PosicionMecanismo_2 = -1;
    var PV_ColorRiel_2 = -1;
    var PV_Accionamiento_2 = -1;
    var PV_TipoSoporte_2 = -1;
    var PV_TipoRecogida_2 = -1;

    var codeCentro        =  Check(values.codeCentro,-1);

    var PV_Impresion_1       = 0;
    var PV_ID_Imagen_1      = '';
    var PV_Impresion_2       = 0;
    var PV_ID_Imagen_2      = '';
    var Estancia_ID    =   -1;
    var Estancia    =  '';
     
 
    var sel1 = values.PV_SEL_1;
    if (sel1)
    {
        isel1 = 1;
        PV_Ancho_1 = values.PV_Ancho_1;
        PV_Alto_1 = values.PV_Alto_1;
        PV_Cantidad_1 = values.PV_Cantidad_1;
        PV_AnchoLama_1= values.PV_AnchoLama_1;
        PV_PosicionMecanismo_1= values.PV_PosicionMecanismo_1;
        PV_ColorRiel_1 = values.PV_ColorRiel_1;
        PV_Accionamiento_1 = values.PV_Accionamiento_1;
        PV_TipoSoporte_1 = values.PV_TipoSoporte_1;
        PV_TipoRecogida_1 = values.PV_TipoRecogida_1;
        PV_Tejido_id = values.PV_Tejido_id;
        PV_Tejido_text = values.PV_Tejido_text;
        PV_Tejido_c1_id = values.PV_Tejido_c1_id;
        PV_Tejido_c1_text = values.PV_Tejido_c1_text;
        PV_Tejido_c2_id = values.PV_Tejido_c2_id;
        PV_Tejido_c2_text = values.PV_Tejido_c2_text;
        Estancia_ID = values.PV_estancia_id_1;
        Estancia = values.PV_estancia_obs_1;
        PV_Impresion_1 = (values.PV_Impresion_1 == true) ? 1 : 0;
        PV_ID_Imagen_1 = PV_Impresion_1 ? Check(values.PV_ID_Imagen_1, '') : '';
    }
 
    var sel2 = values.PV_SEL_2;
    if (sel2)
    {
        isel2 = 1;
        PV_Ancho_2 = values.PV_Ancho_2;
        PV_Cantidad_2 = values.PV_Cantidad_2;
        PV_AlturaMin_2 = values.PV_AlturaMin_2;
        PV_AlturaMax_2 = values.PV_AlturaMax_2;
        PV_AnchoLama_2 = values.PV_AnchoLama_2;
        PV_PosicionMecanismo_2 = values.PV_PosicionMecanismo_2;
        PV_ColorRiel_2 = values.PV_ColorRiel_2;
        PV_Accionamiento_2 = values.PV_Accionamiento_2;
        PV_TipoSoporte_2 = values.PV_TipoSoporte_2;
        PV_TipoRecogida_2 = values.PV_TipoRecogida_2;
        /* sqlLeroy (bugfix 27/11): el tejido de la inclinada viene en los mismos PV_Tejido_* que la normal (CortinaTipo.Vertical_Add_T2)
           y solo se leía en el bloque de la normal: el pedido de una inclinada se grababa sin tejido */
        PV_Tejido_id = values.PV_Tejido_id;
        PV_Tejido_text = values.PV_Tejido_text;
        PV_Tejido_c1_id = values.PV_Tejido_c1_id;
        PV_Tejido_c1_text = values.PV_Tejido_c1_text;
        PV_Tejido_c2_id = values.PV_Tejido_c2_id;
        PV_Tejido_c2_text = values.PV_Tejido_c2_text;
        Estancia_ID = values.PV_estancia_id_2;
        Estancia = values.PV_estancia_obs_2;
        PV_Impresion_2 = (values.PV_Impresion_2 == true) ? 1 : 0;
        PV_ID_Imagen_2 = PV_Impresion_2 ? Check(values.PV_ID_Imagen_2, '') : '';
    }

    /* sqlLeroy/24 (bugfix): el tipo de pedido (1 tejido + riel, 2 solo tejido, 3 solo riel) se guarda en el presupuesto, como en
       el pedido, para que la conversión no lo pierda. La inclinada solo tiene la completa (el configurador no reiniciaba el tipo) */
    var TipoVertical = isel2 == 1 ? 1 : parseInt(values.TipoVertical, 10);
    if (!(TipoVertical >= 1 && TipoVertical <= 3)) TipoVertical = null;

     var FechaEntrega      =  Check(values.precios.T3_Fecha_Entrega);

     var T3_Cantidad = Check(values.precios.T3_Cantidad);	
	 var T3_Tejido = Check(values.precios.T3_Tejido);	
	 var T3_Tejido_C1 = Check(values.precios.T3_Tejido_C1);	
	 var T3_TejidosCombinados = Check(values.precios.T3_TejidosCombinados);	
	 var T3_TejidosCombinados_C1 = Check(values.precios.T3_TejidosCombinados_C1);	
	 var T3_TipoSoporte = Check(values.precios.T3_TipoSoporte);
 	 var T3_NumSoportes = Check(values.precios.T3_NumSoportes);	
	 var T3_TipoSoporte_C1 = Check(values.precios.T3_TipoSoporte_C1);	
	 var T3_PVP = Check(values.precios.T3_PVP);	
	 var T3_PVP_C1 = Check(values.precios.T3_PVP_C1);	
	 var T3_Fecha_Entrega = Check(values.precios.T3_Fecha_Entrega);	
	 var T3_Transporte = Check(values.precios.T3_Transporte);	
	 var T32_Cantidad = Check(values.precios.T32_Cantidad);	
	 var T32_Tejido = Check(values.precios.T32_Tejido);	
	 var T32_Tejido_C1 = Check(values.precios.T32_Tejido_C1);	
	 var T32_TejidosCombinados = Check(values.precios.T32_TejidosCombinados);	

 
var request = new sql.Request();
  request.input('id',sql.Int,id);
  request.input('idrow',sql.Int,idrow);
  request.input('PV_SEL_1',sql.Int,isel1);
  request.input('PV_Ancho_1',sql.Decimal(12,2),PV_Ancho_1);
  request.input('PV_Alto_1',sql.Decimal(12,2),PV_Alto_1);
  request.input('PV_Cantidad_1',sql.Int,PV_Cantidad_1);
  request.input('PV_AnchoLama_1',sql.VarChar(250),PV_AnchoLama_1);
  request.input('PV_PosicionMecanismo_1',sql.VarChar(250),PV_PosicionMecanismo_1);
  request.input('PV_ColorRiel_1',sql.VarChar(250),PV_ColorRiel_1);
  request.input('PV_Accionamiento_1',sql.VarChar(250),PV_Accionamiento_1);
  request.input('PV_TipoSoporte_1',sql.VarChar(250),PV_TipoSoporte_1);
  request.input('PV_TipoRecogida_1',sql.VarChar(250),PV_TipoRecogida_1);
  request.input('PV_Tejido_id',sql.Int,PV_Tejido_id );
  request.input('PV_Tejido_text',sql.VarChar(250),PV_Tejido_text);
  request.input('PV_Tejido_c1_id',sql.Int,PV_Tejido_c1_id);
  request.input('PV_Tejido_c1_text',sql.VarChar(250),PV_Tejido_c1_text);
  request.input('PV_Tejido_c2_id',sql.VarChar(250),PV_Tejido_c2_id);
  request.input('PV_Tejido_c2_text',sql.VarChar(250),PV_Tejido_c2_text);
  request.input('PV_SEL_2',sql.Int,isel2);
  request.input('PV_Ancho_2',sql.Decimal(12,2),PV_Ancho_2);
  request.input('PV_Cantidad_2',sql.Int,PV_Cantidad_2);
  request.input('PV_AlturaMin_2',sql.Decimal(12,2),PV_AlturaMin_2);
  request.input('PV_AlturaMax_2',sql.Decimal(12,2),PV_AlturaMax_2);
  request.input('PV_AnchoLama_2',sql.VarChar(250),PV_AnchoLama_2);
  request.input('PV_PosicionMecanismo_2',sql.VarChar(250),PV_PosicionMecanismo_2);
  request.input('PV_ColorRiel_2',sql.VarChar(250),PV_ColorRiel_2 );
  request.input('PV_Accionamiento_2',sql.VarChar(250),PV_Accionamiento_2);
  request.input('PV_TipoSoporte_2',sql.VarChar(250),PV_TipoSoporte_2);
  request.input('PV_TipoRecogida_2',sql.VarChar(250),PV_TipoRecogida_2);
  request.input('instrucciones',sql.VarChar(250),instrucciones);
  request.input('centro',sql.Int,codeCentro);
  request.input('strFechaEntrega',sql.VarChar(10),FechaEntrega);
  request.input('T3_Cantidad',sql.Int,T3_Cantidad);	
  request.input('T3_Tejido',sql.VarChar(25),T3_Tejido);	
  request.input('T3_Tejido_C1',sql.VarChar(25),T3_Tejido_C1);	
  request.input('T3_TejidosCombinados',sql.VarChar(25),T3_TejidosCombinados);	
  request.input('T3_TejidosCombinados_C1',sql.VarChar(25),T3_TejidosCombinados_C1);	
  request.input('T3_TipoSoporte',sql.VarChar(25),T3_TipoSoporte);
  request.input('T3_NumSoportes',sql.VarChar(25),T3_NumSoportes);	
  request.input('T3_TipoSoporte_C1',sql.VarChar(25),T3_TipoSoporte_C1);	
  request.input('T3_PVP',sql.VarChar(25),T3_PVP);	
  request.input('T3_PVP_C1',sql.VarChar(25),T3_PVP_C1);	
  request.input('T3_Fecha_Entrega',sql.VarChar(25),T3_Fecha_Entrega);	
  request.input('T3_Transporte',sql.VarChar(25),T3_Transporte);	
  request.input('T32_Cantidad',sql.Int,T32_Cantidad);	
  request.input('T32_Tejido',sql.VarChar(25),T32_Tejido);	
  request.input('T32_Tejido_C1',sql.VarChar(25),T32_Tejido_C1);	
  request.input('T32_TejidosCombinados',sql.VarChar(25),T32_TejidosCombinados);
  request.input('impresion_1',sql.Int,PV_Impresion_1);
  request.input('impresion_imagen_1',sql.VarChar(250),PV_ID_Imagen_1);
  request.input('impresion_2',sql.Int,PV_Impresion_2);
  request.input('impresion_imagen_2',sql.VarChar(250),PV_ID_Imagen_2);	
  request.input('Estancia_ID',sql.Int,Estancia_ID);
  request.input('Estancia',sql.VarChar(250),Estancia);

  // Devuelve una promesa que se resuelve al terminar el alta de la línea (los errores solo se registran)
  return new Promise(function (resolve) {
  presupuestoT3TieneTipoVertical().then(function (conTipo) {
  if (conTipo) request.input('TipoVertical', sql.Int, TipoVertical);
  request.execute('sol_presupuestos_cola_tipo_3_add',
        function(err, recordsets, returnValue) {
 
            if (err){
                console.log(err);
            }
           resolve();
       });
  });
  });
     
}
 
function Add_Tipo_4(idrow,values){
 
    //console.log(values);
    var id                = 0
    
    var instrucciones = values.instrucciones;
    var junquillo = values.junquillo;
    var ancho = values.ancho;
    var ancho2 = values.ancho2;
    var alto = values.alto;
    var cantidad = values.cantidad;
    var acc_tipo_id = values.com_acc_tipo_id;
    var acc_tipo_text = values.com_acc_tipo_text;
    var acc_marca_id = values.com_acc_marca_id;
    var acc_marca_text = values.com_acc_marca_text;
    var acc_tubo_id = values.com_acc_tubo_id;
    var acc_tubo_text = values.com_acc_tubo_text;
    var acc_modelo_id = values.com_acc_modelo_id;
    var acc_modelo_text = values.com_acc_modelo_text;
    var acc_posicion_id = values.com_acc_posicion_id;
    var acc_posicion_text = values.com_acc_posicion_text;
    var sop_tipo_id = values.com_sop_tipo_id;
    var sop_tipo_text = values.com_sop_tipo_text;
    var sop_color_id = values.com_sop_color_id;
    var sop_color_text = values.com_sop_color_text;
    var tej_tipo_id = values.com_tej_tipo_id;
    var tej_tipo_text = values.com_tej_tipo_text;
    var tej_color_id = values.com_tej_color_id;
    var tej_color_text = values.com_tej_color_text;
    var tej_salida_id = values.com_tej_salida_id;
    var tej_salida_text = values.com_tej_salida_text;
    var con_tipo_id = values.com_con_tipo_id;
    var con_tipo_text = values.com_con_tipo_text;
    var tap_tipo_id = values.com_tap_tipo_id;
    var tap_tipo_text = values.com_tap_tipo_text;
    var tap_color_id = values.com_tap_color_id;
    var tap_color_text = values.com_tap_color_text;
    var cad_altura_id = values.com_cad_altura_id;
    var cad_altura_text = values.com_cad_altura_text;
    var cad_color_id = values.com_cad_color_id;
    var cad_color_text = values.com_cad_color_text;
    var cad_Altura = values.com_cad_Altura;
    var cad_Tipo = values.com_cad_Tipo;
    var con_color_id = values.com_con_color_id;
    var con_color_text = values.com_con_color_text;
    var Estancia_ID = values.com_estancia_id;
    var Estancia    = values.com_estancia_obs;
    var codeCentro        =  Check(values.codeCentro,-1);
    var FechaEntrega      =  Check(values.precios.T4_Fecha_Entrega);

    var T4_Cantidad = Check(values.precios.T4_Cantidad);
	var T4_Tejido = Check(values.precios.T4_Tejido);
	var T4_Tejido_C1 = Check(values.precios.T4_Tejido_C1);
	var T4_Coeficiente = Check(values.precios.T4_Coeficiente);
	var T4_PVP = Check(values.precios.T4_PVP);
	var T4_PVP_C1 = Check(values.precios.T4_PVP_C1);
	var T4_Fecha_Entrega = Check(values.precios.T4_Fecha_Entrega);
	var T4_Transporte = Check(values.precios.T4_Transporte);

    var Impresion       = 0;
    var ID_Imagen      = values.impresion_imagen;

    if (values.impresion == true)
        Impresion         = 1;
        else
        Impresion         = 0;
 
    var request = new sql.Request();
    request.input('id',sql.Int,id);
    request.input('idrow',sql.Int,idrow);
    request.input('junquillo',sql.VarChar(50),junquillo);
    request.input('ancho',sql.Decimal(12,2),ancho);
    request.input('ancho2',sql.Decimal(12,2),ancho2);
    request.input('alto',sql.Decimal(12,2),alto);
    request.input('cantidad',sql.Int,cantidad);
    request.input('acc_tipo_id',sql.VarChar(50),acc_tipo_id);
    request.input('acc_tipo_text',sql.VarChar(250),acc_tipo_text);
    request.input('acc_marca_id',sql.VarChar(50),acc_marca_id);
    request.input('acc_marca_text',sql.VarChar(250),acc_marca_text);
    request.input('acc_tubo_id',sql.VarChar(50),acc_tubo_id);
    request.input('acc_tubo_text',sql.VarChar(250),acc_tubo_text);
    request.input('acc_modelo_id',sql.VarChar(50),acc_modelo_id);
    request.input('acc_modelo_text',sql.VarChar(250),acc_modelo_text);
    request.input('acc_posicion_id',sql.VarChar(50),acc_posicion_id);
    request.input('acc_posicion_text',sql.VarChar(250),acc_posicion_text);
    request.input('sop_tipo_id',sql.VarChar(50),sop_tipo_id);
    request.input('sop_tipo_text',sql.VarChar(250),sop_tipo_text);
    request.input('sop_color_id',sql.VarChar(50),sop_color_id);
    request.input('sop_color_text',sql.VarChar(250),sop_color_text);
    request.input('tej_tipo_id',sql.VarChar(50),tej_tipo_id);
    request.input('tej_tipo_text',sql.VarChar(250),tej_tipo_text);
    request.input('tej_color_id',sql.VarChar(50),tej_color_id);
    request.input('tej_color_text',sql.VarChar(250),tej_color_text);
    request.input('tej_salida_id',sql.VarChar(50),tej_salida_id);
    request.input('tej_salida_text',sql.VarChar(250),tej_salida_text);
    request.input('con_tipo_id',sql.VarChar(50),con_tipo_id);
    request.input('con_tipo_text',sql.VarChar(250),con_tipo_text);
    request.input('tap_tipo_id',sql.VarChar(50),tap_tipo_id);
    request.input('tap_tipo_text',sql.VarChar(250),tap_tipo_text);
    request.input('tap_color_id',sql.VarChar(50),tap_color_id);
    request.input('tap_color_text',sql.VarChar(250),tap_color_text);
    request.input('cad_altura_id',sql.VarChar(50),cad_altura_id);
    request.input('cad_altura_text',sql.VarChar(250),cad_altura_text);
    request.input('cad_color_id',sql.VarChar(50), cad_color_id);
    request.input('cad_color_text',sql.VarChar(250),cad_color_text);
    request.input('cad_Altura',sql.VarChar(50),cad_Altura);
    request.input('cad_Tipo',sql.VarChar(50),cad_Tipo);
    request.input('con_color_id',sql.VarChar(50),con_color_id);
    request.input('con_color_text',sql.VarChar(250),con_color_text);
    request.input('instrucciones',sql.VarChar(250),instrucciones);
    request.input('centro',sql.Int,codeCentro);
    request.input('strFechaEntrega',sql.VarChar(10),FechaEntrega);
    request.input('T4_Cantidad',sql.Int,T4_Cantidad);
	request.input('T4_Tejido',sql.VarChar(25),T4_Tejido);
	request.input('T4_Tejido_C1',sql.VarChar(25),T4_Tejido_C1);
	request.input('T4_Coeficiente',sql.VarChar(25),T4_Coeficiente);
	request.input('T4_PVP',sql.VarChar(25),T4_PVP);
	request.input('T4_PVP_C1',sql.VarChar(25),T4_PVP_C1);
	request.input('T4_Fecha_Entrega',sql.VarChar(25),T4_Fecha_Entrega);
	request.input('T4_Transporte',sql.VarChar(25),T4_Transporte);
    request.input('impresion',sql.Int,Impresion);
  request.input('impresion_imagen',sql.VarChar(250),ID_Imagen);
  request.input('Estancia_ID',sql.Int,Estancia_ID);
  request.input('Estancia',sql.VarChar(250),Estancia);
    // Devuelve una promesa que se resuelve al terminar el alta de la línea (los errores solo se registran)
  return new Promise(function (resolve) {
  request.execute('sol_presupuestos_cola_tipo_4_add',
        function(err, recordsets, returnValue) {

            if (err){
                console.log(err);
            }

           resolve();

       });
  });
}

/* HONEYCOMB: mismos datos que Add_Tipo_7 de bestellungen.js, en las tablas de presupuestos */
function Add_Tipo_7(idrow,values){

  var id = 0;
  var codeCentro = Check(values.codeCentro,-1);

  if (values.precios != null)
  {
   var T7_PVP = Check(values.precios.T7_PVP);
   var T7_PVP_C1 = Check(values.precios.T7_PVP_C1);
   var T7_Fecha_Entrega = Check(values.precios.T7_Fecha_Entrega);
   var T7_Transporte = Check(values.precios.T7_Transporte);
  }

  var request = new sql.Request();
  request.input('id',sql.Int,id);
  request.input('idrow',sql.Int,idrow);
  request.input('ancho',sql.Decimal(12,2),values.ancho);
  request.input('alto',sql.Decimal(12,2),values.alto);
  request.input('cantidad',sql.Int,values.cantidad);
  request.input('tej_tipo_id',sql.Int,values.tej_tipo_id);
  request.input('tej_tipo_text',sql.VarChar(250),values.tej_tipo_text);
  request.input('tej_color_id',sql.Int,values.tej_color_id);
  request.input('tej_color_text',sql.VarChar(250),values.tej_color_text);
  request.input('color_perfil_id',sql.Int,values.color_perfil_id);
  request.input('color_perfil_text',sql.VarChar(250),values.color_perfil_text);
  request.input('hc_accionamiento_id',sql.Int,values.hc_accionamiento_id);
  request.input('hc_accionamiento_text',sql.VarChar(250),values.hc_accionamiento_text);
  request.input('T7_PVP',sql.Decimal(12,2),T7_PVP);
  request.input('T7_PVP_C1',sql.VarChar(25),T7_PVP_C1);
  request.input('T7_Fecha_Entrega',sql.VarChar(25),T7_Fecha_Entrega);
  request.input('T7_Transporte',sql.VarChar(25),T7_Transporte);
  request.input('centro',sql.Int,codeCentro);
  // Devuelve una promesa que se resuelve al terminar el alta de la línea (los errores solo se registran)
  return new Promise(function (resolve) {
  request.execute('sol_presupuestos_cola_tipo_7_add',
      function(err, recordsets, returnValue) {

          if (err){
              console.log(err);
          }

         resolve();

     });
  });
}
 

 function budget(req,res)
 {
 
    var query = "select idrow,cliente,fecha,referencia,estado,refgeneral,dias,articulo,ancho,alto,cantidad,tipo,TipoArticulo,nomcliente,fec_validez from vw_cola_presupuestos";
    query += " ORDER BY fecha DESC";
    ExecuteSQL(query,res);
}


function SaveLog(file,data){

var json = JSON.stringify(data);
var jfile = 'uploads/budget/'+file;
  fs.writeFile(jfile, json, 'utf8', function(err){
    if(err){
      console.log(err);
      return false;
    } 
    else 
    {
      return true;
    }
  });
}



function budget_hinzu(req,res)
{
 
    var jsonIN = req.body;
 
   var cliente = req.params.cli;
   var referencia = 'TEST';
 
   /* Create the input */
 
   var id = 0;
   var request = new sql.Request();
    request.input('id',sql.Int,id);
    request.input('cliente',sql.Int,cliente);
    request.input('referencia',sql.VarChar(255),referencia);
    request.output('refPedido', sql.VarChar(250));
    request.execute('sp_presupuestos_cola_add', 
    function(err, recordsets, returnValue) {
       
      if (err)
      {
        idPedido = -1;
        console.log(err);
      }
 
      if (recordsets.returnValue)
      {
          idPedido = recordsets.returnValue;
          referencia = recordsets.output.refPedido;
          //console.log("ID PEDIDO=" + idPedido);

          SaveLog(idPedido+".json",jsonIN);
      
         if (idPedido > 0)
         {
             for (var i=0, len = jsonIN.length; i<len;i++)
           	 {
                var tipo = jsonIN[i].TipoCortina;               
                if (tipo == 1) Add_Tipo_1(idPedido,jsonIN[i]);
                if (tipo == 2) Add_Tipo_2(idPedido,jsonIN[i]);  
                if (tipo == 3) Add_Tipo_3(idPedido,jsonIN[i]);
                if (tipo == 4) Add_Tipo_4(idPedido,jsonIN[i]);
                if (tipo == 7) Add_Tipo_7(idPedido,jsonIN[i]);
             }

              SaveLog(idPedido+'_'+referencia+".json",jsonIN);
             res.json({message:'ok',referencia:referencia});
        }
        else
        {
          res.json({message:'ko'});
        }
    }

  });

}

 function budget_hinzu2(req,res)
{
 
    var jsonIN = req.body;
 
   var cliente = req.params.cli;
   var referencia = req.params.ref;
 
   /* Create the input */
 
   var id = 0;
   var request = new sql.Request();
    request.input('id',sql.Int,id);
    request.input('cliente',sql.Int,cliente);
    request.input('referencia',sql.VarChar(255),referencia);
    request.output('refPedido', sql.VarChar(250));
    request.execute('sp_presupuestos_cola_add', 
    function(err, recordsets, returnValue) {
       
      if (err)
      {
        idPedido = -1;
        console.log(err);
      }
 
      if (recordsets.returnValue)
      {
          idPedido = recordsets.returnValue;
          referencia = recordsets.output.refPedido;
          //console.log("ID PEDIDO=" + idPedido);

          SaveLog(idPedido+".json",jsonIN);
      
         if (idPedido > 0)
         {
             var altas = []; // se responde cuando todas las líneas están grabadas (para poder imprimir ya)
             altas.push(HechoPor.guardar('presupuesto', idPedido, req));
             for (var i=0, len = jsonIN.length; i<len;i++)
             {
                var tipo = jsonIN[i].TipoCortina;               
                if (tipo == 1) altas.push(Add_Tipo_1(idPedido,jsonIN[i]));
                if (tipo == 2) altas.push(Add_Tipo_2(idPedido,jsonIN[i]));  
                if (tipo == 3) altas.push(Add_Tipo_3(idPedido,jsonIN[i]));
                if (tipo == 4) altas.push(Add_Tipo_4(idPedido,jsonIN[i]));
                if (tipo == 7) altas.push(Add_Tipo_7(idPedido,jsonIN[i]));
             }

              SaveLog(idPedido+'_'+referencia+".json",jsonIN);
             Promise.all(altas.map(function (p) { return p.catch(function (e) { console.log(e); }); })).then(function () {
               res.json({message:'ok',referencia:referencia,idPedido:idPedido});
             });
        }
        else
        {
          res.json({message:'ko'});
        }
    }

  });

}


 function budget_herunterladen_T1(req,res)
 {
 	var idrow = req.params.idrow;

 	var query = "select t.*, t.cargador as Tipo1_Cargador, t.smart_home as Tipo1_SmartHome, ";
 	query += "isnull(dbo.AT_Tejido_color_codigoprov_Cliente(t.tej_tipo_id, p.cliente, t.tej_color_id), '') as codigoprov, ";
 	query += "isnull((select top 1 codigo_48 from [solarmanes_dev].[dbo].[SOL_ARTICULOS_MANDOS_CARGADORES] where idrow = t.cargador), '') as T1_Inc_Cargador_48, ";
 	query += "isnull((select top 1 codigo_48 from [solarmanes_dev].[dbo].[SOL_ARTICULOS_ACCIONAMIENTOS_RADIO_TIPO_CLIENTE] where modelo = t.acc_modelo_id and cliente = p.cliente), '') as T1_Inc_Modelo_48, ";
 	query += "isnull((select top 1 codigo_48 from [solarmanes_dev].[dbo].[SOL_ARTICULOS_ACCIONAMIENTOS_RADIO_TIPO_CLIENTE] where id = t.mando_id and cliente = p.cliente order by case when modelo = t.acc_modelo_id then 0 else 1 end), '') as T1_Inc_Mando_48 ";
 	query += "from [solarmanes_dev].[dbo].[SOL_PRESUPUESTOS_COLA_TIPO_1] t ";
 	query += "inner join [solarmanes_dev].[dbo].[sol_presupuestos_cola_lineas] l on l.id = t.idrow ";
 	query += "inner join [solarmanes_dev].[dbo].[sol_presupuestos_cola] p on p.idrow = l.idrow ";
 	query += "where l.idrow="+idrow;
 	ExecuteSQL(query,res);
 }

function budget_herunterladen_T2(req,res)
 {
 	var idrow = req.params.idrow;

 	var query = "select t.*, ";
 	query += "case when t.TipoJapones = 3 then '' else isnull(dbo.AT_Tejido_color_codigoprov_Cliente(t.pj_tejidos_id, p.cliente, t.pj_tejidosC_id), '') end as codigoprov, ";
 	query += "case when t.PJ_CombinarColores = 1 and isnumeric(t.T2_TejidoColor_2) = 1 and cast(t.T2_TejidoColor_2 as int) > 0 then isnull(dbo.AT_Tejido_color_codigoprov_Cliente(t.pj_tejidos_id, p.cliente, cast(t.T2_TejidoColor_2 as int)), '') else '' end as PJ_codigoprov_2, ";
 	query += "case when t.PJ_CombinarColores = 1 and isnumeric(t.T2_TejidoColor_3) = 1 and cast(t.T2_TejidoColor_3 as int) > 0 then isnull(dbo.AT_Tejido_color_codigoprov_Cliente(t.pj_tejidos_id, p.cliente, cast(t.T2_TejidoColor_3 as int)), '') else '' end as PJ_codigoprov_3, ";
 	query += "case when t.PJ_CombinarColores = 1 and isnumeric(t.T2_TejidoColor_4) = 1 and cast(t.T2_TejidoColor_4 as int) > 0 then isnull(dbo.AT_Tejido_color_codigoprov_Cliente(t.pj_tejidos_id, p.cliente, cast(t.T2_TejidoColor_4 as int)), '') else '' end as PJ_codigoprov_4, ";
 	query += "case when t.PJ_CombinarColores = 1 and isnumeric(t.T2_TejidoColor_5) = 1 and cast(t.T2_TejidoColor_5 as int) > 0 then isnull(dbo.AT_Tejido_color_codigoprov_Cliente(t.pj_tejidos_id, p.cliente, cast(t.T2_TejidoColor_5 as int)), '') else '' end as PJ_codigoprov_5 ";
 	query += "from [solarmanes_dev].[dbo].[SOL_PRESUPUESTOS_COLA_TIPO_2] t ";
 	query += "inner join [solarmanes_dev].[dbo].[sol_presupuestos_cola_lineas] l on l.id = t.idrow ";
 	query += "inner join [solarmanes_dev].[dbo].[sol_presupuestos_cola] p on p.idrow = l.idrow ";
 	query += "where l.idrow="+idrow;
 	ExecuteSQL(query,res);
 }

 function budget_herunterladen_T3(req,res)
 {
 	var idrow = req.params.idrow;

 	var query = "select t.*, ";
 	query += "case when t.PV_Tejido_id > 0 and t.PV_Tejido_c1_id > 0 then isnull(dbo.AT_Tejido_color_codigoprov_Cliente(t.PV_Tejido_id, p.cliente, t.PV_Tejido_c1_id), '') else '' end as codigoprov, ";
 	query += "case when t.PV_Tejido_id > 0 and isnumeric(t.PV_Tejido_c2_id) = 1 and cast(t.PV_Tejido_c2_id as int) > 0 and cast(t.PV_Tejido_c2_id as int) <> t.PV_Tejido_c1_id then isnull(dbo.AT_Tejido_color_codigoprov_Cliente(t.PV_Tejido_id, p.cliente, cast(t.PV_Tejido_c2_id as int)), '') else '' end as PV_codigoprov_2 ";
 	query += "from [solarmanes_dev].[dbo].[SOL_PRESUPUESTOS_COLA_TIPO_3] t ";
 	query += "inner join [solarmanes_dev].[dbo].[sol_presupuestos_cola_lineas] l on l.id = t.idrow ";
 	query += "inner join [solarmanes_dev].[dbo].[sol_presupuestos_cola] p on p.idrow = l.idrow ";
 	query += "where l.idrow="+idrow;
 	ExecuteSQL(query,res);
 }

function budget_herunterladen_T4(req,res)
 {
 	var idrow = req.params.idrow;

 	var query = "select t.*, ";
 	query += "case when isnumeric(t.tej_tipo_id) = 1 and isnumeric(t.tej_color_id) = 1 then isnull(dbo.AT_Tejido_color_codigoprov_Cliente(cast(t.tej_tipo_id as int), p.cliente, cast(t.tej_color_id as int)), '') else '' end as codigoprov, ";
 	/* sqlSolarMini/14: nombres de la guía y de su color, para la cesta (vacíos en las líneas sin guía) */
 	query += "(select g.nombre from [solarmanes_dev].[dbo].[SOL_ACC_MINI_GUIA] g where g.id = t.nmini_guia_id) as mini_guia, ";
 	query += "(select c.nombre from [solarmanes_dev].[dbo].[SOL_ACC_MINI_COLOR_GUIA] c where c.id = t.nmini_color_guia_id) as mini_color_guia ";
 	query += "from [solarmanes_dev].[dbo].[SOL_PRESUPUESTOS_COLA_TIPO_4] t ";
 	query += "inner join [solarmanes_dev].[dbo].[sol_presupuestos_cola_lineas] l on l.id = t.idrow ";
 	query += "inner join [solarmanes_dev].[dbo].[sol_presupuestos_cola] p on p.idrow = l.idrow ";
 	query += "where l.idrow="+idrow;
 	ExecuteSQL(query,res);
 }

/* HONEYCOMB: líneas tipo 7 de un presupuesto, para cargarlo en la cesta */
function budget_herunterladen_T7(req,res)
 {
 	if (!/^\d+$/.test(String(req.params.idrow))) {
 		return res.status(400).send({ message: 'idrow no válido' });
 	}
 	var idrow = parseInt(req.params.idrow);

 	new sql.Request()
 		.input('idrow', sql.Int, idrow)
 		/* sql/sqlHoney/32-35: la HoneyComb nueva lleva su selección en nhc_*; se añaden sus nombres (Productos y maestro) para
 		   la cesta. Las de siempre salen igual (columnas nuevas a NULL) */
 		.query("select t.*, cp.nombre as hc_n_color_perfil, ac.nombre as hc_n_accionamiento, tj.nombre as hc_n_tejido, tj.color as hc_n_color " +
 		       "from SOL_PRESUPUESTOS_COLA_TIPO_7 t " +
 		       "left join SOL_ACC_HC_COLOR_PERFIL cp on cp.id = t.nhc_color_perfil_id " +
 		       "left join SOL_ACC_HC_ACCIONAMIENTO ac on ac.id = t.nhc_accionamiento_id " +
 		       "left join SOL_TEJIDOS_MAESTRO tj on tj.idrow = t.nhc_tejido_id " +
 		       "where t.idrow in (select id from SOL_PRESUPUESTOS_COLA_LINEAS where idrow = @idrow) order by t.id",
 		(err, result) => {
 			if (err == null) {
 				res.status(200).send(result.recordset);
 			} else {
 				res.status(500).send({ message: err });
 			}
 		});
 }


/* VERTICAL (sqlVertical): líneas tipo 3 del configurador nuevo de un presupuesto, para cargarlo en la cesta.
   Solo las que tienen la selección nueva (nver_*); las de siempre las sigue cargando budget_herunterladen_T3 */
function budget_herunterladen_T3_ver(req,res)
 {
 	if (!/^\d+$/.test(String(req.params.idrow))) {
 		return res.status(400).send({ message: 'idrow no válido' });
 	}
 	var idrow = parseInt(req.params.idrow);

 	new sql.Request()
 		.input('idrow', sql.Int, idrow)
 		/* con las medidas de la línea y los nombres y códigos de cada opción, para la cesta */
 		.query("select t.*, l.ancho, l.alto, l.cantidad, " +
 		       "ti.codigo as ver_tipo_codigo, ti.nombre as ver_tipo, mo.codigo as ver_modalidad_codigo, mo.nombre as ver_modalidad, " +
 		       "isnull(la.nombre, cast(cast(la.valor as float) as varchar(20)) + ' mm') as ver_lama, po.nombre as ver_posicion, " +
 		       "ri.nombre as ver_riel, ac.nombre as ver_accionamiento, so.nombre as ver_soporte, re.nombre as ver_recogida, " +
 		       "tj.nombre as ver_tejido, tj.color as ver_color, t2.color as ver_color2 " +
 		       "from SOL_PRESUPUESTOS_COLA_TIPO_3 t " +
 		       "join SOL_PRESUPUESTOS_COLA_LINEAS l on l.id = t.idrow " +
 		       "left join SOL_ACC_VER_TIPO ti on ti.id = t.nver_tipo_id " +
 		       "left join SOL_ACC_VER_MODALIDAD mo on mo.id = t.nver_modalidad_id " +
 		       "left join SOL_ACC_VER_ANCHO_LAMA la on la.id = t.nver_ancho_lama_id " +
 		       "left join SOL_ACC_VER_POSICION_MECANISMO po on po.id = t.nver_posicion_mecanismo_id " +
 		       "left join SOL_ACC_VER_COLOR_RIEL ri on ri.id = t.nver_color_riel_id " +
 		       "left join SOL_ACC_VER_ACCIONAMIENTO ac on ac.id = t.nver_accionamiento_id " +
 		       "left join SOL_ACC_VER_SOPORTE so on so.id = t.nver_soporte_id " +
 		       "left join SOL_ACC_VER_RECOGIDA re on re.id = t.nver_recogida_id " +
 		       "left join SOL_TEJIDOS_MAESTRO tj on tj.idrow = t.nver_tejido_id " +
 		       "left join SOL_TEJIDOS_MAESTRO t2 on t2.idrow = t.nver_tejido2_id " +
 		       "where t.nver_tipo_id is not null and l.idrow = @idrow order by t.id",
 		(err, result) => {
 			if (err == null) {
 				res.status(200).send(result.recordset);
 			} else {
 				res.status(500).send({ message: err });
 			}
 		});
 }

/* PANEL JAPONÉS (sqlPanelJapones): líneas tipo 2 del configurador nuevo de un presupuesto, para cargarlo en la cesta.
   Solo las que tienen la selección nueva (npj_*), con las medidas de la línea, los nombres de cada opción y los colores
   de las lamas en orden (ids separados por comas y nombres separados por |) */
function budget_herunterladen_T2_pj(req,res)
 {
	if (!/^\d+$/.test(String(req.params.idrow))) {
		return res.status(400).send({ message: 'idrow no válido' });
	}
	var idrow = parseInt(req.params.idrow);

	new sql.Request()
		.input('idrow', sql.Int, idrow)
		.query("select t.*, l.ancho, l.alto, l.cantidad, " +
		       "mo.codigo as pj_modalidad_codigo, mo.nombre as pj_modalidad, " +
		       "isnull(vi.nombre, cast(cast(vi.valor as int) as varchar(10)) + ' vías') as pj_vias, " +
		       "cm.nombre as pj_color_mecanismo, pm.nombre as pj_posicion_mando, re.nombre as pj_recogida, " +
		       "co.nombre as pj_contrapeso, so.nombre as pj_soporte, tj.nombre as pj_tejido, tj.color as pj_color, " +
		       "stuff((select ',' + cast(c.tejido as varchar(10)) from SOL_ACC_PJ_LINEA_COLOR c where c.presupuesto_linea_id = t.ID order by c.lama for xml path('')), 1, 1, '') as pj_colores_ids, " +
		       "stuff((select '|' + m.color from SOL_ACC_PJ_LINEA_COLOR c join SOL_TEJIDOS_MAESTRO m on m.idrow = c.tejido where c.presupuesto_linea_id = t.ID order by c.lama for xml path(''), type).value('.', 'varchar(max)'), 1, 1, '') as pj_colores " +
		       "from SOL_PRESUPUESTOS_COLA_TIPO_2 t " +
		       "join SOL_PRESUPUESTOS_COLA_LINEAS l on l.id = t.IDROW " +
		       "left join SOL_ACC_PJ_MODALIDAD mo on mo.id = t.npj_modalidad_id " +
		       "left join SOL_ACC_PJ_VIAS vi on vi.id = t.npj_vias_id " +
		       "left join SOL_ACC_PJ_COLOR_MECANISMO cm on cm.id = t.npj_color_mecanismo_id " +
		       "left join SOL_ACC_PJ_POSICION_MANDO pm on pm.id = t.npj_posicion_mando_id " +
		       "left join SOL_ACC_PJ_RECOGIDA re on re.id = t.npj_recogida_id " +
		       "left join SOL_ACC_PJ_CONTRAPESO co on co.id = t.npj_contrapeso_id " +
		       "left join SOL_ACC_PJ_SOPORTE so on so.id = t.npj_soporte_id " +
		       "left join SOL_TEJIDOS_MAESTRO tj on tj.idrow = t.npj_tejido_id " +
		       "where t.npj_modalidad_id is not null and l.idrow = @idrow order by t.ID",
		(err, result) => {
			if (err == null) {
				res.status(200).send(result.recordset);
			} else {
				res.status(500).send({ message: err });
			}
		});
}

/* CAJÓN ZIP (sqlCajonZip): líneas tipo 6 del configurador nuevo de un presupuesto, para cargarlo en la cesta.
   Solo las que tienen la selección nueva (nzip_*): las filas antiguas de TIPO_6 (de 2021) no se pueden volver a grabar */
function budget_herunterladen_T6(req,res)
 {
 	if (!/^\d+$/.test(String(req.params.idrow))) {
 		return res.status(400).send({ message: 'idrow no válido' });
 	}
 	var idrow = parseInt(req.params.idrow);

 	new sql.Request()
 		.input('idrow', sql.Int, idrow)
 		/* con los nombres de cada opción, para la cesta (las columnas de siempre no los tienen todos) */
 		.query("select t.*, mc.nombre as zip_modelo, so.nombre as zip_soporte, sa.nombre as zip_salida, " +
 		       "cc.nombre as zip_color_cajon, cc.ral as zip_color_cajon_ral, cc.hex as zip_color_cajon_hex, " +
 		       "tm.nombre as zip_tipo_motor, mm.nombre as zip_motor, ma.nombre as zip_mando, gu.nombre as zip_guia, " +
 		       "cg.nombre as zip_color_guia, cg.ral as zip_color_guia_ral, cg.hex as zip_color_guia_hex, " +
 		       "co.nombre as zip_contrapeso, ck.nombre as zip_color_contrapeso, ck.ral as zip_color_contrapeso_ral, ck.hex as zip_color_contrapeso_hex, " +
 		       "la.nombre as zip_lacado, la.hex as zip_lacado_hex, tj.criterio as zip_criterio, " +
 		       /* sqlLeroy/41: códigos 48 de Leroy (tejido de la 913, motor y mando de su tabla de siempre) con los ids de hoy que
 		          guarda el alta. Vacíos en el resto de clientes */
 		       "case when t.tej_tipo_id > 0 and t.tej_color_id > 0 then isnull(dbo.AT_Tejido_color_codigoprov_Cliente(t.tej_tipo_id, p.cliente, t.tej_color_id), '') else '' end as codigoprov, " +
 		       "case when t.acc_modelo_id > 0 then isnull((select top 1 codigo_48 from SOL_ARTICULOS_ACCIONAMIENTOS_RADIO_TIPO_CLIENTE where modelo = t.acc_modelo_id and cliente = p.cliente), '') else '' end as zip_motor_48, " +
 		       "case when t.mando_id > 0 then isnull((select top 1 codigo_48 from SOL_ARTICULOS_ACCIONAMIENTOS_RADIO_TIPO_CLIENTE where id = t.mando_id and cliente = p.cliente order by case when modelo = t.acc_modelo_id then 0 else 1 end), '') else '' end as zip_mando_48 " +
 		       "from SOL_PRESUPUESTOS_COLA_TIPO_6 t " +
 		       "join SOL_PRESUPUESTOS_COLA_LINEAS l on l.id = t.idrow " +
 		       "join SOL_PRESUPUESTOS_COLA p on p.idrow = l.idrow " +
 		       "left join SOL_ACC_ZIP_MODELO_CAJON mc on mc.id = t.nzip_modelo_cajon_id " +
 		       "left join SOL_ACC_ZIP_SOPORTE so on so.id = t.nzip_soporte_id " +
 		       "left join SOL_ACC_ZIP_POSICION_SALIDA sa on sa.id = t.nzip_posicion_salida_id " +
 		       "left join SOL_ACC_ZIP_COLOR cc on cc.id = t.nzip_color_cajon_id " +
 		       "left join SOL_ACC_ZIP_TIPO_MOTOR tm on tm.id = t.nzip_tipo_motor_id " +
 		       "left join SOL_ACC_ZIP_MODELO_MOTOR mm on mm.id = t.nzip_modelo_motor_id " +
 		       "left join SOL_ACC_ZIP_MANDO ma on ma.id = t.nzip_mando_id " +
 		       "left join SOL_ACC_ZIP_GUIA gu on gu.id = t.nzip_guia_id " +
 		       "left join SOL_ACC_ZIP_COLOR cg on cg.id = t.nzip_color_guia_id " +
 		       "left join SOL_ACC_ZIP_CONTRAPESO co on co.id = t.nzip_contrapeso_id " +
 		       "left join SOL_ACC_ZIP_COLOR ck on ck.id = t.nzip_color_contrapeso_id " +
 		       "left join SOL_ACC_ZIP_LACADO la on la.id = t.nzip_lacado_id " +
 		       "left join SOL_TEJIDOS_MAESTRO tj on tj.idrow = t.nzip_tejido_id " +
 		       "where t.nzip_modelo_cajon_id is not null " +
 		       "and l.idrow = @idrow order by t.id",
 		(err, result) => {
 			if (err == null) {
 				res.status(200).send(result.recordset);
 			} else {
 				res.status(500).send({ message: err });
 			}
 		});
 }

function budget_entrega(req,res)
{
    var cliente = req.params.cliente;
    var entrega = req.params.entrega;

    if (cliente != null && entrega != null)
    {
     var query = "select idrow,month(fecha) as mes,fecha,referencia,estado,dias,refcliente,fec_validez from [solarmanes_dev].[dbo].[vw_cola_presupuestos] where cliente_entrega = "+entrega+" and cliente="+cliente;
     query += "group by idrow,fecha,referencia,estado,dias,refcliente,fec_validez order by fecha desc";
     
     ExecuteSQL(query,res);
    }
}

function budget_entrega_post(req,res)
{
    var cliente = req.body.Cliente;
    var entrega = req.body.Centro;
    var estado  = req.body.Estado;
    var desde   = req.body.Desde;
    var hasta   = req.body.Hasta;
    var numeropedido = req.body.NumeroPedido;
    var referencia = req.body.Referencia;
    var refcliente = req.body.RefCliente;

    if (cliente != null && entrega != null)
    {
     var query = "select idrow,month(fecha) as mes,fecha,referencia,estado,dias,refcliente,fec_validez";
     query += " from [solarmanes_dev].[dbo].[vw_cola_presupuestos] ";
     query += " where cliente_entrega = "+entrega+" and cliente="+cliente;
     query += " and fecha>='"+desde+"' and fecha<='"+hasta+"'";
     if (referencia != "")
     {
         query += " and referencia like '%"+referencia+"%'";
     }

     if (refcliente != "")
     {
        query += " and refcliente like '%"+refcliente+"%'";
     }

     query += " group by idrow,fecha,referencia,estado,dias,refcliente,fec_validez order by fecha desc";

     //console.log(query);
     ExecuteSQL(query,res);
    }
   
}


function budget_image(req,res){

    var idrow = req.params.idrow;

    var path_file = 'uploads/budget_pdf/' + idrow + '.pdf';

    if (path_file.indexOf(".pdf") == -1)
    {
        path_file += '.pdf';
    }
    //var path_file = './' + name;

   


    fs.exists(path_file, function(exists){

            if (exists){
               console.log("SEND FILE=" + path_file);
                //res.sendFile(path.resolve(path_file));
                var readStream = fs.createReadStream(path.resolve(path_file));
                readStream.pipe(res);
            } else {
                res.status(404).send({message: 'la imagen no existe'});
            }
    });



 }

 function budget_image2(req,res){

    var idrow = req.params.idrow;

    var path_file = 'uploads/budget_pdf/' + idrow + '.pdf';

    if (path_file.indexOf(".pdf") == -1)
    {
        path_file += '.pdf';
    }
    //var path_file = './' + name;

    


    fs.exists(path_file, function(exists){

            if (exists){
               console.log("SEND FILE=" + path_file);
                res.sendFile(path.resolve(path_file));
            } else {
                res.status(404).send({message: 'la imagen no existe'});
            }
    });

 }

 function budget_delete(req,res)
 {
	 	var idrow    = req.params.idrow;

        var request = new sql.Request();
        request.input('id',sql.Int,idrow);
        request.execute('sp_presupuesto_delete', 
        function(err, recordsets, returnValue) {

            if (err == null)
            {       
                if (recordsets.returnValue == null)
                {
                    res.status(500).send({message: 'KO'});
                }
                else
                {
                    res.status(200).send({message: 'OK'});
                }
            }
            else 
            {
                console.log(err);
                res.status(500).send({message: 'KO'});
            }
            });
 }


 
module.exports = {
	budget,
    budget_hinzu,
    budget_hinzu2,
    budget_entrega,
    budget_entrega_post,
    budget_image,
    budget_image2,
    budget_herunterladen_T1,
    budget_herunterladen_T2,
    budget_herunterladen_T3,
    budget_herunterladen_T4,
    budget_herunterladen_T7,
    budget_herunterladen_T6,
	budget_herunterladen_T3_ver,
	budget_herunterladen_T2_pj,
    budget_delete
}