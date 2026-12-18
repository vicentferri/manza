import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { HaruService } from '../../../services/haru.service';
import { ToastrService } from 'ngx-toastr';

/*
 * Tejidos de un producto vistos para un perfil (Fase 2): qué tejidos ve, cómo se llaman la serie y el color
 * (ES / PT) y sus mínimos y máximos de ancho y alto (cm; vacío = los de fabricación). Agrupados por serie: la
 * casilla, el nombre y las medidas de la serie se aplican a todos sus colores.
 * La pinta app-acc-tejidos cuando en Productos se elige "Ver como: <perfil>". Lo que se incluye en el producto
 * se sigue decidiendo en el catálogo maestro.
 * Backend: GET/POST /api/sm/cfg/admin/perfil/:id/tejidos/:producto (y .../todo). producto: ENR, MINI, ZIP, VER, PJ, HC (HoneyComb: los tejidos del maestro enlazados a sus colores, sql/sqlHoney/21).
 * Enrollable (sqlAccionamientos/42): las medidas son por perfil + tejido + SISTEMA. Se elige el sistema arriba y solo
 * se editan las de los tejidos que están en él; sin sistema elegido no se ven medidas. "Copiar medidas de" trae las de
 * otro perfil y/o sistema (POST .../tejidos/ENR/copiar_medidas). La visibilidad y los nombres siguen siendo por tejido.
 * Con un sistema elegido, "Solo los de este sistema" (marcado por defecto) deja en la lista sus tejidos, y se avisa de los
 * que el perfil no ve y de si el perfil no tiene visible el sistema (sistemas[].visible_perfil).
 */
@Component({
    selector: 'app-acc-perfil-tejidos',
    templateUrl: './acc-perfil-tejidos.component.html',
    styleUrls: ['./accionamientos-nuevo.component.css']
})
export class AccPerfilTejidosComponent implements OnChanges {

    @Input() perfilId: number = null;
    @Input() perfilCodigo = '';
    @Input() producto = 'ENR';

    readonly title = 'Tejidos del perfil';
    filas: any[] = [];
    politica = '';
    cargado = false;
    guardando = false;
    buscar = '';
    filtroEstado = '';
    /* Grupos (series) en un campo, no en un getter: si no, *ngFor recrearía las filas en cada ciclo */
    grupos: any[] = [];
    abiertos = new Set<string>();

    /* Enrollable: sistema de las medidas, sistemas para elegir y origen de "Copiar medidas de" */
    sistemas: any[] = [];
    sistema: number = null;
    perfiles: any[] = [];
    origenPerfil: number = null;
    origenSistema: number = null;
    /* Con un sistema elegido: la lista solo con sus tejidos */
    soloSistema = true;

    get porSistema(): boolean { return this.producto === 'ENR'; }
    /* Hay medidas que editar en esta fila (en el enrollable, si el tejido está en el sistema elegido) */
    conMedidas(f: any): boolean { return !this.porSistema || (!!this.sistema && f.en_sistema === true); }
    get sistemaSel(): any { return this.sistemas.find(x => x.id === this.sistema) || null; }
    /* Hay un sistema elegido y la lista se filtra por él */
    get filtraSistema(): boolean { return this.porSistema && !!this.sistemaSel && this.soloSistema; }
    /* Tejidos del sistema elegido: cuántos hay y cuántos no ve el perfil */
    get delSistema(): number { return this.filas.filter(f => f.en_sistema === true).length; }
    get ocultosSistema(): number { return this.filas.filter(f => f.en_sistema === true && !f.visible).length; }

    /* Aviso de los tejidos del sistema que el perfil no ve: deja la lista solo con ellos */
    verOcultosSistema() {
        this.soloSistema = true;
        this.filtroEstado = 'no';
        this.agrupar();
    }

    constructor(private service: HaruService, private toaster: ToastrService) { }

