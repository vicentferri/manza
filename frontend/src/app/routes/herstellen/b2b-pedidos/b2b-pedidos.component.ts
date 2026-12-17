import { Component, ElementRef, HostListener, OnInit, ViewChild } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { concat } from 'rxjs';
import { toArray } from 'rxjs/operators';
import { HaruService } from '../../../services/haru.service';

/*
 * Pestaña "B2B" de Pedidos pendientes (routes/herstellen/prebestell2): pedidos que llegan por API
 * (VENETIANS, contrato v3) al servidor B2B (proyecto CD) y se guardan tal como llegan en SOL_B2B_*.
 * Todavía no se fabrican: aquí se ven, se revisan y cada línea se marca como mecanizada a mano.
 * Los avisos de cada línea son los códigos que no se han encontrado en el configurador y los
 * atributos adicionales (productos u opciones que aún no tenemos, como Noche día o Mojácar).
 * Backend: /api/sm/b2b/* (controllers/sm/b2b_pedidos.js), SPs sql/sqlB2B/03-04.
 * sqlB2B/04: todo lo que envía el cliente llega aunque venga mal. Los pedidos con errores de formato salen
 * "Con errores" (estado 2) con la lista de errores, y la vista "Todo lo recibido" enseña cada envío, también
 * los que no dieron pedido (JSON roto, token incorrecto...), con el texto exacto que llegó.
 */
@Component({
  selector: 'b2b-pedidos',
  templateUrl: './b2b-pedidos.component.html',
  styleUrls: ['./b2b-pedidos.component.css'],
  providers: [HaruService]
})
export class B2bPedidosComponent implements OnInit {

  desde = '';
  hasta = '';
  prueba = '';            // '' todos, '0' reales, '1' de prueba
  soloAvisos = false;

  pedidos: any[] = [];
  cargando = false;
  error = '';

  seleccionado: any = null;   // { cabecera, lineas, original }
  cargandoDetalle = false;
  abiertas: { [id: number]: boolean } = {};
  verOriginal = false;
  confirmarBorrado: 'uno' | 'todos' | null = null;
  jsonLinea: { [id: number]: boolean } = {};   // JSON de la línea a la vista (por defecto oculto)
  marcandoTodas = false;
  origen: 'pedidos' | 'recepciones' = 'pedidos';

  /* sqlB2B/08: resultado de "Comprobar para fabricar" ({ fabricable, ko, porLinea: { idrow: { ok, motivo } } }) */
  comprobacion: any = null;
  comprobando = false;
  fabricando = false;
  confirmarFabricar = false;   // a qué vista vuelve "Volver a la lista"

  altoLineas: number | null = null;              // alto de la caja de líneas: lo que queda de pantalla bajo la cabecera

  @ViewChild('ficha', { static: false }) ficha: ElementRef;

  /* Vista "Todo lo recibido" (SOL_B2B_RECEPCION) */
  vista: 'pedidos' | 'recepciones' = 'pedidos';
  recepciones: any[] = [];
  soloFallidas = true;
  cargandoRecepciones = false;
  recepcionAbierta: number | null = null;

  constructor(private service: HaruService, private toaster: ToastrService) { }

