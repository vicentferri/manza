import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { Routes, RouterModule } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { MasterComponent } from './master/master.component';
import { SetupComponent } from './setup/setup.component';
import { ModalModule } from 'ngx-bootstrap/modal';
import { FormsModule } from '@angular/forms';
import { TabsModule } from 'ngx-bootstrap/tabs';
import { ReactiveFormsModule } from '@angular/forms';
import { DynamicFormsCoreModule } from '@ng-dynamic-forms/core';
import { DynamicFormsBootstrapUIModule } from '@ng-dynamic-forms/ui-bootstrap';
import { DndltlComponent } from './dndltl/dndltl.component';
import { PreviewComponent } from './preview/preview.component';
import { SetupcliComponent } from './setupcli/setupcli.component';
import { ColoresMarcasComponent } from './colores-marcas/colores-marcas.component';
import { AccionamientosMapaComponent } from './accionamientos-mapa/accionamientos-mapa.component';
import { PromocionesClientesComponent } from './promociones-clientes/promociones-clientes.component';
import { MandosCargadoresComponent } from './mandos-cargadores/mandos-cargadores.component';
import { UsuariosComponent } from './usuarios/usuarios.component';
import { AccionamientosRadioTipoComponent } from './accionamientos-radio-tipo/accionamientos-radio-tipo.component';
import { AccionamientosRadioTipoClienteComponent } from './accionamientos-radio-tipo-cliente/accionamientos-radio-tipo-cliente.component';
import { PromocionesMonitorComponent } from './promociones-monitor/promociones-monitor.component';
import { IncrementosGenericosComponent } from './incrementos-genericos/incrementos-genericos.component';
import { TejidosColoresComponent } from './tejidos-colores/tejidos-colores.component';
import { TejidosComponent } from './tejidos/tejidos.component';
import { TejidosMaestroComponent } from './tejidos-maestro/tejidos-maestro.component';
import { TejidosImagenesComponent } from './tejidos-imagenes/tejidos-imagenes.component';
import { ImpresionDigitalComponent } from './impresion-digital/impresion-digital.component';
import { ClientesGestionComponent } from './clientes-gestion/clientes-gestion.component';
import { PermisosGuard } from '../../services/PermisosGuard';
import { AccionamientosNuevoComponent } from './accionamientos-nuevo/accionamientos-nuevo.component';
import { AccTablaComponent } from './accionamientos-nuevo/acc-tabla.component';
import { AccRelacionComponent } from './accionamientos-nuevo/acc-relacion.component';
import { AccMotoresSistemaComponent } from './accionamientos-nuevo/acc-motores-sistema.component';
import { AccSuplementosComponent } from './accionamientos-nuevo/acc-suplementos.component';
import { AccSuplementosResumenComponent } from './accionamientos-nuevo/acc-suplementos-resumen.component';
import { AccFotoAmbienteComponent } from './accionamientos-nuevo/acc-foto-ambiente.component';
import { AccTejidosComponent } from './accionamientos-nuevo/acc-tejidos.component';
import { AccVerTarifaComponent } from './accionamientos-nuevo/acc-ver-tarifa.component';
import { AccPjTarifaRielComponent } from './accionamientos-nuevo/acc-pj-tarifa-riel.component';
/* Gestión de la HoneyComb, ahora dentro de Productos (antes /manza/admin-data y /manza/admin-images) */
import { HoneycombAdminDataComponent } from './honeycomb/honeycomb-admin-data/honeycomb-admin-data.component';
import { HoneycombAdminImagesComponent } from './honeycomb/honeycomb-admin-images/honeycomb-admin-images.component';
import { SafeUrlPipe } from './honeycomb/safe-url.pipe';
import { AccImpresionComponent } from './accionamientos-nuevo/acc-impresion.component';
/* Perfiles de configurador por cliente (sqlPerfiles), dentro de Productos */
import { AccPerfilesComponent } from './accionamientos-nuevo/acc-perfiles.component';
import { AccPerfilListaComponent } from './accionamientos-nuevo/acc-perfil-lista.component';
import { AccPerfilTejidosComponent } from './accionamientos-nuevo/acc-perfil-tejidos.component';