    ngOnChanges(changes: SimpleChanges) {
        if (changes.producto) { this.sistema = null; }
        if (changes.perfilId || changes.producto) { this.cargar(); }
        if (this.porSistema && this.perfiles.length === 0) {
            this.service.HTTP_Get('/sm/cfg/admin/perfiles').subscribe(data => this.perfiles = Array.isArray(data) ? data : [], () => { });
        }
    }

    cambiarSistema(id: any) {
        this.sistema = id === null || id === '' ? null : Number(id);
        this.cargar();
    }

    /* Las medidas de este perfil en el sistema elegido pasan a ser las de otro perfil y/o sistema */
    copiarMedidas() {
        const p = this.perfiles.find(x => x.id === Number(this.origenPerfil));
        const s = this.sistemas.find(x => x.id === Number(this.origenSistema));
        if (!p || !s || !this.sistemaSel) { return; }
        if (p.id === this.perfilId && s.id === this.sistema) { this.toaster.warning('Elija otro perfil u otro sistema', this.title); return; }
        if (!confirm('¿Dejar las medidas de ' + this.perfilCodigo + ' en ' + this.sistemaSel.nombre + ' como las de ' + p.codigo + ' en ' + s.nombre
            + '? Se quitan las que tenga ahora.')) { return; }
        this.guardando = true;
        this.service.HTTP_Post('/sm/cfg/admin/perfil/' + this.perfilId + '/tejidos/ENR/copiar_medidas',
            JSON.stringify({ sistema: this.sistema, origen_perfil: p.id, origen_sistema: s.id })).subscribe(
            data => {
                this.guardando = false;
                this.toaster.success(data.tejidos + ' tejidos con medidas, como ' + p.codigo + ' en ' + s.nombre, this.title);
                this.cargar();
            },
            err => { this.guardando = false; this.error(err, 'No se pudo copiar'); }
        );
    }

    get visibles(): number { return this.filas.filter(f => f.visible).length; }

    cargar() {
        this.cargado = false;
        if (!this.perfilId || !this.producto) { this.filas = []; this.agrupar(); return; }
        const clave = this.perfilId + '/' + this.producto + '/' + this.sistema;
        const url = '/sm/cfg/admin/perfil/' + this.perfilId + '/tejidos/' + this.producto + (this.porSistema && this.sistema ? '?sistema=' + this.sistema : '');
        this.service.HTTP_Get(url).subscribe(
            data => {
                if (clave !== this.perfilId + '/' + this.producto + '/' + this.sistema) { return; }
                this.politica = data.politica;
                if (this.porSistema) { this.sistemas = data.sistemas || []; }
                this.filas = data.filas || [];
                this.cargado = true;
                this.agrupar();
            },
            err => this.error(err, 'Error al cargar los tejidos del perfil')
        );
    }

    agrupar() {
        const b = this.buscar.trim().toLowerCase();
        const porSerie = new Map<string, any>();
        const soloDelSistema = this.filtraSistema;
        this.filas.forEach(f => {
            if (soloDelSistema && f.en_sistema !== true) { return; }
            if (this.filtroEstado === 'si' && !f.visible) { return; }
            if (this.filtroEstado === 'no' && f.visible) { return; }
            if (b && ![f.nombre, f.color, f.tipo, f.cod_solupyme, f.nombre_es, f.color_es]
                .some(v => v && String(v).toLowerCase().includes(b))) { return; }
            const clave = (f.tipo || '') + '|' + f.nombre;
            if (!porSerie.has(clave)) { porSerie.set(clave, { clave, tipo: f.tipo, nombre: f.nombre, filas: [] }); }
            porSerie.get(clave).filas.push(f);
        });
        this.grupos = Array.from(porSerie.values()).map(g => Object.assign(g, {
            visibles: g.filas.filter(f => f.visible).length,
            nombre_es: this.comun(g.filas, 'nombre_es'),
            nombre_pt: this.comun(g.filas, 'nombre_pt')
        }));
    }

    /* Valor que tienen todas las filas del grupo ('' si no coinciden) */
    private comun(filas: any[], campo: string): string {
        const v = filas.length ? (filas[0][campo] || '') : '';
        return filas.every(f => (f[campo] || '') === v) ? v : '';
    }

