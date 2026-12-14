import { NgModule } from '@angular/core';
import { HttpClientModule } from '@angular/common/http';

import { ManzaRoutingModule } from './manza-routing.module';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { SharedModule } from '../shared/shared.module';
import { ConfigComponent } from './config/config.component';
/* Entrada de /manza/config: elige el contenedor antiguo o el nuevo según el perfil */
import { ConfigEntradaComponent } from './config-entrada/config-entrada.component';
/* Contenedor del configurador nuevo (separación del configurador, fase 3) */
import { ConfigNuevoComponent } from './config-nuevo/config-nuevo.component';
import { ModalModule } from 'ngx-bootstrap/modal';

import { TickerComponent } from './ticker/ticker.component';
import { Preview2Component } from './preview-2/preview-2.component';
import { Preview1Component } from './preview-1/preview-1.component';
import { Preview3Component } from './preview-3/preview-3.component';
import { Preview4Component } from './preview-4/preview-4.component';
import { Preview7Component } from './preview-7/preview-7.component';
import { Preview6Component } from './preview-6/preview-6.component';
import { BestellungenComponent } from './bestellungen/bestellungen.component';
import { BudgetComponent } from './budget/budget.component';
import { SMTransPipe } from './config/smtrans.pipe';
import { FrasePipe } from './config/frase.pipe';
import { TwoColumnPipe } from './config/twocolumn.pipe';
import { DesgloseComponent } from './desglose/desglose.component';
import { HoneycombComponent } from './honeycomb/honeycomb.component';
import { HoneycombNuevoComponent } from './honeycomb-nuevo/honeycomb-nuevo.component';
import { HoneycombAdminLinkComponent } from './honeycomb-admin-link/honeycomb-admin-link.component';
import { EnrollableComponent } from './enrollable/enrollable.component';
import { EnrollableNuevoComponent } from './enrollable-nuevo/enrollable-nuevo.component';
import { MuestrasColorComponent } from './muestras-color/muestras-color.component';
import { CompacNuevoComponent } from './compac-nuevo/compac-nuevo.component';
import { ZipNuevoComponent } from './zip-nuevo/zip-nuevo.component';
import { VerticalNuevoComponent } from './vertical-nuevo/vertical-nuevo.component';
import { Preview3NuevoComponent } from './preview-3-nuevo/preview-3-nuevo.component';
import { JaponesNuevoComponent } from './japones-nuevo/japones-nuevo.component';
import { Preview2NuevoComponent } from './preview-2-nuevo/preview-2-nuevo.component';
import { JaponesComponent } from './japones/japones.component';
import { VerticalComponent } from './vertical/vertical.component';
import { CompacComponent } from './compac/compac.component';
import { TejidoImagenComponent } from './tejido-imagen/tejido-imagen.component';
import { ContrapesoImagenComponent } from './contrapeso-imagen/contrapeso-imagen.component';
import { CfgResumenComponent } from './cfg-resumen/cfg-resumen.component';
import { SelectorRalComponent } from './selector-ral/selector-ral.component';
/* Fase 2: Ref. del cliente y límites del perfil bajo el color de tejido de los configuradores nuevos */
import { CfgTejidoPerfilComponent } from './cfg-tejido-perfil/cfg-tejido-perfil.component';
/* "Pedir como cliente": panel de cliente y tienda para los internos con permiso */
import { PedirComoComponent } from './pedir-como/pedir-como.component';

@NgModule({
  imports: [
    HttpClientModule,
    FormsModule,
    ManzaRoutingModule,
    CommonModule,
    SharedModule,
    ModalModule.forRoot()
  ],
  declarations: [
    ConfigEntradaComponent,
    ConfigComponent,
    ConfigNuevoComponent,
    CfgTejidoPerfilComponent,
    PedirComoComponent,
    Preview2Component,
    Preview1Component,
    Preview3Component,
    Preview4Component,
    Preview7Component,
    Preview6Component,
    BestellungenComponent,
    BudgetComponent,
    TickerComponent,
    SMTransPipe,
    FrasePipe,
    TwoColumnPipe,
    DesgloseComponent,
    HoneycombComponent,
    HoneycombAdminLinkComponent,
    EnrollableComponent,
    EnrollableNuevoComponent,
    MuestrasColorComponent,
    CompacNuevoComponent,
    ZipNuevoComponent,
    VerticalNuevoComponent,
    Preview3NuevoComponent,
    JaponesNuevoComponent,
    Preview2NuevoComponent,
    HoneycombNuevoComponent,
    JaponesComponent,
    VerticalComponent,
    CompacComponent,
    TejidoImagenComponent,
    ContrapesoImagenComponent,
    CfgResumenComponent,
    SelectorRalComponent
  ]
})
export class ManzaModule { }
