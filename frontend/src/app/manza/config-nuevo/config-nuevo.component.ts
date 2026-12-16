import { Component, OnInit, ViewEncapsulation, ViewContainerRef, ViewChild, HostListener } from '@angular/core';
import { SMAPIService } from '../config/smapi.service';
import { CortinaTipo } from '../config/CortinaTipo';
import { ToastrService } from 'ngx-toastr';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
import { Router } from '@angular/router';
import { DesgloseComponent } from '../desglose/desglose.component';
import { HaruService } from '../../services/haru.service';
import { TranslationService } from 'src/app/services/translation.service';
import { HoneycombNuevoComponent } from '../honeycomb-nuevo/honeycomb-nuevo.component';
import { EnrollableNuevoComponent } from '../enrollable-nuevo/enrollable-nuevo.component';
import { CompacNuevoComponent } from '../compac-nuevo/compac-nuevo.component';
import { ZipNuevoComponent } from '../zip-nuevo/zip-nuevo.component';
import { VerticalNuevoComponent } from '../vertical-nuevo/vertical-nuevo.component';
import { JaponesNuevoComponent } from '../japones-nuevo/japones-nuevo.component';
import { AccConfiguradorService } from '../enrollable-nuevo/acc-configurador.service';
import {
  PerfilConfiguradorService, PerfilConfigurador, PERFIL_VACIO, ProductoPerfil, DocumentoPerfil,
  productoDe, motorNuevo, documentosDe
} from '../config/perfil-configurador.service';
import { PedirComo } from '../pedir-como/pedir-como.component';
import { ImpresionDocumentoComponent } from '../../shared/impresion-documento/impresion-documento.component';
/* Separación del configurador (fase 2): avisa a la entrada al cambiar de cliente con «Pedir como» */
import { ConfigContextoService } from '../config-entrada/config-contexto.service';

declare var $: any;

/*
 * Contenedor del configurador NUEVO (separación del configurador, fase 3).
 * Copia de config/config.component sin el configurador antiguo: solo monta los componentes *-nuevo,
 * solo muestra los productos con motor NUEVO en el perfil y da de alta siempre por /api/sm/acc_cfg.
 * La entrada (config-entrada) lo elige cuando el perfil del cliente tiene algún producto en NUEVO.
 * Se mantienen la carga de presupuestos (BudgetLoaded) y los previews de las líneas en formato antiguo,
 * que pueden venir de presupuestos guardados antes del cambio de motor.
 * Estilos (fase 4): los suyos, en config-nuevo.component.scss y todos bajo .cfg-v2, la clase de su propio
 * elemento (host). ViewEncapsulation.None para que lleguen a los hijos, sin salir de este contenedor.
 */
@Component({
  selector: 'manza-config-nuevo',
  templateUrl: './config-nuevo.component.html',
  styleUrls: ['./config-nuevo.component.scss'],
  providers: [SMAPIService],
  encapsulation: ViewEncapsulation.None,
  host: { 'class': 'cfg-v2' }
})
export class ConfigNuevoComponent implements OnInit {

  @ViewChild('staticModalAdd', { static: false }) public modal!: ModalDirective;
  @ViewChild("desgloseZIP", { static: false }) public desgloseZIP!: DesgloseComponent;
  @ViewChild("impresionFin", { static: false }) public impresionFin!: ImpresionDocumentoComponent;
  @ViewChild(HoneycombNuevoComponent, { static: false }) public honeycombNuevoRef!: HoneycombNuevoComponent;
  @ViewChild(EnrollableNuevoComponent, { static: false }) public enrollableNuevoRef!: EnrollableNuevoComponent;
  @ViewChild(CompacNuevoComponent, { static: false }) public compacNuevoRef!: CompacNuevoComponent;
  @ViewChild(ZipNuevoComponent, { static: false }) public zipNuevoRef!: ZipNuevoComponent;
  @ViewChild(VerticalNuevoComponent, { static: false }) public verticalNuevoRef!: VerticalNuevoComponent;
  @ViewChild(JaponesNuevoComponent, { static: false }) public japonesNuevoRef!: JaponesNuevoComponent;

  /* Perfil del configurador del cliente (sqlPerfiles): productos, motor, nombres, documentos y parámetros.
     Mientras carga (o si falla) es el estándar: motor antiguo y sin documentos */
  perfilCfg: PerfilConfigurador = PERFIL_VACIO;

  /* "Pedir como cliente" (PLAN_PEDIR_COMO_CLIENTE.md): cliente y tienda elegidos por un interno con permiso.
     null = Solarmanes. Se guarda en sessionStorage (sobrevive a recargar, no a cerrar la pestaña) */
  comoActual: PedirComo | null = null;
  panelComo = false;
  /* Los componentes de producto leen el cliente al arrancar: al cambiar de cliente se vuelven a crear */
  mostrarProductos = true;
  private readonly CLAVE_COMO = 'pedirComo';

  /* Solo internos con el permiso config_como_cliente (los administradores, siempre) */
  get puedePedirComo(): boolean {
    if (!this.isInterno || !this.currentUser) { return false; }
    const permisos: string[] = this.currentUser.permisos || [];
    return this.currentUser.isAdmin === true || permisos.includes('config_como_cliente');
  }

  /* Usuario para las promociones: el de la tienda elegida; sin tienda, ninguno; si no, el del login */
  get usuarioPromocion(): any {
    if (this.comoActual) { return this.comoActual.tienda ? this.comoActual.tienda.usuario : null; }
    return this.currentUser ? this.currentUser.user : null;
  }

  /* Motor de cada producto según el perfil (motor NUEVO = listas de Productos). false = el de siempre */
  accNuevo: boolean = false;   // enrollable (tipo 1)
  miniNuevo: boolean = false;  // Solar Mini (tipo 4)
  zipNuevo: boolean = false;   // Cajón ZIP, producto propio (tipo 6)
  verNuevo: boolean = false;   // vertical (tipo 3)
  pjNuevo: boolean = false;    // panel japonés (tipo 2)
  hcNuevo: boolean = false;    // HoneyComb nueva (tipo 7, sql/sqlHoney/31-36)

  editingItem: CortinaTipo | null = null;

  hayBorrador: boolean = false;
  private vRef: ViewContainerRef;

  PJ_SoporteTotal = 0;

  public buildItems: Array<any> = [];

  Idioma = "ES";

  Cliente = "-1";
  SubCliente = "2";

  get esLeroy(): boolean {
    return this.Cliente == "1" || this.Cliente == "5";
  }

  /* Logo de la cabecera (parámetro "logo" del perfil) */
  get logo(): string {
    return (this.perfilCfg.parametros && this.perfilCfg.parametros['logo']) || (this.esLeroy ? 'LM' : 'SM');
  }

  /* Marca de la barra superior (rediseño, decisión J): el cliente efectivo. null = interno sin «Pedir como»
     (solo sale SOLARMANES con el usuario); si no, el cliente y su tienda, y al lado SOLARMANES / Proveedor */
  get marcaCliente(): { titulo: string, sub: string } | null {
    if (this.comoActual) {
      return { titulo: this.comoActual.descripcion, sub: this.comoActual.tienda ? this.comoActual.tienda.nombre : '' };
    }
    if (this.isInterno || this.Cliente == '4') { return null; }
    return { titulo: this.esLeroy ? 'LEROY MERLIN' : (this.nombreCentroEmp || this.nombreCentro), sub: this.nombreCentro };
  }

  /* Nombre del usuario interno bajo SOLARMANES */
  get usuarioInterno(): string {
    return this.nombreCentroEmp || this.UserName || '';
  }

  /* Pantalla del configurador (no las listas de pedidos o presupuestos): promoción y pestañas de producto */
  get enConfigurador(): boolean {
    return !(this.bConfigurador == 1 || this.bConfigurador == 2 || this.bConfigurador == 3);
  }

  /* Promoción cerrada con el aspa (hasta recargar la página) */
  promoCerrada = false;

  /* ---------- Columna izquierda: foto de ambiente y documentación (rediseño, fase 3) ---------- */

  /* Fotos de ambiente por tipo de producto (sqlFotosAmbiente/01), se suben en Configuración → Productos */
  fotosProducto: { [tipo: number]: { version: number; pie: string; pie_pt: string } } = {};

  private cargarFotosProducto(): void {
    this.accConfigurador.fotosProductos().subscribe(
      lista => {
        const fotos = {};
        (lista || []).forEach(f => { fotos[f.tipo] = f; });
        this.fotosProducto = fotos;
      },
      () => { this.fotosProducto = {}; }
    );
  }

  get fotoActual(): { url: string; pie: string } | null {
    const f = this.fotosProducto[this.TipoCortina];
    if (!f) { return null; }
    const pie = String(this.Idioma).toLowerCase() === 'pt' ? (f.pie_pt || f.pie) : f.pie;
    return { url: this.accConfigurador.urlFotoProducto(this.TipoCortina, f.version), pie: pie || '' };
  }

  /* Documentos del perfil para el producto elegido (Cotas, Componentes, Instrucciones...) */
  get documentosProducto(): DocumentoPerfil[] {
    /* El enrollable nuevo es siempre subtipo 1: los del subtipo 2 (Cajón ZIP del enrollable antiguo) no van aquí;
       en el configurador nuevo el cajón es un producto propio (tipo 6) con sus documentos (sqlPerfiles/18) */
    if (Number(this.TipoCortina) === 1) {
      return documentosDe(this.perfilCfg, this.TipoCortina, 1);
    }
    return documentosDe(this.perfilCfg, this.TipoCortina);
  }

  /* Con foto o con documentos sale la columna izquierda; si no, el formulario ocupa todo el ancho */
  get conColumnaVisual(): boolean {
    /* en Express no hay foto ni documentación: el producto a todo el ancho (fase 7) */
    return this.modoCfg !== 'express' && (!!this.fotoActual || this.documentosProducto.length > 0);
  }

  /* Nombre del producto elegido, el del perfil (Solar Mini o Compac según el cliente) */
  get nombreProducto(): string {
    const p = this.productosVisibles.find(x => x.tipo == this.TipoCortina);
    return p ? p.nombre : '';
  }

  /* Documentos de la barra superior (p. ej. la tarifa en PDF de Leroy) */
  get documentosBarra(): DocumentoPerfil[] {
    if (this.perfilCfg.documentos && this.perfilCfg.documentos.length > 0) {
      return this.perfilCfg.documentos;
    }
    if (this.esLeroy) {
      return [{ subtipo: null, etiqueta: 'TARIFA', url: 'assets/pdf/tarifa_leroy_2025_es.pdf', icono: null }];
    }
    return [];
  }

  /* Botones de producto: los visibles del perfil que además tiene el usuario (prod_N), en el orden del perfil */
  get productosVisibles(): ProductoPerfil[] {
    const lista = (this.perfilCfg && this.perfilCfg.productos && this.perfilCfg.productos.length > 0)
      ? this.perfilCfg.productos
      : PERFIL_VACIO.productos;
    /* En este contenedor solo los productos con motor NUEVO: los que sigan en ANTIGUO no se muestran */
    return lista.filter(p => this.productos['prod_' + p.tipo] && motorNuevo(this.perfilCfg, p.tipo));
  }


  UserName = "";
  loading = false;
  height = 700;
  Logged = false;
  success = 1;
  currentUser: any = null;
  nombreCentro = "";
  nombreCentroEmp = "";
  nombreCliente = "";
  codeCentro = "-1";
  isInterno: boolean = false;
  ambito = "";
  model = {
    username: "",
    password: "",
    gettoken: "true",
    ambito: "E"
  };