    alternar(g: any) {
        if (this.abiertos.has(g.clave)) { this.abiertos.delete(g.clave); } else { this.abiertos.add(g.clave); }
    }

    medidaTexto(v: any): string {
        return v === null || v === undefined ? '' : String(Number(v)).replace('.', ',');
    }

    private guardar(cambios: any[], ok?: string) {
        if (!cambios.length) { return; }
        this.guardando = true;
        const body = this.porSistema ? { sistema: this.sistema, cambios } : { cambios };
        this.service.HTTP_Post('/sm/cfg/admin/perfil/' + this.perfilId + '/tejidos/' + this.producto, JSON.stringify(body)).subscribe(
            () => { this.guardando = false; if (ok) { this.toaster.success(ok, this.title); } this.cargar(); },
            err => { this.guardando = false; this.error(err, 'No se pudo guardar'); this.cargar(); }
        );
    }

    visibleGrupo(g: any, valor: boolean) {
        this.guardar(g.filas.map(f => ({ tejido: f.id, visible: valor })));
    }

    visibleFila(f: any, valor: boolean) {
        this.guardar([{ tejido: f.id, visible: valor }]);
    }

    /* Nombre de la serie (ES o PT): se escribe en todos sus colores */
    nombreGrupo(g: any, campo: 'nombre' | 'nombre_pt', input: HTMLInputElement) {
        const valor = String(input.value || '').trim();
        if (valor === (campo === 'nombre' ? g.nombre_es : g.nombre_pt)) { return; }
        this.guardar(g.filas.map(f => ({ tejido: f.id, [campo]: valor })), 'Nombre de la serie guardado');
    }

    /* El color se renombra en todas las filas de la serie con ese color (una por ancho de rollo): el configurador
       agrupa por nombre y color, y si no saldrían dos colores distintos */
    colorFila(f: any, campo: 'color' | 'color_pt', input: HTMLInputElement) {
        const valor = String(input.value || '').trim();
        if (valor === ((campo === 'color' ? f.color_es : f.color_pt) || '')) { return; }
        const hermanas = this.filas.filter(x => x.nombre === f.nombre && x.tipo === f.tipo && x.color === f.color);
        this.guardar(hermanas.map(x => ({ tejido: x.id, [campo]: valor })), 'Color guardado');
    }

    medidaFila(f: any, campo: string, input: HTMLInputElement) {
        const valor = String(input.value || '').trim();
        if (valor === this.medidaTexto(f[campo])) { return; }
        this.guardar([{ tejido: f.id, [campo]: valor }], 'Medida guardada');
    }

    /* Medida para toda la serie (en el enrollable, los colores que están en el sistema elegido) */
    medidaGrupo(g: any, campo: string, input: HTMLInputElement) {
        const valor = String(input.value || '').trim();
        const filas = g.filas.filter(f => this.conMedidas(f));
        if (filas.length === 0) { input.value = ''; return; }
        if (valor === '' && !filas.some(f => f[campo] !== null)) { return; }
        this.guardar(filas.map(f => ({ tejido: f.id, [campo]: valor })), 'Medida guardada en toda la serie');
        input.value = '';
    }

    /* La serie tiene algún color con medidas editables */
    conMedidasGrupo(g: any): boolean { return g.filas.some(f => this.conMedidas(f)); }

    marcarTodos(valor: boolean) {
        this.guardando = true;
        this.service.HTTP_Post('/sm/cfg/admin/perfil/' + this.perfilId + '/tejidos/' + this.producto + '/todo', JSON.stringify({ visible: valor })).subscribe(
            () => { this.guardando = false; this.cargar(); },
            err => { this.guardando = false; this.error(err, 'No se pudo guardar'); }
        );
    }

    private error(err: any, defecto: string) {
        const msg = err && err.error && err.error.message && err.error.message !== 'KO' ? err.error.message : defecto;
        this.toaster.error(msg, this.title);
    }
}
