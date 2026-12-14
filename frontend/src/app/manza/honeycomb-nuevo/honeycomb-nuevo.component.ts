import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, HostBinding } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { CortinaTipo } from '../config/CortinaTipo';
import { errorPasoMedidas, PASO_MEDIDA_HONEYCOMB } from '../config/medidas';
import { AccConfiguradorService } from '../enrollable-nuevo/acc-configurador.service';

/*
 * HoneyComb NUEVA (sql/sqlHoney/31-36, 2026-12-02): las listas de Configuración → Productos → HoneyComb (colores de perfil,
 * accionamientos y tejidos del maestro), el precio del generador de tarifas más los suplementos y el alta en el servidor.
 * No hereda de la HoneyComb de siempre (manza-honeycomb), que sigue intacta para los clientes con la HoneyComb en motor
 * ANTIGUO (hoy, todos; Leroy hasta su migración). Solo lo pinta config.component con el perfil del cliente en motor NUEVO.
 *
 * Pasos: medidas (ancho 40-120 y alto 40-280, de 0,1 en 0,1; los límites del tejido en el perfil los recortan) → tejido
 * (nombre y color del maestro) → color de perfil → accionamiento → precio (POST /acc_cfg/hc/precio, con desglose).
 * Solo se añade a la cesta con el precio calculado para la configuración actual; al grabar, el servidor lo vuelve a calcular.
 *
 * La línea viaja en la cesta como un CortinaTipo de tipo 7 con los textos para la cesta y el resumen (tejido, color, color de
 * perfil y accionamiento con los nombres del perfil), los importes de siempre (T7_PVP = total, T7_PVP_C1) y la selección
 * nueva en `nhc`, que es lo que graba el backend (sp_acc_hc_*_tipo_7_add).
 */
@Component({
   selector: 'manza-honeycomb-nuevo',
   templateUrl: './honeycomb-nuevo.component.html',
   styleUrls: ['../enrollable-nuevo/enrollable-nuevo.component.css']
})
export class HoneycombNuevoComponent implements OnChanges {

   @Input() Cliente: string = '-1';
   @Input() codeCentro: string = '-1';
   @Input() SubCliente: string = '2';
   @Input() ReferenciaTienda: string = '';
   /* el contenedor está editando una línea de «Pedido en curso»: el botón dice «Guardar cambios» (rediseño, fase 5) */
   @Input() modoEdicion = false;
   /* Configurador Visual o Express (rediseño, fase 7): en Express, rejilla compacta y todo en desplegables */
   @Input() modo: 'visual' | 'express' = 'visual';
   @HostBinding('class.enx-express') get esExpress(): boolean { return this.modo === 'express'; }
   @Output() onAdd = new EventEmitter<CortinaTipo>();

   readonly pasoMedida = PASO_MEDIDA_HONEYCOMB;

   /* respuesta de GET /acc_cfg/hc/opciones */
   opc: any = null;
   cargando = false;

   ancho: number = null;
   alto: number = null;
   cantidad = 1;

   /* tejido del maestro: nombre (HONEYCOMB OPACO...) y color; tejido = id de la fila del maestro */
   nombreTejido = '';
   tejido = '';
   colorPerfil = '';
   accionamiento = '';

   /* precio: resultado del cálculo y la configuración para la que se calculó */
   precio: any = null;
   precioError = '';
   precioAviso = '';
   calculando = false;
   private precioFirma = '';

   /* línea de la cesta que llega antes que las opciones (el componente se crea al pulsar Modificar) */
   private edicionPendiente: any = null;

   constructor(private acc: AccConfiguradorService, private toaster: ToastrService) { }

   ngOnChanges(changes: SimpleChanges): void {
      if ((changes['Cliente'] || changes['SubCliente']) && parseInt(this.Cliente, 10) > 0) { this.cargarOpciones(); }
   }

   // ─── CARGA ─────────────────────────────────────────────────────────────────────

   private cargarOpciones(): void {
      this.cargando = true;
      this.acc.hcOpciones(this.Cliente).subscribe(
         data => {
            this.opc = data;
            this.cargando = false;
            if (this.edicionPendiente) {
               const item = this.edicionPendiente;
               this.edicionPendiente = null;
               this.cargarEdicion(item);
            } else {
               this.autoElegir();
            }
         },
         err => {
            this.opc = null;
            this.cargando = false;
            this.toaster.error((err && err.error && err.error.message) || 'No se pudieron cargar las opciones de la HoneyComb', 'Configurador');
         }
      );
   }