  Global_Visualizar_C1_Parciales = true;
  Tipo1_Desglose = false;
  Tipo2_Desglose = false;
  Tipo3_Desglose = false;

  ReferenciaTienda = "";
  Accesorios_Enrollables = "48381445";
  Accesorios_Japones = "48381452";
  Accesorios_Verticales = "48381466";

  Promocion = 0;
  Promocion_Mensaje = "";
  Promocion_Desde = new Date();
  Promocion_Hasta = new Date();
  Promocion_Coef1 = 0;
  Promocion_Coef2 = 0;
  Promocion_Banner = "";

  FechaEntregaPedido = new Date();
  TotalCesta = 0;
  TotalCestaC1 = "";
  TransmitOK = 0;
  isCopied1 = false;
  bConfigurador = 0;
  bEjecucion = 0;
  NumeroCortinas = 0;
  esCadena = 0;
  esCadenaExt = -1;
  AlturaCadena = 0;
  TipoCortina = 1;
  SubTipoCortina = 1;
  btnPresupuesto = 0;
  btnPedido = 0;
  modoFinalizar = ''; // 'pedido', 'presupuesto' o '' (las dos opciones)
  /* Tipo de documento elegido al principio (rediseño, fase 6, decisión B): Pedido al entrar */
  tipoDoc: 'pedido' | 'presupuesto' = 'pedido';
  /* Configurador Visual o Express (rediseño, fase 7); se recuerda en el navegador */
  modoCfg: 'visual' | 'express' = 'visual';
  nuevoPreguntando = false;
  // Último documento enviado desde la ventana de finalizar, para poder imprimirlo
  docEnviado: 'pedido' | 'presupuesto' | '' = '';
  idDocumento = 0;
  verImpresion = false;
  alertShow = false;
  alertMsg = "";
  idLinea = "";

  public Cesta: Array<CortinaTipo> = [];
  public CestaPrecios: Array<CortinaTipo> = [];

  public NumeroPedido: string = "";
  public Ancho: string = "";
  public Alto: string = "";
  public Cantidad: string = "1";

  public ID_Quiero: boolean = false;
  public ID_Imagen: string = "";

  public Clientes: Array<any> = [];

  Tipo1_AnchoMaximo = -1;
  Tipo1_Opacidad = '';

  /* ResourceUrl: va al [src] de un iframe (con bypassSecurityTrustUrl Angular da el error "Required a safe ResourceURL") */
  public linkDocument: any = this.domSanitizer.bypassSecurityTrustResourceUrl("about:blank");

  CodigoProv = "";
  CodigoProv2 = "";
  CodigoProv31 = "";
  CodigoProv32 = "";
  CodigoProv2_2 = "";
  CodigoProv2_3 = "";
  CodigoProv2_4 = "";
  CodigoProv2_5 = "";

  /* Productos que se pueden configurar = casillas del usuario (prod_N) Y visibles en el perfil.
     Lo calcula recalcularProductos() cada vez que llega una de las dos cosas */
  productos = {
    prod_1: false,
    prod_2: false,
    prod_3: false,
    prod_4: false,
    prod_6: false,
    prod_7: false
  };

  /* Casillas del usuario: internos, todas; clientes, las de CLIENTES_USERS (userinfo) */
  private productosUsuario = {
    prod_1: false,
    prod_2: false,
    prod_3: false,
    prod_4: false,
    prod_6: false,
    prod_7: false
  };


  constructor(
    private service: SMAPIService,
    public toaster: ToastrService,
    vRef: ViewContainerRef,
    private domSanitizer: DomSanitizer,
    private serviceHaru: HaruService,
    private router: Router,
    private translation: TranslationService,
    private accConfigurador: AccConfiguradorService,
    private perfilConfigurador: PerfilConfiguradorService,
    private configContexto: ConfigContextoService
  ) {
    this.vRef = vRef;
  }

  FormatC1(value: string) {
    var mult = 100;
    var rvalue = parseFloat(value).toFixed(2);
    var fvalue = Number(mult) * Number(rvalue);
    var strValue = fvalue.toString();
    var retValue = "C1 " + "0".repeat(7 - strValue.length) + strValue;
    return retValue;
  }

  ngAfterViewInit() {
    this.loadPromotionData();
  }

  ngOnInit(): any {
    this.hayBorrador = !!localStorage.getItem('pedido_borrador');
    this.modoCfg = localStorage.getItem('cfg_modo') === 'express' ? 'express' : 'visual';
    this.GetIdioma();
    this.Logged = this.CheckIfLogged();
    this.restaurarComo();
    this.cargarPerfil();
    this.cargarFotosProducto();
  }

  /* ---------- Pedir como cliente ---------- */

  private restaurarComo(): void {
    if (!this.puedePedirComo) { sessionStorage.removeItem(this.CLAVE_COMO); return; }
    const guardado = sessionStorage.getItem(this.CLAVE_COMO);
    if (!guardado) { return; }
    try { this.ponerComo(JSON.parse(guardado)); } catch (e) { sessionStorage.removeItem(this.CLAVE_COMO); }
  }

  /* Elección del panel: cliente + tienda (o sin tienda), o null para volver a Solarmanes */
  elegirComo(sel: PedirComo | null): void {
    this.panelComo = false;
    const igual = JSON.stringify(sel) === JSON.stringify(this.comoActual);
    if (igual) { return; }
    if (this.Cesta.length > 0 && !confirm('Al cambiar de cliente o de tienda se vacía la cesta (sus precios son de otra tarifa). ¿Continuar?')) { return; }
    this.Cesta = [];
    this.CalculaTotalCesta();
    if (sel) { sessionStorage.setItem(this.CLAVE_COMO, JSON.stringify(sel)); } else { sessionStorage.removeItem(this.CLAVE_COMO); }
    this.ponerComo(sel);
    this.cargarPerfil();
    this.Promocion = 0;
    this.Promocion_Banner = '';
    this.loadPromotionData();
    /* se vuelven a crear los componentes de producto con el cliente nuevo */
    this.mostrarProductos = false;
    setTimeout(() => this.mostrarProductos = true);
    /* La entrada vuelve a decidir el contenedor: el cliente elegido puede ir con el otro */
    this.configContexto.avisarCambioCliente();
  }

  /* Cambia cliente, centro, usuario, nombre y casillas de producto (sin recargar nada) */
  private ponerComo(sel: PedirComo | null): void {
    this.comoActual = sel;
    const todos = { prod_1: true, prod_2: true, prod_3: true, prod_4: true, prod_6: true, prod_7: true };
    if (!sel) {
      this.Cliente = '4';
      this.codeCentro = '4';
      this.nombreCentro = 'Solarmanes';
      this.UserName = this.currentUser.user || this.currentUser.username || '';
      this.productosUsuario = todos;
    } else {
      this.Cliente = String(sel.cliente);
      this.codeCentro = sel.tienda ? String(sel.tienda.centro) : '-1';
      this.nombreCentro = sel.tienda ? sel.tienda.nombre : sel.descripcion;
      this.UserName = sel.tienda ? String(sel.tienda.usuario) : '';
      const t = sel.tienda;
      this.productosUsuario = t
        ? { prod_1: !!t.prod_1, prod_2: !!t.prod_2, prod_3: !!t.prod_3, prod_4: !!t.prod_4, prod_6: !!t.prod_6, prod_7: !!t.prod_7 }
        : todos;
    }
    this.recalcularProductos();
  }

  /* Perfil del cliente (sqlPerfiles): decide los productos visibles, el motor de cada uno, los nombres, los
     documentos y los parámetros. Ante cualquier error queda el estándar (motor antiguo, sin extras) */
  cargarPerfil(): void {
    this.aplicarPerfil(PERFIL_VACIO);
    if (!(parseInt(this.Cliente, 10) > 0)) { return; }
    this.perfilConfigurador.perfil(this.Cliente).subscribe(p => this.aplicarPerfil(p));
  }

  private aplicarPerfil(p: PerfilConfigurador): void {
    this.perfilCfg = p;
    this.accNuevo = motorNuevo(p, 1);
    this.pjNuevo = motorNuevo(p, 2);
    this.verNuevo = motorNuevo(p, 3);
    this.miniNuevo = motorNuevo(p, 4);
    this.zipNuevo = motorNuevo(p, 6);
    this.hcNuevo = motorNuevo(p, 7);
    this.recalcularProductos();
  }

  /* prod_N = casilla del usuario Y producto visible en el perfil */
  private recalcularProductos(): void {
    [1, 2, 3, 4, 6, 7].forEach(tipo => {
      const enPerfil = productoDe(this.perfilCfg, tipo);
      const enUsuario = !!this.productosUsuario['prod_' + tipo];
      this.productos['prod_' + tipo] = enPerfil ? (enUsuario && enPerfil.visible) : enUsuario;
    });
    /* Si el producto elegido no está entre los visibles (p. ej. el enrollable en ANTIGUO y solo el Cajón ZIP
       en NUEVO), se abre el primero visible: si no, el formulario saldría vacío */
    const visibles = this.productosVisibles;
    if (visibles.length > 0 && !visibles.some(p => p.tipo == this.TipoCortina)) {
      this.Tipo(visibles[0].tipo);
    }
  }

  ChangeUser() {
    localStorage.removeItem('currentUser');
    localStorage.removeItem('registerDate');
    this.nombreCentro = "";
    this.codeCentro = "-1";
    this.success = 1;
    this.Logged = false;
  }

  CheckIfLogged() {
    let user = localStorage.getItem('currentUser');
    if (user != null) {
      this.currentUser = JSON.parse(user);
      if (this.currentUser != null) {
        if (this.currentUser.integracion > 0) {
          return false;
        }
        if (this.currentUser) {
          this.ambito = this.currentUser.ambito;
        }

        const isInterno = (this.currentUser.tipo !== 'cliente') && (
                          this.currentUser.tipo === 'interno' ||
                          this.currentUser.ambito === 'I' ||
                          this.currentUser.isAdmin === true ||
                          localStorage.getItem('tipoUsuario') === 'interno');

        this.isInterno = isInterno;

        if (isInterno) {
          this.UserName = this.currentUser.user || this.currentUser.username || '';
          this.nombreCentro = 'Solarmanes';
          this.codeCentro = '4';
          this.Cliente = '4';
          this.nombreCentroEmp = this.currentUser.descsubemp || this.currentUser.nombre || this.currentUser.name || 'Solarmanes';

          // Usuarios internos (admin y empleados): todas las casillas; lo que se ve lo limita el perfil
          this.productosUsuario = {
            prod_1: true,
            prod_2: true,
            prod_3: true,
            prod_4: true,
            prod_6: true,
            prod_7: true
          };
          this.recalcularProductos();
          return true;
        }

        this.nombreCentro = this.currentUser.name || '';
        this.codeCentro = (this.currentUser.code !== undefined && this.currentUser.code !== null) ? String(this.currentUser.code) : "-1";
        this.nombreCentroEmp = this.currentUser.descsubemp || '';
        this.Cliente = String(this.currentUser.emp || 1);
        this.UserName = String(this.currentUser.user || '');

        if ('emp' in this.currentUser && this.currentUser.emp == -1) {
          this.nombreCentroEmp = this.currentUser.name;
          this.codeCentro = "4";
          this.Cliente = "4";
        } else if ('nombre' in this.currentUser && !this.nombreCentroEmp) {
          this.nombreCentroEmp = this.currentUser.nombre;
        }

        if (this.esLeroy) {
          this.productosUsuario.prod_1 = true;
          this.productosUsuario.prod_2 = true;
          this.productosUsuario.prod_3 = true;
          this.productosUsuario.prod_4 = true;
          this.productosUsuario.prod_7 = true;
          this.productos.prod_1 = true;
          this.productos.prod_2 = true;
          this.productos.prod_3 = true;
          this.productos.prod_4 = true;
          this.productos.prod_7 = true;
        }

        this.loadInfoUser();
        return true;
      } else {
        return false;
      }
    } else {
      this.currentUser = null;
      this.nombreCentro = "";
      this.codeCentro = "-1";
      return false;
    }
  }

