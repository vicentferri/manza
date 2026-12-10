import { Component, EventEmitter, OnDestroy, Output, ViewChild } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { HaruService } from '../../../services/haru.service';
import { environment } from '../../../../environments/environment';

/*
 * Actualización múltiple de tarifas del generador, con historial y ZIP.
 * La abre el buscador de tarifas (tarifasimul-search):
 *   - abrirActualizacion(ids): pide el nombre, enseña el resumen previo (se actualizarán / excluidas,
 *     avisos, artículos que cambian), lanza la actualización, enseña el progreso y el resumen final.
 *   - abrirHistorial(idrow, nombre): actualizaciones de una tarifa; al elegir una, tabla antigua,
 *     tabla nueva (celdas que cambian marcadas) y artículos que cambiaron.
 * Backend: controllers/sm/tarifas_actualizacion.js · BD: sql/sqlTarifasActualizacion.
 */
@Component({
  selector: 'app-tarifas-actualizacion',
  templateUrl: './tarifas-actualizacion.component.html',
  styleUrls: ['./tarifas-actualizacion.component.css'],
  providers: [HaruService]
})
export class TarifasActualizacionComponent implements OnDestroy {

  @ViewChild('modalActualizacion', { static: false }) modalActualizacion!: ModalDirective;
  @ViewChild('modalHistorial', { static: false }) modalHistorial!: ModalDirective;

  /* Se emite al cerrar una actualización que ha cambiado tarifas, para recargar el buscador */
  @Output() actualizado = new EventEmitter<void>();

  readonly PRODUCTOS: any = { 1: 'Enrollable', 2: 'Panel japonés', 3: 'Vertical', 4: 'Línea blanca', 5: 'Noche y día', 7: 'HoneyComb' };

  /* ---------- Actualización ---------- */
  paso: 'nombre' | 'resumen' | 'proceso' | 'final' = 'nombre';
  ids: number[] = [];
  nombre = '';
  cargando = false;
  resumen: any = null;            // respuesta de /tarifas_act/validar
  seActualizan: any[] = [];
  excluidas: any[] = [];
  lineasPorTarifa: any = {};
  abierta: number | null = null;  // tarifa del resumen con los artículos desplegados
  actId: number | null = null;
  estado: any = null;             // respuesta de /tarifas_act/:id
  private temporizador: any = null;

  /* ---------- Historial ---------- */
  historialIdrow: number | null = null;
  historialNombre = '';
  historial: any[] = [];
  detalle: any = null;            // respuesta de /tarifas_act/:id/tarifa/:idrow
  detalleAct: any = null;
  pestana: 'antigua' | 'nueva' | 'articulos' = 'nueva';

  constructor(private service: HaruService, private http: HttpClient, private toaster: ToastrService) { }

  ngOnDestroy() {
    this.pararSondeo();
  }

  /* ===================== Actualización ===================== */

  abrirActualizacion(ids: number[]) {
    this.pararSondeo();
    this.ids = (ids || []).map(Number).filter(n => n > 0);
    this.paso = 'nombre';
    this.nombre = '';
    this.resumen = null;
    this.estado = null;
    this.actId = null;
    this.abierta = null;
    this.modalActualizacion.show();
  }

  revisar() {
    const nombre = this.nombre.trim();
    if (nombre.length < 3) {
      this.toaster.warning('El nombre tiene que tener al menos 3 caracteres', 'Actualización múltiple');
      return;
    }
    this.cargando = true;
    this.service.HTTP_Post('/sm/tarifas_act/validar', JSON.stringify({ idrows: this.ids })).subscribe(
      (data: any) => {
        this.cargando = false;
        this.resumen = data;
        this.seActualizan = data.tarifas.filter((t: any) => !t.excluida);
        this.excluidas = data.tarifas.filter((t: any) => t.excluida);
        this.lineasPorTarifa = {};
        data.lineas.forEach((l: any) => (this.lineasPorTarifa[l.idrow] = this.lineasPorTarifa[l.idrow] || []).push(l));
        this.paso = 'resumen';
      },
      error => {
        this.cargando = false;
        this.toaster.error(this.mensaje(error), 'Actualización múltiple');
      });
  }

  actualizar() {
    if (!this.seActualizan.length) { return; }
    this.cargando = true;
    const body = { nombre: this.nombre.trim(), idrows: this.ids };
    this.service.HTTP_Post('/sm/tarifas_act', JSON.stringify(body)).subscribe(
      (data: any) => {
        this.cargando = false;
        this.actId = data.act_id;
        this.paso = 'proceso';
        this.sondear();
      },
      error => {
        this.cargando = false;
        this.toaster.error(this.mensaje(error), 'Actualización múltiple');
      });
  }