   // ─── LISTAS ────────────────────────────────────────────────────────────────────

   private porId(lista: any[], id: any): any {
      return (lista || []).find(x => String(x.id) === String(id)) || null;
   }

   get coloresPerfil(): any[] { return this.opc ? this.opc.coloresPerfil || [] : []; }
   get accionamientos(): any[] { return this.opc ? this.opc.accionamientos || [] : []; }
   get tejidos(): any[] { return this.opc ? this.opc.tejidos || [] : []; }

   get nombresTejido(): string[] {
      const n = this.tejidos.map(t => t.nombre);
      return n.filter((v, i) => n.indexOf(v) === i).sort();
   }
   get coloresTejido(): any[] { return this.tejidos.filter(t => t.nombre === this.nombreTejido); }
   get tejidoSel(): any { return this.porId(this.tejidos, this.tejido); }
   get perfilSel(): any { return this.porId(this.coloresPerfil, this.colorPerfil); }
   get accionamientoSel(): any { return this.porId(this.accionamientos, this.accionamiento); }

   /* Medidas de la HoneyComb; los límites del tejido en el perfil del cliente, si los tiene, las SUSTITUYEN (también para
      abrirlas: Leroy, ancho mínimo 30, como en su configurador de siempre). El servidor hace lo mismo */
   private limite(clave: string): number {
      const m = (this.opc && this.opc.medidas) || {};
      const l = (this.tejidoSel && this.tejidoSel.limites) || {};
      const t = l[clave];
      return t === null || t === undefined ? Number(m[clave]) : Number(t);
   }
   get anchoMin(): number { return this.limite('ancho_min'); }
   get anchoMax(): number { return this.limite('ancho_max'); }
   get altoMin(): number { return this.limite('alto_min'); }
   get altoMax(): number { return this.limite('alto_max'); }

   /* Si una lista solo tiene una opción, se elige sola; el accionamiento empieza por el primero (Manual) */
   private autoElegir(): void {
      if (!this.nombreTejido && this.nombresTejido.length === 1) { this.nombreTejido = this.nombresTejido[0]; }
      if (!this.tejido && this.coloresTejido.length === 1) { this.tejido = String(this.coloresTejido[0].id); }
      if (!this.colorPerfil && this.coloresPerfil.length === 1) { this.colorPerfil = String(this.coloresPerfil[0].id); }
      if (!this.accionamiento && this.accionamientos.length > 0) { this.accionamiento = String(this.accionamientos[0].id); }
   }

   cambiarNombreTejido(): void {
      this.tejido = '';
      this.autoElegir();
   }

   // ─── PRECIO Y CESTA ────────────────────────────────────────────────────────────

   private validar(): string {
      if (!(this.ancho > 0) || !(this.alto > 0)) { return 'Indique el ancho y el alto'; }
      const errorMedida = errorPasoMedidas({ 'Ancho': this.ancho, 'Alto': this.alto }, this.pasoMedida);
      if (errorMedida) { return errorMedida; }
      if (this.ancho < this.anchoMin || this.ancho > this.anchoMax) { return 'El ancho debe estar entre ' + this.anchoMin + ' y ' + this.anchoMax + ' cm'; }
      if (this.alto < this.altoMin || this.alto > this.altoMax) { return 'El alto debe estar entre ' + this.altoMin + ' y ' + this.altoMax + ' cm'; }
      if (!(this.cantidad > 0) || Math.floor(this.cantidad) !== Number(this.cantidad)) { return 'Indique la cantidad'; }
      if (!this.tejidoSel) { return 'Seleccione el tejido y su color'; }
      if (!this.perfilSel) { return 'Seleccione el color de perfil'; }
      if (!this.accionamientoSel) { return 'Seleccione el accionamiento'; }
      return '';
   }

   /* Lo que determina el precio: si cambia algo, el precio calculado deja de valer */
   private get firma(): string {
      return JSON.stringify({ a: this.ancho, h: this.alto, c: this.cantidad, t: this.tejido, p: this.colorPerfil, ac: this.accionamiento });
   }

   get precioVigente(): boolean {
      return !!this.precio && this.precioFirma === this.firma;
   }