  loadPromotion() {
    const cli = (this.Cliente && parseInt(this.Cliente, 10) > 0) ? this.Cliente : (this.currentUser ? String(this.currentUser.emp) : '1');
    const usr = this.usuarioPromocion || (this.currentUser ? this.currentUser.user : null);
    if (!usr) return;
    this.service.getdatosPromocion(cli, usr).subscribe(
      data => {
        if (data && data.length > 0) {
          this.Promocion_Desde = data[0].desde;
          this.Promocion_Hasta = data[0].hasta;
          this.Promocion_Coef1 = data[0].promocion_coeficiente;
          this.Promocion_Coef2 = data[0].promocion_coeficiente2;
          this.Promocion_Mensaje = data[0].promocion_mensaje;
          this.Promocion_Banner = data[0].imagen_banner
            ? this.service.urlService + '/api/sm' + data[0].imagen_banner
            : '';
        }
      },
      error => { console.log(error); }
    );
  }

  loadInfoUser() {
    if (!this.UserName) {
      return;
    }
    this.service.getUserInfo(this.UserName).subscribe(
      data => {
        if (data && data.length > 0) {
          this.productosUsuario.prod_1 = !!data[0].prod_1;
          this.productosUsuario.prod_2 = !!data[0].prod_2;
          this.productosUsuario.prod_3 = !!data[0].prod_3;
          this.productosUsuario.prod_4 = !!data[0].prod_4;
          this.productosUsuario.prod_6 = !!data[0].prod_6;
          this.productosUsuario.prod_7 = !!data[0].prod_7;

          this.productos.prod_1 = !!data[0].prod_1;
          this.productos.prod_2 = !!data[0].prod_2;
          this.productos.prod_3 = !!data[0].prod_3;
          this.productos.prod_4 = !!data[0].prod_4;
          this.productos.prod_6 = !!data[0].prod_6;
          this.productos.prod_7 = !!data[0].prod_7;
          this.recalcularProductos();
        }
      },
      error => {
        console.log(error);
        if (error.status == 500) {
          alert("NO HAY CONEXION CON EL SERVIDOR");
        }
      }
    );

  }

  loadPromotionData() {
    const usr = this.usuarioPromocion || (this.currentUser ? this.currentUser.user : null);
    if (!usr) {
      this.Promocion = 0;
      return;
    }
    const cli = (this.Cliente && parseInt(this.Cliente, 10) > 0) ? this.Cliente : (this.currentUser ? String(this.currentUser.emp) : '1');
    this.service.getPromocionActiva(cli, usr).subscribe(
      data => {
        if (!data || data.length === 0 || data[0].existe == 0) {
          this.Promocion = 0;
          this.Promocion_Banner = "";
        } else {
          this.Promocion = 1;
          this.loadPromotion();
        }
      },
      error => {
        console.log(error);
        this.Promocion = 0;
      }
    );
  }

  CheckAnchoMax() {
    if (this.TipoCortina == 1) {
      if (this.Tipo1_AnchoMaximo > 100) {
        if (parseInt(this.Ancho) > this.Tipo1_AnchoMaximo) {
          this.Ancho = this.Tipo1_AnchoMaximo.toString();
          var message: string = this.translation.get("NO PUEDE INTRODUCIR UN ANCHO SUPERIOR AL ANCHO MÁXIMO DE");
          message += ' ' + this.Tipo1_AnchoMaximo.toString();
          this.toaster.warning(message, 'ATENCION');
        }
      }
      if (parseInt(this.Ancho) < 30) {
        var message: string = this.translation.get("NO PUEDE INTRODUCIR UN ANCHO INFERIOR AL ANCHO MÍNIMO DE");
        this.Ancho = "100";
        this.toaster.warning(message, 'ATENCION');
      }
      if (parseInt(this.Alto) < 30) {
        var message: string = this.translation.get("NO PUEDE INTRODUCIR UN ALTO INFERIOR AL ALTO MÍNIMO DE");
        this.Alto = "100";
        this.toaster.warning(message, 'ATENCION');
      }
    }
  }

  GetValues() {
    if (parseInt(this.idLinea) > 0) {
      let url = this.service.urlService + "/api/lm/prices_values/" + this.idLinea + "/" + this.TipoCortina;
      this.service.HTTP_Get(url).subscribe(
        data => { this.buildItems = data; },
        error => { console.log(error.message); }
      );
    }
  }

  View(value) {
    if (value == 1) {
      this.linkDocument = this.domSanitizer.bypassSecurityTrustResourceUrl("/assets/images/japones_croquis.pdf");
    }
    if (value == 2) {
      this.linkDocument = this.domSanitizer.bypassSecurityTrustResourceUrl("/assets/images/verticales_iconos.pdf");
    }
    if (value == 3) {
      this.linkDocument = this.domSanitizer.bypassSecurityTrustResourceUrl("/assets/images/croquis-panel-japones.jpg");
    }
    if (value == 4) {
      this.linkDocument = this.domSanitizer.bypassSecurityTrustResourceUrl("/assets/images/croquis-cortina-vertical.jpg");
    }
  }

  CalculaTotalCesta() {
    var c1_sum = "";
    var c2_sum = "";
    var c3_sum = "";
    var c4_sum = "";
    var c5_sum = "";
    var c6_sum = "";
    var c7_sum = "";
    var c8_sum = "";

    var c1_step = '';
    this.TotalCesta = 0;
    this.FechaEntregaPedido = new Date();

    for (var pos = 0; pos < this.Cesta.length; pos++) {
      this.TotalCesta += this.Cesta[pos].getTotal();


      var FechaEntrega = this.Cesta[pos].getFechaEntrega();
      if (FechaEntrega != null) {
        var strfecha = FechaEntrega.split('/');
        if (strfecha.length == 3) {
          var d1 = parseInt(strfecha[0]);
          var m1 = parseInt(strfecha[1]) - 1;
          var y1 = parseInt(strfecha[2]);
          var fecha = new Date(y1, m1, d1);
          if (fecha > this.FechaEntregaPedido) {
            this.FechaEntregaPedido = fecha;
          }
        }
      }

      if (this.Cesta[pos].TipoCortina == 1) { c1_step = this.Cesta[pos].precios.T1_PVP_C1; }
      if (this.Cesta[pos].TipoCortina == 2) { c1_step = this.Cesta[pos].precios.T2_PVP_C1; }
      if (this.Cesta[pos].TipoCortina == 3) { c1_step = this.Cesta[pos].precios.T3_PVP_C1; }
      if (this.Cesta[pos].TipoCortina == 4) { c1_step = this.Cesta[pos].precios.T4_PVP_C1; }
      if (this.Cesta[pos].TipoCortina == 7) { c1_step = this.Cesta[pos].precios.T7_PVP_C1; }
      if (this.Cesta[pos].TipoCortina == 6) { c1_step = this.Cesta[pos].precios.T6_PVP_C1; }

      if (pos == 0) { c1_sum = c1_step; }
      if (pos == 1) { c2_sum = c1_step; }
      if (pos == 2) { c3_sum = c1_step; }
      if (pos == 3) { c4_sum = c1_step; }
      if (pos == 4) { c5_sum = c1_step; }
      if (pos == 5) { c6_sum = c1_step; }
      if (pos == 6) { c7_sum = c1_step; }
      if (pos == 7) { c8_sum = c1_step; }
    }

    this.NumeroCortinas = this.TotalSum();
    this.TotalCestaC1 = "";
    this.service.getSum(c1_sum, c2_sum, c3_sum, c4_sum, c5_sum, c6_sum, c7_sum, c8_sum).subscribe(
      data => { this.TotalCestaC1 = data[0].res; },
      error => { this.toaster.error(error.message); }
    );
  }

  /* El documento va siempre por el configurador nuevo (POST /api/sm/acc_cfg/pedido) */
  ProcesarPedido() {
    if (confirm("¿Desea Transmitir el Pedido?")) {
      this.btnPedido = 1;
      this.btnPresupuesto = 1;
      this.ProcesarPedidoAcc();
    }
  }

  /* Alta del pedido con el configurador nuevo (POST /api/sm/acc_cfg/pedido): de momento solo enrollables del flujo nuevo */
  ProcesarPedidoAcc() {
    this.accConfigurador.altaPedido(this.Cesta, this.ReferenciaTienda, this.Cliente).subscribe(
      data => {
        this.NumeroPedido = data.referencia;
        this.DocumentoEnviado('pedido', data);
        this.TransmitOK = 1;
        this.toaster.success('Agregado PEDIDO Satisfactoriamente', 'Agregar Pedido');
      },
      error => {
        this.NumeroPedido = "ERROR";
        this.TransmitOK = -1;
        this.toaster.error((error && error.error && error.error.message) || 'NO Ha sido posible agregar el PEDIDO al Sistema', 'Agregar Pedido');
      }
    );
  }

  /* Alta del presupuesto con el configurador nuevo (POST /api/sm/acc_cfg/presupuesto): solo enrollables del flujo nuevo */
  ProcesarPresupuestoAcc() {
    this.accConfigurador.altaPresupuesto(this.Cesta, this.ReferenciaTienda, this.Cliente).subscribe(
      data => {
        this.NumeroPedido = data.referencia;
        this.DocumentoEnviado('presupuesto', data);
        this.TransmitOK = 1;
        this.toaster.success('Agregado PRESUPUESTO Satisfactoriamente', 'Agregar PRESUPUESTO');
      },
      error => {
        this.NumeroPedido = "ERROR";
        this.TransmitOK = -1;
        this.toaster.error((error && error.error && error.error.message) || 'NO Ha sido posible agregar el PRESUPUESTO al Sistema', 'Agregar PRESUPUESTO');
      }
    );
  }

  /* Prepara la ventana de finalizar. Con modo 'pedido' o 'presupuesto' solo se ve ese botón;
     sin modo (FINALIZAR de la barra superior) se ven los dos */
  ShowBtns(modo?: string) {
    this.modoFinalizar = modo === 'pedido' || modo === 'presupuesto' ? modo : '';
    this.btnPedido = modo === 'presupuesto' ? 1 : 0;
    this.btnPresupuesto = modo === 'pedido' ? 1 : 0;
    this.TransmitOK = 0;
    this.docEnviado = '';
    this.idDocumento = 0;
    this.verImpresion = false;
  }

  /* Guarda qué se ha enviado y su IDROW (idPedido en la respuesta del alta) para el botón IMPRIMIR */
  DocumentoEnviado(doc: 'pedido' | 'presupuesto', data: any) {
    this.docEnviado = doc;
    this.idDocumento = Number(data && data.idPedido) || 0;
    this.verImpresion = false;
  }

  /* Abre el visor de impresión con el documento recién enviado, en el sitio del resumen */
  ImprimirEnviado() {
    if (!this.docEnviado || !(this.idDocumento > 0) || !this.impresionFin) { return; }
    this.verImpresion = true;
    this.impresionFin.cargar(this.docEnviado, this.idDocumento);
  }

  /* Al cerrar la ventana de finalizar se descarta el PDF cargado */
  CerrarImpresion() {
    if (this.impresionFin) { this.impresionFin.limpiar(); }
    this.verImpresion = false;
  }