const routes: Routes = [
    { path: '', redirectTo: 'setup', pathMatch: 'full' },
    { path: 'setup',         component: SetupComponent,         canActivate: [PermisosGuard], data: { permiso: 'config_campos' } },
    { path: 'setupcli',      component: SetupcliComponent,      canActivate: [PermisosGuard], data: { permiso: 'config_clientes' } },
    { path: 'clientes-gestion', component: ClientesGestionComponent, canActivate: [PermisosGuard], data: { permiso: 'config_clientes_gestion' } },
    { path: 'dnd',           component: DndltlComponent },
    { path: 'detail/:id',    component: MasterComponent },
    { path: 'preview/:ref',  component: PreviewComponent },
    { path: 'colores-marcas',        component: ColoresMarcasComponent },
    { path: 'accionamientos-mapa',   component: AccionamientosMapaComponent },
    { path: 'promociones-clientes',  component: PromocionesClientesComponent, canActivate: [PermisosGuard], data: { permiso: 'config_promociones' } },
    { path: 'mandos-cargadores',     component: MandosCargadoresComponent },
    // Exclusivo Administrador
    { path: 'usuarios',      component: UsuariosComponent,      canActivate: [PermisosGuard], data: { soloAdmin: true } },
    { path: 'accionamientos-radio-tipo',         component: AccionamientosRadioTipoComponent },
    { path: 'accionamientos-radio-tipo-cliente', component: AccionamientosRadioTipoClienteComponent },
    { path: 'promociones-monitor',  component: PromocionesMonitorComponent },
    { path: 'incrementos-genericos', component: IncrementosGenericosComponent },
    { path: 'tejidos-colores',  component: TejidosColoresComponent },
    { path: 'tejidos',          component: TejidosComponent },
    { path: 'tejidos-maestro',  component: TejidosMaestroComponent, canActivate: [PermisosGuard], data: { nuevoSistema: true } },
    { path: 'tejidos-imagenes', component: TejidosImagenesComponent, canActivate: [PermisosGuard], data: { nuevoSistema: true } },
    { path: 'impresion-digital', component: ImpresionDigitalComponent },
    { path: 'productos', component: AccionamientosNuevoComponent, canActivate: [PermisosGuard], data: { nuevoSistema: true } }
];


@NgModule({
    imports: [
        CommonModule,
        SharedModule,
        FormsModule,
        RouterModule.forChild(routes),
        ModalModule.forRoot(),
        DynamicFormsCoreModule.forRoot(),
        DynamicFormsBootstrapUIModule,
        ReactiveFormsModule,
        TabsModule.forRoot(),
    ],
    declarations: [
        MasterComponent, SetupComponent, DndltlComponent, PreviewComponent,
        SetupcliComponent, ClientesGestionComponent, ColoresMarcasComponent, AccionamientosMapaComponent,
        PromocionesClientesComponent, MandosCargadoresComponent, UsuariosComponent,
        AccionamientosRadioTipoComponent, AccionamientosRadioTipoClienteComponent,
        PromocionesMonitorComponent, IncrementosGenericosComponent,
        TejidosColoresComponent, TejidosComponent, TejidosMaestroComponent, TejidosImagenesComponent, ImpresionDigitalComponent,
        AccionamientosNuevoComponent, AccTablaComponent, AccRelacionComponent, AccMotoresSistemaComponent,
        AccSuplementosComponent, AccSuplementosResumenComponent, AccFotoAmbienteComponent, AccTejidosComponent, AccVerTarifaComponent, AccImpresionComponent,
        AccPjTarifaRielComponent, HoneycombAdminDataComponent, HoneycombAdminImagesComponent, SafeUrlPipe,
        AccPerfilesComponent, AccPerfilListaComponent, AccPerfilTejidosComponent
    ],
    providers: [PermisosGuard],
    exports: [RouterModule]
})
export class SetupModule { }