   CalcularPrecio(): void {
      const error = this.validar();
      if (error) { this.toaster.error(error, 'ATENCIÓN'); return; }
      const firma = this.firma;
      this.calculando = true;
      this.precio = null;
      this.precioError = '';
      this.precioAviso = '';
      this.acc.hcPrecio(this.Cliente, this.construirLinea()).subscribe(
         data => {
            this.calculando = false;
            this.precio = data;
            this.precioFirma = firma;
            this.precioAviso = data.aviso || '';
         },
         err => {
            this.calculando = false;
            const cuerpo = err && err.error ? err.error : {};
            this.precioError = cuerpo.message && cuerpo.message !== 'KO' ? cuerpo.message : 'No se pudo calcular el precio';
            this.precioAviso = cuerpo.aviso || '';
         }
      );
   }

   Agregar(): void {
      const error = this.validar();
      if (error) { this.toaster.error(error, 'ATENCIÓN'); return; }
      if (!this.precioVigente) { this.toaster.error('Calcule el precio antes de añadir a la cesta', 'ATENCIÓN'); return; }
      const t = this.construirLinea();
      /* importes para la cesta (el servidor los vuelve a calcular al grabar): T7_PVP es el total de la línea, como siempre */
      t.precios.T7_PVP = Number(this.precio.total);
      t.precios.T7_PVP_C1 = this.precio.c1 || '';
      (t as any).desglose = this.precio.desglose;
      (t as any).pvp_unitario = Number(this.precio.unitario);
      this.precio = null;
      this.onAdd.emit(t);
      this.toaster.success('Añadido a la cesta', 'Configurador');
   }

   /* La línea tal como viaja en la cesta y al backend: textos para la cesta (nombres del perfil) y la selección nueva (nhc) */
   private construirLinea(): CortinaTipo {
      const tj = this.tejidoSel;
      const pf = this.perfilSel;
      const ac = this.accionamientoSel;
      const t = new CortinaTipo(this.codeCentro);
      t.HoneyComb_Add(Number(this.ancho), Number(this.alto), Number(this.cantidad),
         -1, tj ? tj.nombre : '', -1, tj ? tj.color : '',
         -1, pf ? pf.nombre : '', -1, ac ? ac.nombre : '',
         { T7_PVP: 0, T7_PVP_C1: '', T7_Fecha_Entrega: '', T7_Transporte: 0 });
      /* código del tejido del cliente (Leroy: el de su perfil), no el 48007280 fijo de la HoneyComb de siempre */
      t.codigoprov = tj && tj.ref ? tj.ref : '';
      (t as any).nhc = {
         color_perfil: pf ? pf.id : null,
         accionamiento: ac ? ac.id : null,
         tejido: tj ? tj.id : null
      };
      return t;
   }

   // ─── EDICIÓN DESDE LA CESTA ────────────────────────────────────────────────────

   /* Línea de la cesta: la nueva (nhc) o una de las de siempre (sin nhc: sus colores de perfil y accionamientos tienen los
      mismos ids que las listas nuevas; el tejido se busca por su color) */
   cargarEdicion(item: any): void {
      if (!item) { return; }
      if (!this.opc) { this.edicionPendiente = item; return; }
      const n = item.nhc || {};
      const txt = (v: any) => (v === null || v === undefined || Number(v) < 0 ? '' : String(v));
      this.ancho = Number(item.ancho);
      this.alto = Number(item.alto);
      this.cantidad = Number(item.cantidad) || 1;
      this.colorPerfil = txt(item.nhc ? n.color_perfil : item.color_perfil_id);
      this.accionamiento = txt(item.nhc ? n.accionamiento : item.hc_accionamiento_id);
      let tj = item.nhc ? this.porId(this.tejidos, n.tejido) : null;
      if (!item.nhc) {
         /* de siempre: GRIS CLARO / GRIS OSCURO son CLARO / OSCURO en el maestro */
         const color = String(item.tej_color_text || '').toUpperCase().replace(/^GRIS /, '');
         tj = this.tejidos.find(t => String(t.color).toUpperCase() === color) || null;
      }
      this.nombreTejido = tj ? tj.nombre : '';
      this.tejido = tj ? String(tj.id) : '';
      if (!tj) { this.toaster.warning('El tejido de esta línea no está disponible: elija otro', 'Configurador'); }
      if ((this.colorPerfil && !this.perfilSel) || (this.accionamiento && !this.accionamientoSel)) {
         this.toaster.warning('Alguna opción de esta línea ya no está disponible: revísela', 'Configurador');
      }
      if (!this.perfilSel) { this.colorPerfil = ''; }
      if (!this.accionamientoSel) { this.accionamiento = ''; }
      this.autoElegir();
      this.precio = null;
      this.precioError = '';
      this.precioAviso = '';
   }
}
