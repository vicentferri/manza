import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';

/*
 * Avisos de los contenedores del configurador a la entrada (separación del configurador, fase 2).
 * Cuando un interno cambia de cliente con «Pedir como», la entrada vuelve a decidir el contenedor
 * (p. ej. de Solarmanes, en NUEVO, a Leroy, en ANTIGUO).
 */
@Injectable({ providedIn: 'root' })
export class ConfigContextoService {

  private clienteCambiado = new Subject<void>();

  /* La entrada se suscribe aquí */
  get clienteCambiado$(): Observable<void> {
    return this.clienteCambiado.asObservable();
  }

  /* Los contenedores lo llaman después de guardar «Pedir como» en sessionStorage */
  avisarCambioCliente(): void {
    this.clienteCambiado.next();
  }
}