  ngOnInit() {
    const hoy = new Date();
    this.desde = this.iso(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1));
    this.hasta = this.iso(hoy);
    this.consultar();
  }

  private iso(d: Date) {
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + dia;
  }

  get lista() {
    return this.soloAvisos ? this.pedidos.filter(p => p.lineas_aviso > 0 || p.estado === 2) : this.pedidos;
  }

  get totalConErrores() {
    return this.pedidos.filter(p => p.estado === 2).length;
  }

  cambiarVista(v: 'pedidos' | 'recepciones') {
    this.vista = v;
    if (v === 'recepciones') this.consultarRecepciones();
  }

  consultarRecepciones() {
    this.cargandoRecepciones = true;
    this.recepcionAbierta = null;
    const ruta = '/sm/b2b/recepciones?desde=' + this.desde + '&hasta=' + this.hasta + (this.soloFallidas ? '&fallidas=1' : '');
    this.service.HTTP_Get(ruta).subscribe(
      data => {
        this.cargandoRecepciones = false;
        this.recepciones = data.Table || [];
      },
      () => {
        this.cargandoRecepciones = false;
        this.toaster.error('No se han podido cargar las recepciones');
      });
  }

  /* Abre el pedido de una recepción en la vista de pedidos */
  irAPedido(r: any) {
    if (!r.pedido_id) return;
    this.origen = 'recepciones';
    this.vista = 'pedidos';
    this.cargarDetalle(r.pedido_id, true);
  }

  textoDetalle(d: any): string {
    if (d === null || d === undefined || d === '') return '';
    if (typeof d === 'string') return d;
    if (Array.isArray(d)) {
      return d.map(e => e && e.campo ? ((e.linea ? 'línea ' + e.linea + ', ' : '') + e.campo + ': ' + e.motivo)
        : (e && e.avisos ? 'línea ' + e.linea + ': ' + e.avisos.join(' · ') : JSON.stringify(e))).join(' | ');
    }
    return JSON.stringify(d);
  }

  claseResultado(r: string) {
    return r === 'recibido' || r === 'reemplazado' ? 'badge-success'
      : r === 'recibido_con_avisos' || r === 'duplicado' ? 'badge-info'
      : r === 'con_errores' ? 'badge-warning' : 'badge-danger';
  }

  descEstado(estado: number) {
    return estado === 1 ? 'Revisado' : estado === -1 ? 'Cancelado' : estado === 2 ? 'Con errores' : 'Recibido';
  }

  /* Datos del cliente final (sqlB2B/06) que hayan llegado, o null si no hay ninguno */
  clienteFinal(cab: any): string[] | null {
    const poblacion = [cab.cli_cp, cab.cli_poblacion].filter(x => x).join(' ');
    const datos = [cab.cli_nombre, cab.cli_direccion, poblacion, cab.cli_telefono, cab.cli_email].filter(x => x);
    return datos.length ? datos : null;
  }

  /* Solar Mini con sus medidas propias (sqlB2B/07); los pedidos anteriores siguen con ancho, alto y ancho2 */
  conMedidasMini(l: any): boolean {
    return !!(l.ancho_cristal || l.alto_cristal || l.ancho_exterior || l.alto_exterior);
  }

  /* Errores de formato que afectan a una línea (para resaltarla) */
  erroresDeLinea(l: any): any[] {
    const errores = (this.seleccionado && this.seleccionado.cabecera.errores) || [];
    return errores.filter(e => e.linea === l.linea);
  }

  get totalPruebas() {
    return this.pedidos.filter(p => p.prueba).length;
  }

  consultar() {
    this.cargando = true;
    this.error = '';
    let ruta = '/sm/b2b/pedidos?desde=' + this.desde + '&hasta=' + this.hasta;
    if (this.prueba !== '') ruta += '&prueba=' + this.prueba;
    this.service.HTTP_Get(ruta).subscribe(
      data => {
        this.cargando = false;
        this.pedidos = data.Table || [];
        if (this.seleccionado && !this.pedidos.some(p => p.idrow === this.seleccionado.cabecera.idrow)) this.seleccionado = null;
      },
      err => {
        this.cargando = false;
        this.error = 'No se han podido cargar los pedidos B2B';
      });
  }

  /* La ficha ocupa la pestaña en lugar de salir debajo de la lista */
  get enFicha(): boolean {
    return this.vista === 'pedidos' && !!this.seleccionado;
  }

  /* Posición del pedido abierto en la lista filtrada (-1 si no está, p. ej. abierto desde "Todo lo recibido") */
  get posicion(): number {
    if (!this.seleccionado) return -1;
    const id = this.seleccionado.cabecera.idrow;
    return this.lista.findIndex(p => p.idrow === id);
  }

  abrir(p: any) {
    this.origen = 'pedidos';
    this.cargarDetalle(p.idrow, true);
  }

  cerrarFicha() {
    this.seleccionado = null;
    if (this.origen === 'recepciones') this.vista = 'recepciones';
    this.origen = 'pedidos';
    this.confirmarBorrado = null;
    this.subir();
  }

  /* Pedido anterior (-1) o siguiente (+1) de la lista, sin volver a ella */
  irA(paso: number) {
    const i = this.posicion + paso;
    if (i < 0 || i >= this.lista.length) return;
    this.cargarDetalle(this.lista[i].idrow, true);
  }

  /* Lleva la ficha (o la lista) arriba de la pantalla y ajusta la caja de líneas al alto que queda */
  private subir() {
    setTimeout(() => {
      if (this.ficha && this.ficha.nativeElement) this.ficha.nativeElement.scrollIntoView({ block: 'start' });
      else window.scrollTo(0, 0);
      this.ajustarAlto();
    });
  }

  @HostListener('window:resize')
  ajustarAlto() {
    const caja = this.ficha && this.ficha.nativeElement ? this.ficha.nativeElement.querySelector('.b2b-lineas-caja') : null;
    if (!caja) return;
    this.altoLineas = Math.max(300, window.innerHeight - caja.getBoundingClientRect().top - 12);
  }

  lineasConAvisos(s: any): number {
    return (s.lineas || []).filter(l => l.n_avisos > 0).length;
  }

  lineasPendientes(s: any): number {
    return (s.lineas || []).filter(l => l.estado !== 1).length;
  }

  desplegarTodas(abrir: boolean) {
    this.abiertas = {};
    if (abrir) (this.seleccionado.lineas || []).forEach(l => this.abiertas[l.idrow] = true);
  }

  /* Marca como mecanizadas todas las líneas pendientes (mismo endpoint que el botón de cada línea) */
  mecanizarTodas() {
    const pendientes = (this.seleccionado.lineas || []).filter(l => l.estado !== 1);
    if (!pendientes.length) return;
    this.marcandoTodas = true;
    /* una detrás de otra, para no actualizar a la vez los contadores del mismo pedido */
    concat(...pendientes.map(l => this.service.HTTP_Post('/sm/b2b/linea/' + l.idrow + '/estado', JSON.stringify({ estado: 1 })))).pipe(toArray()).subscribe(
      () => {
        this.marcandoTodas = false;
        this.toaster.success(pendientes.length + ' línea(s) marcadas como mecanizadas');
        this.cargarDetalle(this.seleccionado.cabecera.idrow, false);
        this.consultar();
      },
      () => {
        this.marcandoTodas = false;
        this.toaster.error('No se han podido marcar todas las líneas: revisa cuáles han quedado pendientes');
        this.cargarDetalle(this.seleccionado.cabecera.idrow, false);
        this.consultar();
      });
  }

  private cargarDetalle(id: number, nuevo: boolean) {
    this.cargandoDetalle = true;
    this.confirmarBorrado = null;
    this.service.HTTP_Get('/sm/b2b/pedido/' + id).subscribe(
      data => {
        this.cargandoDetalle = false;
        this.seleccionado = data;
        /* cambian las líneas o el pedido: hay que volver a comprobar */
        this.comprobacion = null;
        this.confirmarFabricar = false;
        if (nuevo) {
          /* las líneas empiezan plegadas: el primer aviso se lee en la propia fila */
          this.abiertas = {};
          this.jsonLinea = {};
          this.verOriginal = false;
          this.subir();
        }
      },
      err => {
        this.cargandoDetalle = false;
        this.toaster.error('No se ha podido abrir el pedido');
      });
  }

  /* Atributos adicionales de la línea (lo que el configurador aún no tiene) */
  atributos(l: any): any[] {
    return (l.parametros && Array.isArray(l.parametros.atributos)) ? l.parametros.atributos : [];
  }

  impresion(l: any) {
    return l.parametros && l.parametros.impresion ? JSON.stringify(l.parametros.impresion) : '';
  }

  estadoPedido(estado: number) {
    const id = this.seleccionado.cabecera.idrow;
    this.service.HTTP_Post('/sm/b2b/pedido/' + id + '/estado', JSON.stringify({ estado })).subscribe(
      () => {
        this.toaster.success('Estado del pedido cambiado');
        this.cargarDetalle(id, false);
        this.consultar();
      },
      () => this.toaster.error('No se ha podido cambiar el estado'));
  }

  estadoLinea(l: any, estado: number) {
    this.service.HTTP_Post('/sm/b2b/linea/' + l.idrow + '/estado', JSON.stringify({ estado })).subscribe(
      () => {
        this.cargarDetalle(this.seleccionado.cabecera.idrow, false);
        this.consultar();
      },
      () => this.toaster.error('No se ha podido cambiar el estado de la línea'));
  }

  borrarPruebas(cual: 'uno' | 'todos') {
    const body = cual === 'uno' ? { id: this.seleccionado.cabecera.idrow } : {};
    this.confirmarBorrado = null;
    this.service.HTTP_Post('/sm/b2b/borrar_pruebas', JSON.stringify(body)).subscribe(
      (data: any) => {
        this.toaster.success((data.borrados || 0) + ' pedido(s) de prueba borrados');
        if (cual === 'todos' || cual === 'uno') this.seleccionado = null;
        this.consultar();
      },
      () => this.toaster.error('No se han podido borrar los pedidos de prueba'));
  }

  /* Se puede mandar a fabricación si no lo está ya, ni cancelado ni con errores de formato */
  puedeFabricar(s: any): boolean {
    return !!s && !s.cabecera.pedido_cola && s.cabecera.estado !== -1 && s.cabecera.estado !== 2 && s.lineas.length > 0;
  }

  private recibirComprobacion(data: any) {
    const porLinea = {};
    (data.lineas || []).forEach(r => porLinea[r.idrow] = r);
    this.comprobacion = { fabricable: !!data.fabricable, ko: (data.lineas || []).filter(r => !r.ok).length, porLinea };
  }

  /* Hace todo y lo deshace: dice línea a línea si se puede fabricar (no graba nada) */
  comprobar() {
    const id = this.seleccionado.cabecera.idrow;
    this.comprobando = true;
    this.confirmarFabricar = false;
    this.service.HTTP_Post('/sm/b2b/pedido/' + id + '/comprobar', '{}').subscribe(
      (data: any) => {
        this.comprobando = false;
        this.recibirComprobacion(data);
        if (!data.fabricable) this.desplegarTodas(false);
      },
      err => {
        this.comprobando = false;
        this.toaster.error((err && err.error && err.error.message) || 'No se ha podido comprobar el pedido');
      });
  }

  /* Crea el pedido en SOL_PEDIDOS_COLA con el precio del cliente y lo pasa a fabricación (500) */
  fabricar() {
    const id = this.seleccionado.cabecera.idrow;
    this.fabricando = true;
    this.service.HTTP_Post('/sm/b2b/pedido/' + id + '/fabricar', '{}').subscribe(
      (data: any) => {
        this.fabricando = false;
        this.confirmarFabricar = false;
        if (data.pedido_cola) {
          this.toaster.success('Pedido ' + data.pedido_cola + ' creado y en fabricación (pestaña "Otros")');
          this.cargarDetalle(id, false);
          this.consultar();
        } else {
          this.recibirComprobacion(data);
          this.toaster.error('No se ha fabricado: hay líneas que no se pueden fabricar');
        }
      },
      err => {
        this.fabricando = false;
        this.confirmarFabricar = false;
        this.toaster.error((err && err.error && err.error.message) || 'No se ha podido mandar a fabricación');
      });
  }

  claseEstado(estado: number) {
    return estado === 1 ? 'badge-success' : estado === -1 ? 'badge-secondary' : estado === 2 ? 'badge-danger' : 'badge-primary';
  }
}
