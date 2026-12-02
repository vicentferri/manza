import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CortinaTipo } from '../config/CortinaTipo';

/*
 * Línea de HoneyComb en la cesta y en la ventana de finalizar: la de siempre y la nueva (sql/sqlHoney/31-36, con nhc), que
 * además enseña su accionamiento y el desglose del precio (item.desglose, lo pone manza-honeycomb-nuevo o config.component
 * al cargar un presupuesto).
 */
@Component({
   selector: 'app-preview-7',
   templateUrl: './preview-7.component.html',
   styleUrls: ['./preview-7.component.css']
})
export class Preview7Component {

   @Input() item!: CortinaTipo;
   @Input() esLeroy = false;
   @Input() soloLectura = false; // en la ventana de finalizar: sin MODIFICAR ni BORRAR
   @Output() onDelete = new EventEmitter<CortinaTipo>();
   @Output() onEdit = new EventEmitter<CortinaTipo>();
   readonly CODIGO_48 = '48007280';
   // Detalle técnico y desglose de precio, plegados por defecto
   verDetalle = false;

   get nueva(): boolean { return !!(this.item as any).nhc; }
   /* código del tejido para Leroy: la línea nueva, el de su perfil (puede no tener); la de siempre, el 48 de siempre */
   get codigo(): string { return this.nueva ? (this.item.codigoprov || '') : (this.item.codigoprov || this.CODIGO_48); }
   get desglose(): any[] { return (this.item as any).desglose || []; }

   DeleteLine(item: CortinaTipo) { this.onDelete.emit(item); }
   EditLine(item: CortinaTipo) { this.onEdit.emit(item); }
}