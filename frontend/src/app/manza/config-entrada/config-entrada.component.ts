import { Component, OnDestroy, OnInit } from '@angular/core';
import { of, Subscription } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';
import {
  PerfilConfiguradorService, PerfilConfigurador, PERFIL_VACIO, motorNuevo
} from '../config/perfil-configurador.service';
import { ConfigContextoService } from './config-contexto.service';

/*
 * Entrada del configurador (/manza/config). Separación del configurador antiguo y el nuevo (fase 1).
 * Decide qué contenedor se pinta según el perfil del cliente efectivo:
 *   - algún producto visible con motor NUEVO → contenedor nuevo
 *   - si no, o si el perfil no se puede cargar → contenedor antiguo (config/), que queda congelado
 * Es la misma regla que usa el contenedor antiguo para grabar por el flujo nuevo (flujoNuevo).
 * Contenedores: antiguo = config/config.component (<app-config>); nuevo = config-nuevo (<manza-config-nuevo>).
 */

export type ContenedorConfigurador = 'antiguo' | 'nuevo';

/* Clave de sessionStorage donde el contenedor guarda "Pedir como cliente" (la misma que en config.component) */
const CLAVE_COMO = 'pedirComo';

/* Tipos de producto que pueden ir con el motor nuevo */
const TIPOS = [1, 2, 3, 4, 6, 7];

/* Sin respuesta del perfil en este tiempo se usa el antiguo, como hasta ahora */
const ESPERA_PERFIL_MS = 8000;

/* Cliente efectivo, con la misma lógica que CheckIfLogged y restaurarComo del contenedor antiguo.
   '-1' = sin sesión o usuario de integración: lo resuelve el contenedor antiguo como siempre */
export function clienteEfectivo(): string {
  let usuario: any = null;
  try { usuario = JSON.parse(localStorage.getItem('currentUser')); } catch (e) { usuario = null; }
  if (!usuario || usuario.integracion > 0) { return '-1'; }

  const interno = (usuario.tipo !== 'cliente') && (
    usuario.tipo === 'interno' ||
    usuario.ambito === 'I' ||
    usuario.isAdmin === true ||
    localStorage.getItem('tipoUsuario') === 'interno');

  if (interno) {
    /* "Pedir como cliente": solo internos con permiso (los administradores, siempre) */
    const permisos: string[] = usuario.permisos || [];
    const puedeComo = usuario.isAdmin === true || permisos.includes('config_como_cliente');
    const guardado = puedeComo ? sessionStorage.getItem(CLAVE_COMO) : null;
    if (guardado) {
      try {
        const sel = JSON.parse(guardado);
        if (sel && sel.cliente) { return String(sel.cliente); }
      } catch (e) { /* el contenedor lo borra al arrancar */ }
    }
    return '4';
  }

  if ('emp' in usuario && usuario.emp == -1) { return '4'; }
  return String(usuario.emp || 1);
}

/* Contenedor que corresponde a un perfil */
export function contenedorDe(p: PerfilConfigurador): ContenedorConfigurador {
  return TIPOS.some(tipo => motorNuevo(p, tipo)) ? 'nuevo' : 'antiguo';
}

@Component({
  selector: 'manza-config-entrada',
  template: `
    <ng-container [ngSwitch]="contenedor">
      <app-config *ngSwitchCase="'antiguo'"></app-config>
      <manza-config-nuevo *ngSwitchCase="'nuevo'"></manza-config-nuevo>
    </ng-container>
  `
})
export class ConfigEntradaComponent implements OnInit, OnDestroy {

  /* null mientras se carga el perfil al arrancar; después se mantiene el actual hasta tener la nueva decisión */
  contenedor: ContenedorConfigurador | null = null;

  private avisos: Subscription;
  private decision: Subscription;

  constructor(
    private perfilConfigurador: PerfilConfiguradorService,
    private configContexto: ConfigContextoService
  ) { }

  ngOnInit(): void {
    this.decidir();
    /* «Pedir como» en cualquiera de los contenedores: el cliente nuevo puede ir con el otro */
    this.avisos = this.configContexto.clienteCambiado$.subscribe(() => this.decidir());
  }

  ngOnDestroy(): void {
    if (this.avisos) { this.avisos.unsubscribe(); }
    if (this.decision) { this.decision.unsubscribe(); }
  }

  /* Decide el contenedor del cliente efectivo (al arrancar y al cambiar de cliente con «Pedir como») */
  decidir(): void {
    if (this.decision) { this.decision.unsubscribe(); }
    const cliente = clienteEfectivo();
    if (!(parseInt(cliente, 10) > 0)) { this.contenedor = 'antiguo'; return; }
    /* El perfil queda en la caché del servicio: el contenedor no lo vuelve a pedir */
    this.decision = this.perfilConfigurador.perfil(cliente).pipe(
      timeout(ESPERA_PERFIL_MS),
      catchError(() => of(PERFIL_VACIO))
    ).subscribe(p => this.contenedor = contenedorDe(p));
  }
}
