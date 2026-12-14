import { Component, ElementRef, EventEmitter, Input, Output } from '@angular/core';

/* Atajo «Color componentes»: los colores de varias listas, uno por código (el primero que aparece, con su hex si alguno lo
   tiene). Son los mismos objetos de las listas, para que el componente no los vuelva a pintar en cada revisión. */
export function unionPorCodigo(listas: any[][]): any[] {
    const vistos: { [codigo: string]: any } = {};
    const resultado: any[] = [];
    (listas || []).forEach(lista => (lista || []).forEach(c => {
        if (!c || !c.codigo) { return; }
        const previo = vistos[c.codigo];
        if (!previo) { vistos[c.codigo] = c; resultado.push(c); return; }
        if (!previo.hex && c.hex) { resultado[resultado.indexOf(previo)] = c; vistos[c.codigo] = c; }
    }));
    return resultado;
}

/*
 * Muestras de color del configurador nuevo (rediseño, fase 4; maqueta v4). Sustituye al desplegable de los colores de
 * componentes (soporte, tapa, cadena, perfil, guía...). El hex sale de Productos (sqlColoresMuestra); un color sin hex
 * se enseña rayado con su nombre. Con más de `maximo` opciones (o modo 'lista') vuelve a ser un desplegable.
 *
 * Devuelve lo mismo que el desplegable de antes: el `campo` de la opción (id por defecto) como texto, primero en
 * valorChange (para [(valor)]) y después en cambio (para lo que hacía el (change) del desplegable).
 */
@Component({
    selector: 'manza-muestras-color',
    templateUrl: './muestras-color.component.html',
    styleUrls: ['./muestras-color.component.css']
})
export class MuestrasColorComponent {

    /* [{ id, codigo, nombre, hex, ral? }] */
    @Input() opciones: any[] = [];
    @Input() valor: any = '';
    @Input() etiqueta = '';
    /* qué campo de la opción es el valor: 'id' (como los desplegables) o 'codigo' (el atajo «Color componentes») */
    @Input() campo = 'id';
    /* texto si no hay opciones */
    @Input() vacio = 'Sin colores';
    @Input() disabled = false;
    /* más opciones que esto: desplegable */
    @Input() maximo = 12;
    /* 'muestras' o 'lista' (modo Express) */
    @Input() modo: 'muestras' | 'lista' = 'muestras';

    @Output() valorChange = new EventEmitter<string>();
    @Output() cambio = new EventEmitter<string>();

    constructor(private el: ElementRef) { }

    get comoLista(): boolean {
        return this.modo === 'lista' || (this.opciones || []).length > this.maximo;
    }

    get elegida(): any {
        return (this.opciones || []).find(c => this.esElegida(c)) || null;
    }

    nombreDe(c: any): string {
        return c ? c.nombre + (c.ral ? ' (' + c.ral + ')' : '') : '';
    }

    esElegida(c: any): boolean {
        return this.valor !== null && this.valor !== undefined && this.valor !== '' && String(c[this.campo]) === String(this.valor);
    }

    /* Tab entra por la elegida (o la primera); las flechas se mueven dentro del grupo */
    tabDe(c: any, i: number): number {
        const hay = !!this.elegida;
        return (hay && this.esElegida(c)) || (!hay && i === 0) ? 0 : -1;
    }

    elegir(c: any): void {
        if (this.disabled || !c) { return; }
        const v = String(c[this.campo]);
        this.valor = v;
        this.valorChange.emit(v);
        this.cambio.emit(v);
    }

    elegirLista(v: string): void {
        this.valor = v;
        this.valorChange.emit(v);
        this.cambio.emit(v);
    }

    tecla(ev: KeyboardEvent, i: number): void {
        const n = (this.opciones || []).length;
        if (!n) { return; }
        let j = -1;
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') { j = (i + 1) % n; }
        if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') { j = (i - 1 + n) % n; }
        if (ev.key === 'Home') { j = 0; }
        if (ev.key === 'End') { j = n - 1; }
        if (j < 0) { return; }
        ev.preventDefault();
        this.elegir(this.opciones[j]);
        const botones = this.el.nativeElement.querySelectorAll('.mc-b');
        if (botones[j]) { botones[j].focus(); }
    }
}
