import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild } from '@angular/core';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { HaruService } from '../../../services/haru.service';

/*
 * Control de una tarifa del generador: observaciones, firma del jefe (solo los usuarios autorizados y con
 * contraseña; se pierde sola al cambiar la tarifa), creación, última actualización múltiple y registro.
 * Se usa en la ficha de la tarifa (tarifasimul) y en una ventana del buscador (tarifasimul-search).
 * Backend: controllers/sm/tarifas_control.js · BD: sql/sqlTarifasControl.
 */
@Component({
  selector: 'app-tarifa-control',
  templateUrl: './tarifa-control.component.html',
  styleUrls: ['./tarifa-control.component.css'],
  providers: [HaruService]
})
export class TarifaControlComponent implements OnChanges {

  @Input() idrow: number | null = null;
  /* Se emite cuando cambian las observaciones o la firma, para recargar la rejilla del buscador */
  @Output() cambiado = new EventEmitter<void>();

  @ViewChild('modalFirma', { static: false }) modalFirma!: ModalDirective;

  datos: any = null;              // respuesta de GET /tarifa_control/:idrow
  cargando = false;
  observaciones = '';
  guardando = false;
  clave = '';
  firmando = false;
  verRegistro = false;

  readonly EVENTOS: any = {
    'CREADA': 'Creada',
    'OBSERVACIONES': 'Observaciones',
    'FIRMADA': 'Firmada',
    'FIRMA QUITADA': 'Firma quitada',
    'FIRMA PERDIDA': 'Firma perdida',
    'ACTUALIZACION MULTIPLE': 'Actualización múltiple',
    /* sqlTarifasControl/02: cambios hechos desde la ficha */
    'CAMBIO TARIFA': 'Cambio en la tarifa',
    'ARTICULO AÑADIDO': 'Artículo añadido',
    'ARTICULO QUITADO': 'Artículo quitado',
    'CAMBIO ARTICULO': 'Cambio en artículo',
    'CAMBIO MANO DE OBRA': 'Cambio mano de obra'
  };

  constructor(private service: HaruService, private toaster: ToastrService) { }

  ngOnChanges(changes: SimpleChanges) {
    if (changes.idrow) { this.cargar(); }
  }

  cargar() {
    this.datos = null;
    this.verRegistro = false;
    if (!(Number(this.idrow) > 0)) { return; }
    this.cargando = true;
    this.service.HTTP_Get('/sm/tarifa_control/' + this.idrow).subscribe(
      (data: any) => {
        this.cargando = false;
        this.datos = data;
        this.observaciones = data.tarifa.observaciones || '';
      },
      error => {
        this.cargando = false;
        this.toaster.error(this.mensaje(error), 'Control de la tarifa');
      });
  }

  get obsCambiadas(): boolean {
    return !!this.datos && (this.observaciones || '').trim() !== (this.datos.tarifa.observaciones || '').trim();
  }

  guardarObservaciones() {
    if (!this.datos || !this.obsCambiadas) { return; }
    this.guardando = true;
    const body = { idrow: this.idrow, observaciones: this.observaciones };
    this.service.HTTP_Post('/sm/tarifa_control/observaciones', JSON.stringify(body)).subscribe(
      () => {
        this.guardando = false;
        this.toaster.success('Observaciones guardadas', 'Control de la tarifa');
        this.cargar();
        this.cambiado.emit();
      },
      error => {
        this.guardando = false;
        this.toaster.error(this.mensaje(error), 'Control de la tarifa');
      });
  }

  abrirFirma() {
    this.clave = '';
    this.modalFirma.show();
  }

  firmar() {
    if (!this.clave) { return; }
    this.firmando = true;
    this.service.HTTP_Post('/sm/tarifa_control/firmar', JSON.stringify({ idrow: this.idrow, clave: this.clave })).subscribe(
      () => {
        this.firmando = false;
        this.clave = '';
        this.modalFirma.hide();
        this.toaster.success('Tarifa firmada', 'Firma');
        this.cargar();
        this.cambiado.emit();
      },
      error => {
        this.firmando = false;
        this.clave = '';
        this.toaster.error(this.mensaje(error), 'Firma');
      });
  }

  quitarFirma() {
    if (!confirm('¿Quitar la firma de esta tarifa?')) { return; }
    this.service.HTTP_Post('/sm/tarifa_control/quitar_firma', JSON.stringify({ idrow: this.idrow })).subscribe(
      () => {
        this.toaster.success('Firma quitada', 'Firma');
        this.cargar();
        this.cambiado.emit();
      },
      error => this.toaster.error(this.mensaje(error), 'Firma'));
  }

  evento(e: string): string {
    return this.EVENTOS[e] || e;
  }

  fecha(v: any): string {
    if (!v) { return '-'; }
    const d = new Date(v);
    if (isNaN(d.getTime())) { return '-'; }
    const dos = (n: number) => String(n).padStart(2, '0');
    return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
  }

  private mensaje(error: any): string {
    return (error && error.error && error.error.message) || (error && error.message) || 'Error';
  }
}