  private sondear() {
    this.pararSondeo();
    this.service.HTTP_Get('/sm/tarifas_act/' + this.actId).subscribe(
      (data: any) => {
        this.estado = data;
        const a = data.actualizacion;
        if (a.en_proceso || a.pendientes > 0 || a.estado === 'EN CURSO') {
          this.temporizador = setTimeout(() => this.sondear(), 2000);
        } else {
          this.paso = 'final';
        }
      },
      () => { this.temporizador = setTimeout(() => this.sondear(), 4000); });
  }

  private pararSondeo() {
    if (this.temporizador) { clearTimeout(this.temporizador); this.temporizador = null; }
  }

  get procesadas(): number {
    if (!this.estado) { return 0; }
    const a = this.estado.actualizacion;
    return a.actualizadas + a.sin_cambios + a.errores + a.excluidas - this.excluidas.length;
  }

  get porcentaje(): number {
    const total = this.seActualizan.length || 1;
    return Math.max(0, Math.min(100, Math.round(100 * this.procesadas / total)));
  }

  get noActualizadas(): any[] {
    return this.estado ? this.estado.tarifas.filter((t: any) => t.estado === 'EXCLUIDA' || t.estado === 'ERROR') : [];
  }

  cerrarActualizacion() {
    /* Mientras se procesa, cerrar la ventana no para nada: el servidor sigue */
    this.pararSondeo();
    this.modalActualizacion.hide();
    if (this.actId) { this.actualizado.emit(); }
  }

  toggle(idrow: number) {
    this.abierta = this.abierta === idrow ? null : idrow;
  }

  /* ===================== Historial ===================== */

  abrirHistorial(idrow: number, nombre: string) {
    this.historialIdrow = idrow;
    this.historialNombre = nombre || '';
    this.historial = [];
    this.detalle = null;
    this.detalleAct = null;
    this.modalHistorial.show();
    this.service.HTTP_Get('/sm/tarifas_act_historial/' + idrow).subscribe(
      (data: any) => { this.historial = data; },
      error => this.toaster.error(this.mensaje(error), 'Historial'));
  }

  verActualizacion(h: any) {
    this.detalleAct = h;
    this.detalle = null;
    if (h.estado !== 'ACTUALIZADA' && h.estado !== 'SIN CAMBIOS') { return; }
    this.service.HTTP_Get('/sm/tarifas_act/' + h.act_id + '/tarifa/' + this.historialIdrow).subscribe(
      (data: any) => {
        this.detalle = data;
        this.pestana = 'nueva';
      },
      error => this.toaster.error(this.mensaje(error), 'Historial'));
  }

  /* Celda de la tabla antigua de la misma fila (mismo alto), para marcar lo que cambia */
  valorAntiguo(fila: any, campo: string): any {
    if (!this.detalle) { return null; }
    const f = this.detalle.antigua.find((a: any) => Number(a.c00) === Number(fila.c00));
    return f ? f[campo] : null;
  }

  cambia(fila: any, campo: string): string {
    if (!this.detalle || !this.detalle.antigua.length) { return ''; }
    const antes = this.valorAntiguo(fila, campo);
    const ahora = fila[campo];
    if (antes === null || antes === undefined || ahora === null || ahora === undefined) { return ''; }
    if (Number(ahora) > Number(antes)) { return 'sube'; }
    if (Number(ahora) < Number(antes)) { return 'baja'; }
    return '';
  }

  /* ===================== Comunes ===================== */

  descargarZip(actId: number, nombre: string) {
    const headers = new HttpHeaders({ Authorization: localStorage.getItem('registerToken') || 'KK' });
    const url = environment.nh_host_ip + '/api/sm/tarifas_act/' + actId + '/zip';
    this.http.get(url, { headers, responseType: 'blob' }).subscribe(
      blob => {
        const enlace = document.createElement('a');
        enlace.href = URL.createObjectURL(blob);
        enlace.download = String(nombre || 'actualizacion').replace(/[\\/:*?"<>|]/g, ' ').trim() + '.zip';
        document.body.appendChild(enlace);
        enlace.click();
        setTimeout(() => { URL.revokeObjectURL(enlace.href); enlace.remove(); }, 1000);
      },
      () => this.toaster.error('No se ha podido descargar el ZIP', 'Actualización múltiple'));
  }

  num(v: any, decimales = 2): string {
    if (v === null || v === undefined || v === '') { return '-'; }
    return Number(v).toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: 4 });
  }

  txt(v: any): string {
    return v === null || v === undefined || v === '' ? '-' : String(v);
  }

  avisos(texto: string): string[] {
    return String(texto || '').split('\n').map(a => a.trim()).filter(a => a);
  }

  producto(tipo: number): string {
    return this.PRODUCTOS[tipo] || ('Tipo ' + tipo);
  }

  private mensaje(error: any): string {
    return (error && error.error && error.error.message) || (error && error.message) || 'Error';
  }
}