  /* El documento va siempre por el configurador nuevo (POST /api/sm/acc_cfg/presupuesto) */
  ProcesarPresupuesto() {
    if (confirm("¿Desea Guardar el documento como Presupuesto?")) {
      this.btnPedido = 1;
      this.btnPresupuesto = 1;
      this.ProcesarPresupuestoAcc();
    }
  }

  Next(e, current) {
    if (current.focus) {
      current.focus();
    }
  }

  /* «Pedido en curso» (rediseño, fase 5): la cesta es una tabla bajo el configurador; «Ver cesta» baja hasta ella */
  VerPedido() {
    this.bConfigurador = 0;
    this.CalculaTotalCesta();
    setTimeout(() => this.irA('cfg-pedido'), 0);
  }

  VerConfigurador() {
    this.bConfigurador = 0;
  }

  VerPedidos() {
    this.bConfigurador = 3;
  }

  VerPresupuestos() {
    this.bConfigurador = 2;
  }

  /* ---------- «Pedido en curso» (rediseño, fase 5, decisión C) ---------- */
  detalleLineas: any[] = [];
  lineaArmada: any = null;
  private relojArmada: any = null;
  lineaResaltada: any = null;

  private irA(id: string): void {
    const el = document.getElementById(id);
    if (!el) { return; }
    /* justo bajo la cabecera fija (barra superior + barra del documento con las pestañas) */
    const barra = document.querySelector('.cfg-v2 .cfg-barra');
    const alto = barra ? barra.getBoundingClientRect().bottom : 0;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.pageYOffset - alto - 12, behavior: 'smooth' });
  }

  get numeroEditando(): number { return this.editingItem ? this.Cesta.indexOf(this.editingItem) + 1 : 0; }

  /* Nombre del producto (el del perfil, si lo tiene) */
  nombreLinea(item: any): string {
    const p = this.productosVisibles.find(x => x.tipo == item.TipoCortina);
    if (p) { return p.nombre; }
    return ({ 1: 'Enrollable', 2: 'Panel japonés', 3: 'Vertical', 4: 'Solar Mini', 6: 'Cajón ZIP', 7: 'HoneyComb' } as any)[item.TipoCortina] || '';
  }

  /* Tejido y color de la línea (el Solar Mini antiguo los guarda en com_) */
  tejidoLinea(item: any): string {
    const tipo = item.tej_tipo_text || item.com_tej_tipo_text || '';
    const color = item.tej_color_text || item.com_tej_color_text || '';
    return [tipo, color].filter(x => !!x).join(' · ');
  }

  /* Lo que lleva aparte del tejido: modalidad, accionamiento, perfil... */
  extraLinea(item: any): string {
    const pj = item.pj || {}, ver = item.ver || {}, zip = item.zip || {};
    switch (Number(item.TipoCortina)) {
      case 1: return [item.acc_tipo_text, item.acc_marca_text, item.acc_posicion_text].filter(x => !!x).join(' · ');
      case 2: return item.npj ? [pj.modalidad, pj.vias].filter(x => !!x).join(' · ') : '';
      case 3: return item.nver ? [ver.tipo, ver.modalidad, ver.accionamiento].filter(x => !!x).join(' · ') : '';
      case 4: return [item.com_acc_tipo_text || item.acc_tipo_text, item.com_acc_posicion_text].filter(x => !!x).join(' · ');
      case 6: return [zip.modelo, zip.tipoMotor].filter(x => !!x).join(' · ');
      case 7: return [item.color_perfil_text, item.hc_accionamiento_text].filter(x => !!x).join(' · ');
    }
    return '';
  }

  /* Como en las tarjetas: solo tejido del panel son lamas; la vertical inclinada, espacio y alturas */
  medidasLinea(item: any): string {
    const pj = item.pj || {}, ver = item.ver || {};
    if (item.npj && pj.modalidadCodigo === 'SOLO_TEJIDO') { return pj.numLamas + ' × ' + pj.anchoPortatela + ' × ' + pj.altoLama; }
    if (item.nver && ver.tipoCodigo === 'INCLINADA') { return item.ancho + ' · ' + ver.altoMin + '-' + ver.altoMax; }
    if (item.ancho > 0 && item.alto > 0) { return item.ancho + ' × ' + item.alto; }
    if (item.ancho > 0) { return String(item.ancho); }
    return item.alto > 0 ? String(item.alto) : '';
  }

  unidadesLinea(item: any): string {
    const pj = item.pj || {}, ver = item.ver || {};
    const n = Number(item.cantidad || item.PJ_Cantidad_1 || item.PV_Cantidad_1 || 0);
    if (item.npj && pj.modalidadCodigo === 'SOLO_RIEL') { return n + (n === 1 ? ' riel' : ' rieles'); }
    if (item.nver && ver.modalidadCodigo === 'SOLO_TEJIDO') { return n + (n === 1 ? ' lama' : ' lamas'); }
    if (item.nver && ver.modalidadCodigo === 'SOLO_MECANISMO') { return n + (n === 1 ? ' riel' : ' rieles'); }
    return String(n);
  }

  importeLinea(item: any): number { return item && item.getTotal ? Number(item.getTotal()) || 0 : 0; }
  c1Linea(item: any): string { return item && item.precios ? item.precios['T' + item.TipoCortina + '_PVP_C1'] || '' : ''; }

  /* Las líneas en formato antiguo (de presupuestos viejos) no se pueden cargar en los productos nuevos */
  editableLinea(item: any): boolean {
    switch (Number(item.TipoCortina)) {
      case 1: return !!item.nacc;
      case 2: return !!item.npj;
      case 3: return !!item.nver;
      case 4: return !!item.nmini;
      case 6: return !!item.nzip;
      case 7: return true;
    }
    return false;
  }

  verDetalleLinea(item: any): boolean { return this.detalleLineas.indexOf(item) >= 0; }
  cambiarDetalleLinea(item: any): void {
    const i = this.detalleLineas.indexOf(item);
    if (i >= 0) { this.detalleLineas.splice(i, 1); } else { this.detalleLineas.push(item); }
  }

  /* Duplicar: una copia justo debajo (decisión del usuario: directa, sin pasar por el formulario) */
  DuplicarLinea(item: any): void {
    const copia = new CortinaTipo(item.codeCentro);
    Object.assign(copia, JSON.parse(JSON.stringify(item)));
    this.Cesta.splice(this.Cesta.indexOf(item) + 1, 0, copia);
    this.resaltar(copia);
    this.CalculaTotalCesta();
  }

  /* ✕ con doble clic: el primero pide «¿Seguro?» unos segundos, el segundo borra */
  BorrarLinea(item: any): void {
    if (this.lineaArmada !== item) {
      this.lineaArmada = item;
      clearTimeout(this.relojArmada);
      this.relojArmada = setTimeout(() => this.lineaArmada = null, 2500);
      return;
    }
    clearTimeout(this.relojArmada);
    this.lineaArmada = null;
    const pos = this.Cesta.indexOf(item);
    if (pos > -1) { this.Cesta.splice(pos, 1); }
    if (this.editingItem === item) { this.editingItem = null; }
    const d = this.detalleLineas.indexOf(item);
    if (d >= 0) { this.detalleLineas.splice(d, 1); }
    this.CalculaTotalCesta();
  }

  /* ---------- Pedido o Presupuesto al principio (rediseño, fase 6, decisión B) ---------- */
  get etiquetaDoc(): string { return this.tipoDoc === 'pedido' ? 'Pedido en curso' : 'Presupuesto en curso'; }

  /* Las líneas son las mismas para los dos (altaPedido y altaPresupuesto envían la misma cesta): solo cambia a dónde van */
  cambiarTipoDoc(tipo: 'pedido' | 'presupuesto'): void {
    if (tipo === this.tipoDoc) { return; }
    this.tipoDoc = tipo;
    const n = this.Cesta.length;
    if (n > 0) {
      this.toaster.info((n === 1 ? 'La línea pasa' : 'Las ' + n + ' líneas pasan') + (tipo === 'pedido' ? ' al pedido' : ' al presupuesto'), 'Configurador');
    }
  }

  /* «Nuevo pedido / presupuesto»: confirmación en la página, sin confirm(); el foco va a Cancelar y Escape la cierra */
  abrirNuevo(): void {
    this.nuevoPreguntando = true;
    setTimeout(() => { const b = document.querySelector('.cfg-v2 .cfg-dialogo-cancelar') as HTMLElement; if (b) { b.focus(); } }, 0);
  }

  @HostListener('document:keydown.escape')
  cerrarNuevoConEscape(): void { this.nuevoPreguntando = false; this.videoUrl = null; }

  /* ---------- Vídeo de la documentación (p. ej. el de montaje de la HoneyComb, sqlPerfiles/17) ----------
     Un documento con dirección de YouTube se abre en una ventana de la página (youtube-nocookie);
     al cerrarla se quita el iframe para que deje de sonar */
  videoUrl: SafeResourceUrl = null;
  videoTitulo = '';

  esVideo(d: DocumentoPerfil): boolean {
    return /youtube\.com|youtu\.be/i.test(d.url || '');
  }

  abrirVideo(d: DocumentoPerfil): void {
    const m = /(?:v=|youtu\.be\/|embed\/)([\w-]{11})/.exec(d.url || '');
    if (!m) { window.open(d.url, '_blank', 'noopener'); return; }
    this.videoTitulo = d.etiqueta;
    this.videoUrl = this.domSanitizer.bypassSecurityTrustResourceUrl('https://www.youtube-nocookie.com/embed/' + m[1] + '?autoplay=1&rel=0');
    setTimeout(() => { const b = document.querySelector('.cfg-v2 .cfg-video-cerrar') as HTMLElement; if (b) { b.focus(); } }, 0);
  }

  NuevoDocumento(): void {
    this.nuevoPreguntando = false;
    this.Cesta = [];
    this.editingItem = null;
    this.detalleLineas = [];
    this.lineaArmada = null;
    this.ReferenciaTienda = '';
    this.NumeroPedido = '';
    this.TransmitOK = 0;
    this.bConfigurador = 0;
    this.CalculaTotalCesta();
  }

  /* ---------- Modo Express (rediseño, fase 7) ---------- */
  cambiarModoCfg(modo: 'visual' | 'express'): void {
    this.modoCfg = modo;
    localStorage.setItem('cfg_modo', modo);
  }

  private get productoActivo(): any {
    switch (Number(this.TipoCortina)) {
      case 1: return this.enrollableNuevoRef;
      case 2: return this.japonesNuevoRef;
      case 3: return this.verticalNuevoRef;
      case 4: return this.compacNuevoRef;
      case 6: return this.zipNuevoRef;
      case 7: return this.honeycombNuevoRef;
    }
    return null;
  }

  /* Intro en un campo (Express): calcula el precio si hace falta y añade la línea (o guarda los cambios);
     después vacía las medidas, deja Cantidad en 1 y pone el foco en la primera medida vacía. Lo demás se queda para la siguiente */
  introExpress(ev: KeyboardEvent): void {
    const campo = ev.target as HTMLElement;
    if (this.modoCfg !== 'express' || !campo || campo.tagName !== 'INPUT') { return; }
    const p = this.productoActivo;
    if (!p || p.calculando) { return; }
    ev.preventDefault();
    const anadir = () => {
      if (!p.precioVigente) { return; }
      p.Agregar();
      ['ancho', 'alto', 'anchoCristal', 'altoCristal', 'anchoExterior', 'altoExterior'].forEach(k => { if (k in p) { p[k] = null; } });
      p.cantidad = 1;
      setTimeout(() => {
        const c = Array.from(document.querySelectorAll('.cfg-v2 .cfg-panel input[type="number"]'))
          .find((x: HTMLInputElement) => !x.value && !x.disabled && x.offsetParent !== null) as HTMLInputElement;
        if (c) { c.focus(); c.select(); }
      }, 0);
    };
    if (p.precioVigente) { anadir(); return; }
    p.CalcularPrecio();
    if (!p.calculando) { return; } // no ha podido calcular: el producto ya ha dicho qué falta
    const inicio = Date.now();
    const espera = setInterval(() => {
      if (p.calculando && Date.now() - inicio < 15000) { return; }
      clearInterval(espera);
      anadir();
    }, 100);
  }

  CancelarEdicion(): void {
    const linea = this.editingItem;
    this.editingItem = null;
    if (linea) { setTimeout(() => this.irA('cfg-pedido'), 0); }
  }

  private resaltar(item: any): void {
    this.lineaResaltada = item;
    setTimeout(() => { if (this.lineaResaltada === item) { this.lineaResaltada = null; } }, 1800);
  }

  Exit() {
    if (this.ambito == 'E') {
      this.serviceHaru.logout();
      this.router.navigate(['/pages/login']);
    } else {
      this.router.navigate(['/routes']);
    }
  }

  BorrarPedido() {
    if (confirm("¿Quiere realmente Borrar el Pedido?")) {
      this.TransmitOK = 0;
      this.Cesta = [];
      this.NumeroPedido = "";
      this.editingItem = null;
    }
    this.CalculaTotalCesta();
  }

  TotalSum() {
    let Suma = 0;
    this.Cesta.forEach(item => {
      if (item.TipoCortina == 1) { Suma += item.cantidad; }
      if (item.TipoCortina == 2) {
        /* panel japonés nuevo (npj): la cantidad son paneles o rieles */
        if ((item as any).npj) { Suma += Number(item.cantidad); } else if (item.PJ_Cantidad_1) { Suma += Number(item.PJ_Cantidad_1); }
      }
      if (item.TipoCortina == 3) {
        const ver = (item as any).ver;
        if ((item as any).nver) {
          /* Vertical nuevo: la cantidad son cortinas o rieles; en solo tejido son lamas sueltas y la línea cuenta como una */
          Suma += ver && ver.modalidadCodigo === 'SOLO_TEJIDO' ? 1 : Number(item.cantidad);
        } else {
          if (item.PV_Cantidad_1) { Suma += Number(item.PV_Cantidad_1); }
          if (item.PV_Cantidad_2) { Suma += Number(item.PV_Cantidad_2); }
        }
      }
      if (item.TipoCortina == 4) { Suma += item.cantidad; }
      if (item.TipoCortina == 7) { Suma += item.cantidad; }
      if (item.TipoCortina == 6) { Suma += Number(item.cantidad); }
    });
    return Suma;
  }

  DeleteLine(item) {
    if (confirm("¿Quiere borrar la línea seleccionada?")) {
      var pos = this.Cesta.indexOf(item);
      if (pos > -1) {
        this.Cesta.splice(pos, 1);
        this.CalculaTotalCesta();
      }
    }
  }

  BudgetLoaded(event: any): void {
    this.tipoDoc = 'presupuesto';
    this.editingItem = null;
    this.Cesta = [];
    this.ReferenciaTienda = event.refcliente;

    /* T1 - ENROLLABLE */
    this.service.Budget_herunterladen_T1(event.idrow).subscribe(
      data => {
        const len = data.length;
        if (len > 0) {
          for (let pos = 0; pos < len; pos++) {
            const item = data[pos];
            const alturaCadena = item.cad_Altura;
            const estancia = "-1";
            const estanciaobs = "";

            const tipo: CortinaTipo = new CortinaTipo(this.codeCentro);

            const precios = {
              T1_Cantidad: item.T1_Cantidad,
              T1_Tejido: item.T1_Tejido,
              T1_Tejido_C1: item.T1_Tejido_C1,
              T1_Inc_CadenaMetalica: item.T1_Inc_CadenaMetalica,
              T1_Inc_CadenaMetalica_C1: item.T1_Inc_CadenaMetalica_C1,
              T1_Inc_Contrapeso: item.T1_Inc_Contrapeso,
              T1_Inc_Contrapeso_C1: item.T1_Inc_Contrapeso_C1,
              T1_Inc_Mando: item.T1_Inc_Mando,
              T1_Inc_Mando_C1: item.T1_Inc_Mando_C1,
              T1_Inc_Impresion: item.T1_Inc_Impresion,
              T1_Inc_Impresion_C1: item.T1_Inc_Impresion_C1,
              T1_Inc_Cargador: item.T1_Inc_Cargador || 0,
              T1_Inc_Cargador_C1: item.T1_Inc_Cargador_C1 || '',
              T1_Inc_Cargador_48: item.T1_Inc_Cargador_48 || '',
              T1_Inc_Modelo_48: item.T1_Inc_Modelo_48 || '',
              T1_Inc_Mando_48: (Number(item.T1_Inc_Mando) > 0 && item.T1_Inc_Mando_48) ? item.T1_Inc_Mando_48 : '',
              T1_Inc_SmartHome: Number(item.T1_Inc_SmartHome) || 0,
              T1_Inc_SmartHome_C1: item.T1_Inc_SmartHome_C1 || '',
              T1_Inc_SmartHome_48: (Number(item.T1_Inc_SmartHome) > 0 && item.T1_Inc_Modelo_48) ? item.T1_Inc_Modelo_48 : '',
              T1_PVP: Number(item.T1_PVP),
              T1_PVP_C1: item.T1_PVP_C1,
              T1_Fecha_Entrega: item.T1_Fecha_Entrega,
              T1_Transporte: item.T1_Transporte,

              T2_Cantidad: 1, T2_Tejido: 0, T2_Tejido_C1: '', T2_NumeroVias: 0,
              T2_NumeroVias_C1: '', T2_NumSoportes: 0, T2_TipoSoporte: 0,
              T2_TipoSoporte_C1: '', T2_Inc_Impresion: 0, T2_Inc_Impresion_C1: '',
              T2_PVP: 0, T2_PVP_C1: '', T2_Fecha_Entrega: "", T2_Transporte: "", T2_SoporteTotal: 0,

              T3_Cantidad: 1, T3_Tejido: 0, T3_Tejido_C1: '', T3_TejidosCombinados: 0,
              T3_TejidosCombinados_C1: '', T3_TipoSoporte: 0, T3_NumSoportes: 0,
              T3_TipoSoporte_C1: '', T3_PVP: 0, T3_PVP_C1: '', T3_Fecha_Entrega: "", T3_Transporte: "",

              T32_Cantidad: 1, T32_Tejido: 0, T32_Tejido_C1: '', T32_TejidosCombinados: 0,

              T4_Cantidad: 1, T4_Tejido: 0, T4_Tejido_C1: '', T4_Coeficiente: 1,
              T4_PVP: 0, T4_PVP_C1: '', T4_Fecha_Entrega: "", T4_Transporte: "",
            };

            tipo.Enrollable_Add(item.ancho, item.alto, item.cantidad,
              item.acc_tipo_id, item.acc_tipo_text,
              item.acc_marca_id, item.acc_marca_text,
              item.acc_tubo_id, item.acc_tubo_text,
              item.acc_modelo_id, item.acc_modelo_text,
              item.acc_posicion_id, item.acc_posicion_text,
              item.sop_tipo_id, item.sop_tipo_text,
              item.sop_color_id, item.sop_color_text,
              item.tej_tipo_id, item.tej_tipo_text,
              item.tej_color_id, item.tej_color_text,
              item.tej_salida_id, item.tej_salida_text,
              item.con_tipo_id, item.con_tipo_text,
              item.tap_tipo_id, item.tap_tipo_text,
              item.tap_color_id, item.tap_color_text,
              alturaCadena, item.cad_color_text, item.cad_Tipo,
              item.con_color_id, item.con_color_text,
              item.impresion, item.impresion_imagen,
              item.mando_id, item.mando_text,
              estancia, estanciaobs, precios,
              item.Tipo1_Cajon, item.Tipo1_CajonC, item.Tipo1_CajonRAL,
              item.Tipo1_Guia, item.Tipo1_GuiaC, item.Tipo1_GuiaRAL,
              item.SubTipoCortina, item.Tipo1_Cargador, item.Tipo1_SmartHome);
            tipo.codigoprov = item.codigoprov || '';

            /* Línea del configurador nuevo: se recupera su selección (nacc_*) para poder editarla y volver a guardarla */
            if (item.nacc_accionamiento_id) {
              (tipo as any).nacc = {
                accionamiento: item.nacc_accionamiento_id, sistema: item.nacc_sistema_id,
                tipo_cadena: item.nacc_tipo_cadena_id, altura: item.nacc_altura_id,
                color_cadena: item.nacc_color_cadena_id,
                cadena_longitud: item.nacc_cadena_longitud,
                tipo_motor: item.nacc_tipo_motor_id, modelo_motor: item.nacc_modelo_motor_id,
                mando: item.nacc_mando_id, cargador: item.nacc_cargador_id, bateria: item.nacc_bateria_id,
                /* sqlLeroy/16: la línea guarda el Smart Home como SÍ/NO; el servidor pone la opción */
                smart_home: item.smart_home === 1 ? true : null,
                soporte: item.nacc_soporte_id, soporte_color: item.nacc_soporte_color_id,
                tapa: item.nacc_tapa_id, tapa_color: item.nacc_tapa_color_id,
                contrapeso: item.nacc_contrapeso_id, contrapeso_color: item.nacc_contrapeso_color_id,
                /* tejido del maestro (script 30) */
                tejido: item.nacc_tejido_id,
                /* sqlTejidos/06: cara del tejido reversible */
                tejido_cara: item.nacc_tejido_cara || null
              };
              /* Tarifa (T1/T2) con la que se calculó el precio: el servidor lo recalcula al pedir */
              (tipo as any).tipo_tarifa = item.nacc_tipo_tarifa;
              tipo.estancia_id = item.Estancia_ID;
              tipo.estancia_obs = item.Estancia;
            }

            this.Cesta.push(tipo);
          }
          const message = this.translation.get('AGREGADA CORTINA ENROLLABLE A CESTA');
          this.toaster.success(message, 'Cesta');
          this.NumeroCortinas = this.TotalSum();
          this.VerPedido();
        }
      },
      error => { this.toaster.error(JSON.stringify(error)); }
    );

    /* T2 - PANEL JAPONES */
    this.service.Budget_herunterladen_T2(event.idrow).subscribe(
      data => {
        const len = data.length;
        let anadidas = 0;
        if (len > 0) {
          for (let pos = 0; pos < len; pos++) {
            const item = data[pos];
            /* las líneas del panel japonés nuevo (npj_*) se cargan aparte, más abajo */
            if (item.npj_modalidad_id) { continue; }
            const tipo: CortinaTipo = new CortinaTipo(this.codeCentro);

            const precios = {
              T1_Cantidad: 1, T1_Tejido: 0, T1_Tejido_C1: "", T1_Inc_CadenaMetalica: 0,
              T1_Inc_CadenaMetalica_C1: '', T1_Inc_Contrapeso: 0, T1_Inc_Contrapeso_C1: '',
              T1_Inc_Mando: 0, T1_Inc_Mando_C1: '', T1_Inc_Impresion: 0, T1_Inc_Impresion_C1: '',
              T1_PVP: 0, T1_PVP_C1: '', T1_Fecha_Entrega: "", T1_Transporte: "",

              T2_Cantidad: item.T2_Cantidad,
              T2_Tejido: item.T2_Tejido,
              T2_Tejido_C1: item.T2_Tejido_C1,
              T2_NumeroVias: item.T2_NumeroVias,
              T2_NumeroVias_C1: item.T2_NumeroVias_C1,
              T2_NumSoportes: item.T2_NumSoportes,
              T2_TipoSoporte: item.T2_TipoSoporte,
              T2_TipoSoporte_C1: item.T2_TipoSoporte_C1,
              T2_Inc_Impresion: item.T2_Inc_Impresion,
              T2_Inc_Impresion_C1: item.T2_Inc_Impresion_C1,
              T2_PVP: Number(item.T2_PVP),
              T2_PVP_C1: item.T2_PVP_C1,
              T2_Fecha_Entrega: item.T2_FechaEntrega,
              T2_Transporte: item.T2_Transporte,
              T2_SoporteTotal: item.T2_SoporteTotal,

              T3_Cantidad: 1, T3_Tejido: 0, T3_Tejido_C1: '', T3_TejidosCombinados: 0,
              T3_TejidosCombinados_C1: '', T3_TipoSoporte: 0, T3_NumSoportes: 0,
              T3_TipoSoporte_C1: '', T3_PVP: 0, T3_PVP_C1: '', T3_Fecha_Entrega: "", T3_Transporte: "",

              T32_Cantidad: 1, T32_Tejido: 0, T32_Tejido_C1: '', T32_TejidosCombinados: 0,

              T4_Cantidad: 1, T4_Tejido: 0, T4_Tejido_C1: '', T4_Coeficiente: 1,
              T4_PVP: 0, T4_PVP_C1: '', T4_Fecha_Entrega: "", T4_Transporte: "",
            };

            tipo.Japones_Add_T1(item.PJ_Ancho_1, item.PJ_Alto_1, item.PJ_Cantidad_1,
              item.pj_tejidos_id, item.pj_tejidos_text,
              item.pj_tejidosC_id, item.pj_tejidosC_text,
              item.PJ_Contrapeso_1, item.impresion, item.impresion_imagen,
              item.PJ_Estancia_ID, item.PJ_Estancia, item.PJ_Ancho_2, item.PJ_NumeroVias_2,
              item.PJ_PosicionMando_2, item.PJ_TipoRecogida_2,
              item.PJ_ColorRiel_2, item.PJ_TipoSoporte_2,
              item.PJ_NumeroPortatelas, item.PJ_NumeroLamas, item.PJ_AnchoLama,
              item.PJ_AltoLamaTerminada, item.TipoJapones, item.NumeroPanos,
              item.pj_tejidos_id, item.pj_tejidosC_id,
              item.T2_TejidoColor_2, item.T2_TejidoColor_3, item.T2_TejidoColor_4, item.T2_TejidoColor_5,
              item.PJ_Text2, item.PJ_Text3, item.PJ_Text4, item.PJ_Text5, item.PJ_CombinarColores,
              precios);
            tipo.codigoprov = item.codigoprov || '';
            tipo.PJ_codigoprov_2 = item.PJ_codigoprov_2 || '';
            tipo.PJ_codigoprov_3 = item.PJ_codigoprov_3 || '';
            tipo.PJ_codigoprov_4 = item.PJ_codigoprov_4 || '';
            tipo.PJ_codigoprov_5 = item.PJ_codigoprov_5 || '';

            this.Cesta.push(tipo);
            anadidas++;
          }
          /* si todas eran del panel nuevo (se cargan aparte), no se dice nada aquí */
          if (anadidas > 0) {
            const message = this.translation.get('AGREGADO PANEL JAPONÉS A CESTA');
            this.toaster.success(message, 'Cesta');
            this.NumeroCortinas = this.TotalSum();
            this.VerPedido();
          }
        }
      },
      error => { this.toaster.error(JSON.stringify(error)); }
    );

    /* T3 - VERTICAL (el de siempre). Las líneas del Vertical nuevo (nver_*) se cargan aparte, más abajo */
    this.service.Budget_herunterladen_T3(event.idrow).subscribe(
      data => {
        const len = data.length;
        let cargadas = 0;
        if (len > 0) {
          for (let pos = 0; pos < len; pos++) {
            const item = data[pos];
            if (item.nver_tipo_id) { continue; }
            cargadas++;
            const tipo: CortinaTipo = new CortinaTipo(this.codeCentro);

            const precios = {
              T1_Cantidad: 1, T1_Tejido: 0, T1_Tejido_C1: "", T1_Inc_CadenaMetalica: 0,
              T1_Inc_CadenaMetalica_C1: '', T1_Inc_Contrapeso: 0, T1_Inc_Contrapeso_C1: '',
              T1_Inc_Mando: 0, T1_Inc_Mando_C1: '', T1_Inc_Impresion: 0, T1_Inc_Impresion_C1: '',
              T1_PVP: 0, T1_PVP_C1: '', T1_Fecha_Entrega: "", T1_Transporte: "",

              T2_Cantidad: 1, T2_Tejido: 0, T2_Tejido_C1: '', T2_NumeroVias: 0,
              T2_NumeroVias_C1: '', T2_NumSoportes: 0, T2_TipoSoporte: 0,
              T2_TipoSoporte_C1: '', T2_Inc_Impresion: 0, T2_Inc_Impresion_C1: '',
              T2_PVP: 0, T2_PVP_C1: '', T2_Fecha_Entrega: "", T2_Transporte: "", T2_SoporteTotal: 0,

              T3_Cantidad: item.T3_Cantidad,
              T3_Tejido: item.T3_Tejido,
              T3_Tejido_C1: item.T3_Tejido_C1,
              T3_TejidosCombinados: item.T3_TejidosCombinados,
              T3_TejidosCombinados_C1: item.T3_TejidosCombinados_C1,
              T3_TipoSoporte: item.T3_TipoSoporte,
              T3_NumSoportes: item.T3_NumSoportes,
              T3_TipoSoporte_C1: item.T3_TipoSoporte_C1,
              T3_PVP: Number(item.T3_PVP),
              T3_PVP_C1: item.T3_PVP_C1,
              T3_Fecha_Entrega: item.T3_Fecha_Entrega,
              T3_Transporte: item.T3_Transporte,

              T32_Cantidad: item.T32_Cantidad,
              T32_Tejido: item.T32_Tejido,
              T32_Tejido_C1: item.T32_Tejido_C1,
              T32_TejidosCombinados: item.T32_TejidosCombinados,

              T4_Cantidad: 1, T4_Tejido: 0, T4_Tejido_C1: '', T4_Coeficiente: 1,
              T4_PVP: 0, T4_PVP_C1: '', T4_Fecha_Entrega: "", T4_Transporte: "",
            };

            if (item.PV_SEL_1 == 1) {
              tipo.Vertical_Add_T1(item.PV_Ancho_1, item.PV_Alto_1, item.PV_Cantidad_1,
                item.PV_AnchoLama_1,
                item.PV_PosicionMecanismo_1,
                item.PV_ColorRiel_1,
                item.PV_Accionamiento_1,
                item.PV_TipoSoporte_1,
                item.PV_TipoRecogida_1,
                item.PV_Tejido_id, item.PV_Tejido_text,
                item.PV_Tejido_c1_id, item.PV_Tejido_c1_text,
                item.PV_Tejido_c2_id, item.PV_Tejido_c2_text,
                item.estancia, item.estanciaobs, item.TipoVertical,
                item.PV_Impresion_1, item.PV_ID_Imagen_1, precios);
            }

            if (item.PV_SEL_2 == 1) {
              tipo.Vertical_Add_T2(item.PV_Ancho_2, item.PV_Cantidad_2, item.PV_AlturaMin_2,
                item.PV_AlturaMax_2, item.PV_AnchoLama_2,
                item.PV_PosicionMecanismo_2,
                item.PV_ColorRiel_2,
                item.PV_Accionamiento_2,
                item.PV_TipoSoporte_2,
                item.PV_TipoRecogida_2,
                item.estancia, item.estanciaobs, item.TipoVertical,
                item.PV_Impresion_2, item.PV_ID_Imagen_2, precios,
                item.PV_Tejido_id, item.PV_Tejido_text,
                item.PV_Tejido_c1_id, item.PV_Tejido_c1_text,
                item.PV_Tejido_c2_id, item.PV_Tejido_c2_text);
            }
            tipo.codigoprov = item.codigoprov || '';
            tipo.PV_codigoprov_2 = item.PV_codigoprov_2 || '';

            this.Cesta.push(tipo);
          }
          if (cargadas > 0) {
            const message = this.translation.get('AGREGADO VERTICAL A CESTA');
            this.toaster.success(message, 'Cesta');
            this.NumeroCortinas = this.TotalSum();
            this.VerPedido();
          }
        }
      },
      error => { this.toaster.error(JSON.stringify(error)); }
    );

    /* T3 - VERTICAL del configurador nuevo (sqlVertical): solo con su interruptor y solo las líneas con su selección (nver_*) */
    if (this.verNuevo) {
      this.service.Budget_herunterladen_T3_ver(event.idrow).subscribe(
        data => {
          const len = data.length;
          if (len > 0) {
            for (let pos = 0; pos < len; pos++) {
              this.Cesta.push(this.lineaVerDesdePresupuesto(data[pos]));
            }
            this.toaster.success('Vertical agregado a la cesta', 'Cesta');
            this.NumeroCortinas = this.TotalSum();
            this.VerPedido();
          }
        },
        error => { this.toaster.error(JSON.stringify(error)); }
      );
    }

    /* T2 - PANEL JAPONÉS del configurador nuevo (sqlPanelJapones): solo con su interruptor y solo las líneas con npj_* */
    if (this.pjNuevo) {
      this.service.Budget_herunterladen_T2_pj(event.idrow).subscribe(
        data => {
          const len = data.length;
          if (len > 0) {
            for (let pos = 0; pos < len; pos++) {
              this.Cesta.push(this.lineaPjDesdePresupuesto(data[pos]));
            }
            this.toaster.success('Panel japonés agregado a la cesta', 'Cesta');
            this.NumeroCortinas = this.TotalSum();
            this.VerPedido();
          }
        },
        error => { this.toaster.error(JSON.stringify(error)); }
      );
    }

    /* T4 - COMPAC */
    this.service.Budget_herunterladen_T4(event.idrow).subscribe(
      data => {
        const len = data.length;
        if (len > 0) {
          for (let pos = 0; pos < len; pos++) {
            const item = data[pos];
            const tipo: CortinaTipo = new CortinaTipo(this.codeCentro);

            const precios = {
              T1_Cantidad: 1, T1_Tejido: 0, T1_Tejido_C1: "", T1_Inc_CadenaMetalica: 0,
              T1_Inc_CadenaMetalica_C1: '', T1_Inc_Contrapeso: 0, T1_Inc_Contrapeso_C1: '',
              T1_Inc_Mando: 0, T1_Inc_Mando_C1: '', T1_Inc_Impresion: 0, T1_Inc_Impresion_C1: '',
              T1_PVP: 0, T1_PVP_C1: '', T1_Fecha_Entrega: "", T1_Transporte: "",

              T2_Cantidad: 1, T2_Tejido: 0, T2_Tejido_C1: '', T2_NumeroVias: 0,
              T2_NumeroVias_C1: '', T2_NumSoportes: 0, T2_TipoSoporte: 0,
              T2_TipoSoporte_C1: '', T2_Inc_Impresion: 0, T2_Inc_Impresion_C1: '',
              T2_PVP: 0, T2_PVP_C1: '', T2_Fecha_Entrega: "", T2_Transporte: "", T2_SoporteTotal: 0,

              T3_Cantidad: 1, T3_Tejido: 0, T3_Tejido_C1: '', T3_TejidosCombinados: 0,
              T3_TejidosCombinados_C1: '', T3_TipoSoporte: 0, T3_NumSoportes: 0,
              T3_TipoSoporte_C1: '', T3_PVP: 0, T3_PVP_C1: '', T3_Fecha_Entrega: "", T3_Transporte: "",

              T32_Cantidad: 1, T32_Tejido: 0, T32_Tejido_C1: '', T32_TejidosCombinados: 0,

              T4_Cantidad: item.T4_Cantidad,
              T4_Tejido: item.T4_Tejido,
              T4_Tejido_C1: item.T4_Tejido_C1,
              T4_Coeficiente: item.T4_Coeficiente,
              T4_PVP: Number(item.T4_PVP),
              T4_PVP_C1: item.T4_PVP_C1,
              T4_Fecha_Entrega: item.T4_Fecha_Entrega,
              T4_Transporte: item.T4_Transporte
            };

            tipo.Compac_Add(item.junquillo, item.ancho, item.ancho2, item.alto, item.cantidad,
              item.acc_tipo_id, item.acc_tipo_text,
              item.acc_marca_id, item.acc_marca_text,
              item.acc_modelo_id, item.acc_modelo_text,
              item.acc_tubo_id, item.acc_tubo_text,
              item.acc_posicion_id, item.acc_posicion_text,
              item.sop_tipo_id, item.sop_tipo_text,
              item.sop_color_id, item.sop_color_text,
              item.tap_tipo_id, item.tap_tipo_text,
              item.tap_color_id, item.tap_color_text,
              item.tej_tipo_id, item.tej_tipo_text,
              item.tej_color_id, item.tej_color_text,
              item.tej_salida_id, item.tej_salida_text,
              item.cad_altura_id, item.cad_altura_text,
              item.cad_color_id, item.cad_color_text,
              item.cad_Altura, item.cad_Tipo,
              item.estancia, item.estanciaobs,
              item.perfileria, item.ral, item.impresion, item.impresion_imagen,
              precios);
            tipo.codigoprov = item.codigoprov || '';

            /* Línea del configurador nuevo del Solar Mini: se recupera su selección (nmini_*) para poder editarla y volver a guardarla */
            if (item.nmini_junquillo_id) {
              (tipo as any).nmini = {
                junquillo: item.nmini_junquillo_id,
                /* medidas (sqlSolarMini/11) */
                ancho_cristal: item.nmini_ancho_cristal, alto_cristal: item.nmini_alto_cristal,
                ancho_exterior: item.nmini_ancho_exterior, alto_exterior: item.nmini_alto_exterior,
                color_perfil: item.nmini_color_perfil_id, color_ral: item.nmini_color_ral_id,
                color_cadena: item.nmini_color_cadena_id, color_tapa: item.nmini_color_tapa_id,
                tejido: item.nmini_tejido_id,
                /* guía y su color (sqlSolarMini/14), con sus nombres para la cesta */
                guia: item.nmini_guia_id, color_guia: item.nmini_color_guia_id,
                guia_nombre: item.mini_guia || '', color_guia_nombre: item.mini_color_guia || '',
                altura_cadena: parseFloat(item.cad_Altura) > 0 ? parseFloat(item.cad_Altura) : null,
                posicion: item.acc_posicion_id
              };
              /* Tarifa (T1/T2) con la que se calculó el precio: el servidor lo recalcula al pedir */
              (tipo as any).tipo_tarifa = item.nmini_tipo_tarifa;
              tipo.estancia_id = item.Estancia_ID;
              tipo.estancia_obs = item.Estancia;
              tipo.com_estancia_id = item.Estancia_ID;
              tipo.com_estancia_obs = item.Estancia;
            }

            this.Cesta.push(tipo);
          }
          const message = this.translation.get('AGREGADO COMPAC A CESTA');
          this.toaster.success(message, 'Cesta');
          this.NumeroCortinas = this.TotalSum();
          this.VerPedido();
        }
      },
      error => { this.toaster.error(JSON.stringify(error)); }
    );

    /* T6 - CAJÓN ZIP del configurador nuevo (sqlCajonZip): solo las líneas con su selección (nzip_*) */
    this.service.Budget_herunterladen_T6(event.idrow).subscribe(
      data => {
        const len = data.length;
        if (len > 0) {
          for (let pos = 0; pos < len; pos++) {
            this.Cesta.push(this.lineaZipDesdePresupuesto(data[pos]));
          }
          this.toaster.success('Cajón ZIP agregado a la cesta', 'Cesta');
          this.NumeroCortinas = this.TotalSum();
          this.VerPedido();
        }
      },
      error => { this.toaster.error(JSON.stringify(error)); }
    );

    /* T7 - HONEYCOMB */
    this.service.Budget_herunterladen_T7(event.idrow).subscribe(
      data => {
        const len = data.length;
        if (len > 0) {
          for (let pos = 0; pos < len; pos++) {
            const item = data[pos];
            /* sql/sqlHoney/32-36: HoneyComb nueva (nhc_*): solo con su motor NUEVO; sin él no se puede volver a grabar */
            if (item.nhc_color_perfil_id) {
              if (this.hcNuevo) { this.Cesta.push(this.lineaHcDesdePresupuesto(item)); }
              else { this.toaster.warning('Una HoneyComb del configurador nuevo no se ha cargado: este cliente no lo tiene activado', 'Cesta'); }
              continue;
            }
            const tipo: CortinaTipo = new CortinaTipo(this.codeCentro);

            const precios = {
              T7_PVP: Number(item.T7_PVP),
              T7_PVP_C1: item.T7_PVP_C1,
              T7_Fecha_Entrega: item.T7_Fecha_Entrega,
              T7_Transporte: item.T7_Transporte
            };

            tipo.HoneyComb_Add(item.ancho, item.alto, item.cantidad,
              item.tej_tipo_id, item.tej_tipo_text,
              item.tej_color_id, item.tej_color_text,
              item.color_perfil_id, item.color_perfil_text,
              item.hc_accionamiento_id, item.hc_accionamiento_text,
              precios);

            this.Cesta.push(tipo);
          }
          const message = this.translation.get('AGREGADO HONEYCOMB A CESTA');
          this.toaster.success(message, 'Cesta');
          this.NumeroCortinas = this.TotalSum();
          this.VerPedido();
        }
      },
      error => { this.toaster.error(JSON.stringify(error)); }
    );
  }

  /* Línea de Cajón ZIP de un presupuesto (fila de SOL_PRESUPUESTOS_COLA_TIPO_6 con los nombres de sus opciones)
     como la deja manza-zip-nuevo en la cesta: selección en nzip, textos en zip e importes en precios.T6_* */
  private lineaZipDesdePresupuesto(item: any): CortinaTipo {
    const tipo: CortinaTipo = new CortinaTipo(this.codeCentro);
    const color = (nombre: string, ral: string, hex: string) => (nombre ? { nombre: nombre, ral: ral || '', hex: hex || '' } : null);
    tipo.TipoCortina = 6;
    tipo.ancho = Number(item.ancho);
    tipo.alto = Number(item.alto);
    tipo.cantidad = item.cantidad;
    tipo.tej_tipo_text = item.tej_tipo_text;
    tipo.tej_color_text = item.tej_color_text;
    tipo.estancia_id = item.nzip_estancia_id ? String(item.nzip_estancia_id) : '-1';
    tipo.estancia_obs = item.nzip_estancia || '';
    tipo.precios.T6_Cantidad = item.T6_Cantidad || item.cantidad;
    tipo.precios.T6_Tejido = Number(item.T6_Tejido) || 0;
    tipo.precios.T6_PVP = Number(item.T6_PVP) || 0;
    /* sqlLeroy/41: el C1 grabado (clientes con rejilla; si no, vacío) y la Ref. 48 del tejido (budget_herunterladen_T6) */
    tipo.precios.T6_Tejido_C1 = item.T6_Tejido_C1 || '';
    tipo.precios.T6_PVP_C1 = item.T6_PVP_C1 || '';
    tipo.codigoprov = item.codigoprov || '';
    /* sqlLeroy/41: las líneas de Leroy (acc_tipo_id 3, como el antiguo) guardan los nombres de su perfil en las columnas de
       siempre; las demás, los de Productos */
    const leroy = Number(item.acc_tipo_id) === 3;
    const texto = (propio: string, productos: string) => (leroy && propio ? propio : productos || '');
    (tipo as any).zip = {
      modelo: item.zip_modelo || '', soporte: texto(item.cajon_soporte, item.zip_soporte), salida: texto(item.cajon_salida, item.zip_salida),
      /* sqlCajonZip/13: el color del cajón es un color de la lista o un RAL (las líneas antiguas con los dos, como estaban) */
      colorCajon: item.zip_color_cajon || !item.zip_lacado
        ? color(texto(item.cajon_color, item.zip_color_cajon), item.zip_color_cajon_ral, item.zip_color_cajon_hex)
        : color('RAL ' + item.zip_lacado, '', item.zip_lacado_hex),
      vista: item.cajon_vista === 'INTERIOR' ? 'Visto desde el interior' : item.cajon_vista === 'EXTERIOR' ? 'Visto desde el exterior' : '',
      tipoMotor: texto(item.acc_marca_text, item.zip_tipo_motor), motor: texto(item.acc_modelo_text, item.zip_motor),
      mando: texto(item.mando_text, item.zip_mando),
      posicion: item.acc_posicion_text || '', guia: item.zip_guia || '',
      colorGuia: color(texto(item.guia_color, item.zip_color_guia), item.zip_color_guia_ral, item.zip_color_guia_hex),
      contrapeso: item.zip_contrapeso || '',
      colorContrapeso: color(item.zip_color_contrapeso, item.zip_color_contrapeso_ral, item.zip_color_contrapeso_hex),
      lacado: item.zip_color_cajon ? item.zip_lacado || '' : '', criterio: item.zip_criterio || null
    };
    (tipo as any).nzip = {
      modelo_cajon: item.nzip_modelo_cajon_id, soporte: item.nzip_soporte_id, posicion_salida: item.nzip_posicion_salida_id,
      color_cajon: item.nzip_color_cajon_id, vista: item.cajon_vista, tejido: item.nzip_tejido_id,
      tipo_motor: item.nzip_tipo_motor_id, modelo_motor: item.nzip_modelo_motor_id, mando: item.nzip_mando_id,
      posicion: item.acc_posicion_id, guia: item.nzip_guia_id, color_guia: item.nzip_color_guia_id,
      contrapeso: item.nzip_contrapeso_id, color_contrapeso: item.nzip_color_contrapeso_id, lacado: item.nzip_lacado_id,
      /* sqlTejidos/06: cara del tejido reversible */
      tejido_cara: item.nzip_tejido_cara || null
    };
    /* Tarifa (T1/T2) con la que se calculó el precio: el servidor lo recalcula al pedir */
    (tipo as any).tipo_tarifa = item.nzip_tipo_tarifa;
    return tipo;
  }

  /* Línea de Vertical nuevo de un presupuesto (fila de SOL_PRESUPUESTOS_COLA_TIPO_3 con las medidas de la línea y los
     nombres de sus opciones) como la deja manza-vertical-nuevo en la cesta: selección en nver, textos en ver e importes en precios.T3_* */
  private lineaVerDesdePresupuesto(item: any): CortinaTipo {
    const tipo: CortinaTipo = new CortinaTipo(this.codeCentro);
    const inclinada = item.ver_tipo_codigo === 'INCLINADA';
    tipo.TipoCortina = 3;
    tipo.ancho = Number(item.ancho) > 0 ? Number(item.ancho) : null;
    /* en la inclinada el alto de la línea es el máximo y viaja aparte (alto_max) */
    tipo.alto = !inclinada && Number(item.alto) > 0 ? Number(item.alto) : null;
    tipo.cantidad = item.cantidad;
    tipo.tej_tipo_text = item.ver_tejido || '';
    tipo.tej_color_text = item.ver_color || '';
    tipo.estancia_id = item.nver_estancia_id ? String(item.nver_estancia_id) : '-1';
    tipo.estancia_obs = item.nver_estancia || '';
    tipo.precios.T3_Cantidad = item.T3_Cantidad || item.cantidad;
    tipo.precios.T3_Tejido = Number(item.T3_Tejido) || 0;
    tipo.precios.T3_PVP = Number(item.T3_PVP) || 0;
    /* sqlLeroy/23: el C1 grabado (clientes con coeficiente_c1; si no, vacío) y la impresión digital de la línea */
    tipo.precios.T3_PVP_C1 = item.T3_PVP_C1 || '';
    tipo.impresion = String(item.impresion_1) === '1' || item.impresion_1 === true;
    tipo.impresion_imagen = tipo.impresion ? (item.impresion_imagen_1 || '') : '';
    (tipo as any).ver = {
      tipo: item.ver_tipo || '', tipoCodigo: item.ver_tipo_codigo || '',
      modalidad: item.ver_modalidad || '', modalidadCodigo: item.ver_modalidad_codigo || '',
      altoMax: inclinada ? Number(item.nver_alto_max) : null, altoMin: inclinada ? Number(item.nver_alto_min) : null,
      lama: item.nver_ancho_lama_id ? item.ver_lama : '', posicion: item.ver_posicion || '', riel: item.ver_riel || '',
      accionamiento: item.ver_accionamiento || '', soporte: item.ver_soporte || '', recogida: item.ver_recogida || '',
      color2: item.ver_color2 || ''
    };
    (tipo as any).nver = {
      tipo: item.nver_tipo_id, modalidad: item.nver_modalidad_id,
      alto_min: inclinada ? item.nver_alto_min : null, alto_max: inclinada ? item.nver_alto_max : null,
      ancho_lama: item.nver_ancho_lama_id, posicion_mecanismo: item.nver_posicion_mecanismo_id, color_riel: item.nver_color_riel_id,
      accionamiento: item.nver_accionamiento_id, soporte: item.nver_soporte_id, recogida: item.nver_recogida_id,
      tejido: item.nver_tejido_id, tejido2: item.nver_tejido2_id
    };
    return tipo;
  }

  /* Línea de panel japonés nuevo de un presupuesto (fila de SOL_PRESUPUESTOS_COLA_TIPO_2 con las medidas de la línea, los
     nombres de sus opciones y los colores de las lamas) como la deja manza-japones-nuevo en la cesta: selección en npj,
     textos en pj e importes en precios.T2_* */
  /* HoneyComb nueva de un presupuesto (sql/sqlHoney/32-36): textos con los nombres de Productos y del maestro, importes de
     siempre (T7_PVP = total) y la selección en nhc. El desglose no se carga: el precio se vuelve a calcular al modificar o
     al grabar */
  private lineaHcDesdePresupuesto(item: any): CortinaTipo {
    const tipo: CortinaTipo = new CortinaTipo(this.codeCentro);
    tipo.HoneyComb_Add(Number(item.ancho), Number(item.alto), item.cantidad,
      -1, item.hc_n_tejido || item.tej_tipo_text, -1, item.hc_n_color || item.tej_color_text,
      -1, item.hc_n_color_perfil || item.color_perfil_text, -1, item.hc_n_accionamiento || item.hc_accionamiento_text,
      { T7_PVP: Number(item.T7_PVP), T7_PVP_C1: item.T7_PVP_C1 || '', T7_Fecha_Entrega: item.T7_Fecha_Entrega || '', T7_Transporte: item.T7_Transporte });
    (tipo as any).nhc = { color_perfil: item.nhc_color_perfil_id, accionamiento: item.nhc_accionamiento_id, tejido: item.nhc_tejido_id };
    /* el código del tejido del cliente lo vuelve a poner el configurador al modificar; aquí no se conoce */
    tipo.codigoprov = '';
    return tipo;
  }

  private lineaPjDesdePresupuesto(item: any): CortinaTipo {
    const tipo: CortinaTipo = new CortinaTipo(this.codeCentro);
    const cod = item.pj_modalidad_codigo || '';
    const ids = String(item.pj_colores_ids || '').split(',').filter(x => x !== '').map(Number);
    const nombres = item.pj_colores ? String(item.pj_colores).split('|') : [];
    const num = (v: any) => (v === null || v === undefined ? null : Number(v));
    tipo.TipoCortina = 2;
    /* el solo tejido lleva en la línea el ancho y el alto de la lama: en la cesta van en npj */
    tipo.ancho = cod !== 'SOLO_TEJIDO' && Number(item.ancho) > 0 ? Number(item.ancho) : null;
    tipo.alto = cod === 'COMPLETA' && Number(item.alto) > 0 ? Number(item.alto) : null;
    tipo.cantidad = item.cantidad;
    tipo.tej_tipo_text = item.pj_tejido || '';
    tipo.tej_color_text = item.pj_color || '';
    tipo.estancia_id = item.npj_estancia_id ? String(item.npj_estancia_id) : '-1';
    tipo.estancia_obs = item.npj_estancia || '';
    tipo.impresion = !!item.impresion;
    tipo.impresion_imagen = item.impresion_imagen || '';
    tipo.precios.T2_Cantidad = item.T2_Cantidad || item.cantidad;
    tipo.precios.T2_Tejido = Number(item.T2_Tejido) || 0;
    tipo.precios.T2_PVP = Number(item.T2_PVP) || 0;
    tipo.precios.T2_PVP_C1 = '';
    (tipo as any).tipo_tarifa = item.npj_tipo_tarifa || null;
    (tipo as any).pj = {
      modalidad: item.pj_modalidad || '', modalidadCodigo: cod,
      vias: item.pj_vias || '', colorMecanismo: item.pj_color_mecanismo || '', posicionMando: item.pj_posicion_mando || '',
      recogida: item.pj_recogida || '', contrapeso: item.pj_contrapeso || '', soporte: item.pj_soporte || '',
      portatelas: num(item.npj_portatelas), anchoPortatela: num(item.npj_ancho_portatela), numLamas: num(item.npj_num_lamas),
      altoLama: num(item.npj_alto_lama), alturaMando: num(item.npj_altura_mando),
      combinacion: !!item.npj_combinacion, colores: item.npj_combinacion ? nombres : []
    };
    (tipo as any).npj = {
      modalidad: item.npj_modalidad_id, vias: item.npj_vias_id, portatelas: num(item.npj_portatelas),
      ancho_portatela: num(item.npj_ancho_portatela), num_lamas: num(item.npj_num_lamas), alto_lama: num(item.npj_alto_lama),
      altura_mando: num(item.npj_altura_mando), color_mecanismo: item.npj_color_mecanismo_id, posicion_mando: item.npj_posicion_mando_id,
      recogida: item.npj_recogida_id, contrapeso: item.npj_contrapeso_id, soporte: item.npj_soporte_id,
      tejido: item.npj_tejido_id, combinacion: !!item.npj_combinacion, colores: ids
    };
    return tipo;
  }

  EditLine(item: any): void {
    this.editingItem = item;
    this.TipoCortina = item.TipoCortina;
    if (item.TipoCortina === 1) {
      this.SubTipoCortina = item.SubTipoCortina || 1;
    }
    this.bConfigurador = 0;
    setTimeout(() => { this.applyEdicion(item); this.irA('cfg-producto'); }, 0);
  }

  applyEdicion(item: any, intentos = 0): void {
    /* Si la línea es de otro producto, su componente se acaba de crear y aún está cargando las opciones
       (tejidos, perfiles…): sin ellas la edición pierde el tejido. Se espera a que terminen (máx. 15 s) */
    const p = this.productoActivo;
    if (p && p.cargando && intentos < 150) {
      setTimeout(() => this.applyEdicion(item, intentos + 1), 100);
      return;
    }
    /* Como en el contenedor antiguo, los componentes nuevos solo reciben líneas con su selección (nacc, npj…):
       una línea en formato antiguo (de un presupuesto viejo) no se puede editar aquí */
    switch (item.TipoCortina) {
      case 1: if (item.nacc && this.enrollableNuevoRef) { this.enrollableNuevoRef.cargarEdicion(item); } break;
      case 2: if (item.npj && this.japonesNuevoRef) { this.japonesNuevoRef.cargarEdicion(item); } break;
      case 3: if (item.nver && this.verticalNuevoRef) { this.verticalNuevoRef.cargarEdicion(item); } break;
      case 4: if (item.nmini && this.compacNuevoRef) { this.compacNuevoRef.cargarEdicion(item); } break;
      case 7: if (this.honeycombNuevoRef) { this.honeycombNuevoRef.cargarEdicion(item); } break;
      case 6: if (item.nzip && this.zipNuevoRef) { this.zipNuevoRef.cargarEdicion(item); } break;
    }
  }

  NewPage(): void { }

  Tipo(value: number) {
    /* otro producto: la línea que se editaba no se puede guardar con él */
    if (value != this.TipoCortina) { this.editingItem = null; }
    this.TipoCortina = value;
  }

  classTipo(value: number) {
    const active = this.TipoCortina === value;
    return {
      'btn btn-primary': active,
      'btn btn-secondary': !active,
      'active': active
    };
  }

  classSubTipo(value: number) {
    const active = this.SubTipoCortina === value;
    return {
      'btn btn-primary btn-sm': active,
      'btn btn-secondary btn-sm': !active,
      'active': active
    };
  }

  Cerrar() {
    if (this.TransmitOK == 1) {
      window.location.reload();
    }
  }

  VerEjecucion(param: number) {
    this.bEjecucion = param;
  }

  Nueva() {
    this.bConfigurador = 0;
  }

  ChangeIdioma() {
    this.translation.setLanguage(this.Idioma);
  }

  GetIdioma() {
    this.Idioma = TranslationService.normalizar(localStorage.getItem('currentLanguage'));
  }

  AgregarHoneycomb(event: any) {
    console.log(event);
  }

  AgregarDesdeHijo(item: CortinaTipo): void {
    if (this.editingItem) {
      const pos = this.Cesta.indexOf(this.editingItem);
      if (pos > -1) {
        this.Cesta.splice(pos, 1, item);
      } else {
        this.Cesta.push(item);
      }
      this.editingItem = null;
      this.VerPedido();
    } else {
      this.Cesta.push(item);
    }
    this.resaltar(item);
    this.CalculaTotalCesta();
  }

  GuardarBorrador(): void {
    localStorage.setItem('pedido_borrador', JSON.stringify(this.Cesta));
    this.hayBorrador = true;
  }

  RecuperarBorrador(): void {
    const saved = localStorage.getItem('pedido_borrador');
    if (saved) {
      const data = JSON.parse(saved);
      this.Cesta = data.map(item => {
        const cortina = new CortinaTipo(item.codeCentro);
        Object.assign(cortina, item);
        return cortina;
      });
      console.log(this.Cesta);
      this.CalculaTotalCesta();
    }
  }
}