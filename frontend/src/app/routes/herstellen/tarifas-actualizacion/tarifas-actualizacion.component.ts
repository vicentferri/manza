import { Component, EventEmitter, OnDestroy, Output, ViewChild } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { HaruService } from '../../../services/haru.service';
import { environment } from '../../../../environments/environment';
import { SearchArtikelComponent } from '../../../shared/search-artikel/search-artikel.component';
import * as XLSX from 'xlsx';

/*
 * Actualización múltiple de tarifas del generador, con historial y ZIP.
 * La abre el buscador de tarifas (tarifasimul-search):
 *   - abrirActualizacion(ids): pide el nombre, enseña el resumen previo (se actualizarán / excluidas,
 *     avisos, artículos que cambian), lanza la actualización, enseña el progreso y el resumen final.
 *   - abrirPorLista(): igual, pero las tarifas se pegan (idrow, una por línea, p. ej. una columna de
 *     Excel) o se cargan de un Excel/CSV/TXT; antes de seguir se comprueba qué idrow existen.
 *   - abrirHistorial(idrow, nombre): actualizaciones de una tarifa; al elegir una, tabla antigua,
 *     tabla nueva (celdas que cambian marcadas) y artículos que cambiaron.
 * En el paso del nombre se elige el tipo: «Precios» (la de siempre) o «Cambio de artículos» (artículos a
 * quitar y a añadir; con «Solo sustituir», 1 y 1 y solo donde se quita; script 07).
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
  paso: 'lista' | 'nombre' | 'resumen' | 'proceso' | 'final' = 'nombre';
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

  /* ---------- Actualización por lista ---------- */
  porLista = false;
  textoLista = '';
  lista: any = null;              // resultado de comprobarLista()
  @ViewChild('ficheroLista', { static: false }) ficheroLista: any;

  /* ---------- Cambio de artículos ---------- */
  tipo: 'PRECIOS' | 'ARTICULOS' = 'PRECIOS';
  soloSustituir = false;
  quitar: any[] = [];             // artículos a quitar (datos de /tarifas_act/articulos)
  anadir: any[] = [];             // artículos a añadir
  codigoArticulo = '';            // códigos de Solupyme tecleados para añadir a una lista sin usar el buscador
  buscadorVisible = false;
  sinCambios: any[] = [];         // revisión: tarifas en las que no hay nada que quitar ni añadir
  @ViewChild('buscador', { static: false }) buscador!: SearchArtikelComponent;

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
    this.porLista = false;
    this.ids = (ids || []).map(Number).filter(n => n > 0);
    this.paso = 'nombre';
    this.nombre = '';
    this.resumen = null;
    this.estado = null;
    this.actId = null;
    this.abierta = null;
    this.tipo = 'PRECIOS';
    this.soloSustituir = false;
    this.quitar = [];
    this.anadir = [];
    this.codigoArticulo = '';
    this.buscadorVisible = false;
    this.sinCambios = [];
    this.modalActualizacion.show();
  }

  /* ===================== Cambio de artículos ===================== */

  get esArticulos(): boolean {
    return this.tipo === 'ARTICULOS';
  }

  /* Pide los datos de los artículos (por idrow o por código de Solupyme) y los pone en la lista de quitar ('Q')
     o de añadir ('A') */
  private anadirArticulos(destino: 'Q' | 'A', ids: number[], codigos: string[] = []) {
    ids = (ids || []).map(Number).filter(n => n > 0);
    if (!ids.length && !codigos.length) {
      this.toaster.warning('No has elegido ningún artículo', 'Cambio de artículos');
      return;
    }
    const body = codigos.length ? { codigos } : { ids };
    this.service.HTTP_Post('/sm/tarifas_act/articulos', JSON.stringify(body)).subscribe(
      (data: any[]) => {
        const lista = destino === 'Q' ? this.quitar : this.anadir;
        const otra = destino === 'Q' ? this.anadir : this.quitar;
        let noExisten: string[];
        if (codigos.length) {
          const encontrados = new Set((data || []).map(a => String(a.cod_solupyme || '').trim().toUpperCase()));
          noExisten = codigos.filter(c => !encontrados.has(c.toUpperCase()));
        } else {
          const encontrados = new Set((data || []).map(a => Number(a.articulo)));
          noExisten = ids.filter(id => !encontrados.has(id)).map(String);
        }
        if (noExisten.length) {
          this.toaster.warning('No existe' + (noExisten.length > 1 ? 'n' : '') + ': ' + noExisten.join('; ')
            + (codigos.length ? ' (el código tiene que ser exacto, con sus ceros a la izquierda)' : ''), 'Cambio de artículos');
        }
        (data || []).forEach(a => {
          if (otra.some(o => o.articulo === a.articulo)) {
            this.toaster.warning(String(a.cod_solupyme || a.articulo).trim() + ' ya está en la otra lista', 'Cambio de artículos');
          } else if (!lista.some(o => o.articulo === a.articulo)) {
            lista.push(a);
          }
        });
      },
      error => this.toaster.error(this.mensaje(error), 'Cambio de artículos'));
  }

  desdeBuscador(destino: 'Q' | 'A') {
    if (!this.buscador) { return; }
    this.anadirArticulos(destino, this.buscador.getRows());
    this.buscador.clearSelection();
  }

  /* Códigos de Solupyme separados por punto y coma o uno por línea (columna de Excel). No se separa por comas
     ni espacios: hay códigos que los llevan dentro (03905,03905, 2.VOLO S-R) */
  porCodigo(destino: 'Q' | 'A') {
    const vistos = new Set<string>();
    const codigos = String(this.codigoArticulo || '').split(/[;\r\n\t]+/).map(c => c.trim()).filter(c => {
      const k = c.toUpperCase();
      if (!c || vistos.has(k)) { return false; }
      vistos.add(k);
      return true;
    });
    if (!codigos.length) { return; }
    this.anadirArticulos(destino, [], codigos);
    this.codigoArticulo = '';
  }

  sacarDeLista(lista: any[], a: any) {
    const i = lista.indexOf(a);
    if (i >= 0) { lista.splice(i, 1); }
  }

  /* Comprobación antes de la revisión; null si todo está bien */
  private problemaArticulos(): string | null {
    if (!this.quitar.length && !this.anadir.length) { return 'Elige al menos un artículo a quitar o a añadir'; }
    if (this.soloSustituir && (this.quitar.length !== 1 || this.anadir.length !== 1)) {
      return 'Con «Solo sustituir» hay que elegir exactamente un artículo a quitar y uno a añadir';
    }
    return null;
  }

  private cuerpo(): any {
    const body: any = { nombre: this.nombre.trim(), idrows: this.ids };
    if (this.esArticulos) {
      body.tipo = 'ARTICULOS';
      body.quitar = this.quitar.map(a => a.articulo);
      body.anadir = this.anadir.map(a => a.articulo);
      body.solo_sustituir = this.soloSustituir;
    }
    return body;
  }

  /* Líneas de la revisión de una tarifa, por acción */
  lineasDe(idrow: number, accion: string): any[] {
    return (this.lineasPorTarifa[idrow] || []).filter((l: any) => l.accion === accion);
  }

  /* ===================== Actualización por lista ===================== */

  abrirPorLista() {
    this.abrirActualizacion([]);
    this.porLista = true;
    this.textoLista = '';
    this.lista = null;
    this.paso = 'lista';
  }

  /* Saca los idrow del texto pegado. Por línea se coge la primera celda (si se pegan varias columnas
     de Excel, la primera tiene que ser el idrow); si todo viene en una sola línea, se separa por
     espacios, comas o punto y coma. Acepta 1.226 (miles de Excel) y 1226,00 / 1226.00 */
  private leerLista(texto: string): { ids: number[], invalidas: string[], cabecera: string } {
    let celdas = String(texto || '').split(/\r?\n/).map(l => l.split('\t')[0].trim()).filter(c => c);
    /* Primera celda con letras (p. ej. «idrow»): cabecera de la columna, se ignora */
    const cabecera = celdas.length > 1 && /[a-zñáéíóú]/i.test(celdas[0]) ? celdas.shift() as string : '';
    if (celdas.length === 1) { celdas = celdas[0].split(/[\s,;]+/).filter(c => c); }
    const ids: number[] = [];
    const invalidas: string[] = [];
    celdas.forEach(c => {
      let v = c.replace(/^["']|["']$/g, '').trim();
      if (/^\d{1,3}(\.\d{3})+$/.test(v)) { v = v.replace(/\./g, ''); }
      v = v.replace(/[.,]0+$/, '');
      if (/^\d+$/.test(v) && Number(v) > 0) { ids.push(Number(v)); } else { invalidas.push(c); }
    });
    return { ids, invalidas, cabecera };
  }

  comprobarLista() {
    const leido = this.leerLista(this.textoLista);
    if (!leido.ids.length) {
      this.toaster.warning('La lista no tiene ningún idrow válido', 'Actualización por lista');
      return;
    }
    const vistos = new Set<number>();
    const repetidas = new Set<number>();
    leido.ids.forEach(id => { if (vistos.has(id)) { repetidas.add(id); } vistos.add(id); });
    const unicos = Array.from(vistos);
    this.cargando = true;
    this.service.HTTP_Post('/sm/tarifas_act/resolver', JSON.stringify({ idrows: unicos })).subscribe(
      (data: any) => {
        this.cargando = false;
        const encontradas: any[] = data.tarifas || [];
        const existe = new Set(encontradas.map(t => Number(t.idrow)));
        this.lista = {
          lineas: leido.ids.length + leido.invalidas.length,
          encontradas,
          inactivas: encontradas.filter(t => !t.activa).length,
          cabecera: leido.cabecera,
          noEncontradas: unicos.filter(id => !existe.has(id)),
          repetidas: Array.from(repetidas),
          invalidas: leido.invalidas
        };
      },
      error => {
        this.cargando = false;
        this.toaster.error(this.mensaje(error), 'Actualización por lista');
      });
  }

  /* Si se cambia el texto después de comprobar, hay que volver a comprobar */
  listaCambiada() {
    this.lista = null;
  }

  continuarLista() {
    if (!this.lista || !this.lista.encontradas.length) { return; }
    const problemas = this.lista.noEncontradas.length + this.lista.invalidas.length;
    if (problemas && !confirm(problemas + ' línea(s) de la lista no son tarifas del generador y no se actualizarán. ¿Seguir con las '
      + this.lista.encontradas.length + ' encontradas?')) { return; }
    this.ids = this.lista.encontradas.map((t: any) => Number(t.idrow));
    this.paso = 'nombre';
  }

  /* Excel (primera columna de la primera hoja), CSV o TXT → al cuadro de texto, para revisarlo y comprobar */
  cargarFicheroLista(event: any) {
    const fichero: File = event && event.target && event.target.files && event.target.files[0];
    if (!fichero) { return; }
    const lector = new FileReader();
    const esExcel = /\.xlsx?$/i.test(fichero.name);
    lector.onload = (e: any) => {
      try {
        if (esExcel) {
          const libro = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
          const hoja = libro.Sheets[libro.SheetNames[0]];
          const filas: any[][] = XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true, blankrows: false });
          this.textoLista = filas.map(f => (f && f.length ? String(f[0] === null || f[0] === undefined ? '' : f[0]) : '')).join('\n');
        } else {
          this.textoLista = String(e.target.result || '').split(/\r?\n/).map(l => l.split(/[\t;,]/)[0]).join('\n');
        }
        this.listaCambiada();
      } catch (err) {
        this.toaster.error('No se ha podido leer el fichero', 'Actualización por lista');
      }
      if (this.ficheroLista) { this.ficheroLista.nativeElement.value = ''; }
    };
    if (esExcel) { lector.readAsArrayBuffer(fichero); } else { lector.readAsText(fichero); }
  }

  /* Idrow de las tarifas que no se actualizaron, una por línea, para corregirlas y lanzarlas en otra tanda */
  copiarNoActualizadas() {
    const texto = this.noActualizadas.map((t: any) => t.idrow).join('\n');
    const area = document.createElement('textarea');
    area.value = texto;
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
    this.toaster.success(this.noActualizadas.length + ' idrow copiados al portapapeles', 'Actualización múltiple');
  }

  revisar() {
    const nombre = this.nombre.trim();
    if (nombre.length < 3) {
      this.toaster.warning('El nombre tiene que tener al menos 3 caracteres', 'Actualización múltiple');
      return;
    }
    const problema = this.esArticulos ? this.problemaArticulos() : null;
    if (problema) {
      this.toaster.warning(problema, 'Cambio de artículos');
      return;
    }
    this.cargando = true;
    this.service.HTTP_Post('/sm/tarifas_act/validar', JSON.stringify(this.cuerpo())).subscribe(
      (data: any) => {
        this.cargando = false;
        this.resumen = data;
        /* En el cambio de artículos, las que no tienen nada que quitar ni añadir quedarán «sin cambios» */
        this.seActualizan = data.tarifas.filter((t: any) => !t.excluida && (!this.esArticulos || t.quitar + t.anadir > 0));
        this.sinCambios = this.esArticulos ? data.tarifas.filter((t: any) => !t.excluida && t.quitar + t.anadir === 0) : [];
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
    this.service.HTTP_Post('/sm/tarifas_act', JSON.stringify(this.cuerpo())).subscribe(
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

  /* Tarifas que se procesan (las «sin cambios» del cambio de artículos también pasan por el proceso) */
  get aProcesar(): number {
    return this.seActualizan.length + this.sinCambios.length;
  }

  get porcentaje(): number {
    const total = this.aProcesar || 1;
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
    /* Cambio de artículos sin nada que cambiar: la tarifa no se tocó (no hay mapas) */
    if (h.tipo === 'ARTICULOS' && h.estado === 'SIN CAMBIOS') { return; }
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

  resultado(h: any): string {
    switch (h.estado) {
      case 'ACTUALIZADA': return h.tipo === 'ARTICULOS' ? 'Artículos cambiados' : 'Actualizada';
      case 'SIN CAMBIOS': return h.tipo === 'ARTICULOS' ? 'Sin nada que cambiar' : 'Sin cambios de precio';
      case 'EXCLUIDA': return 'Excluida';
      case 'ERROR': return 'Error';
      default: return 'Pendiente';
    }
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
