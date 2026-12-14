import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { HaruService } from '../../../services/haru.service';
import { ToastrService } from 'ngx-toastr';
import { environment } from '../../../../environments/environment';

/*
 * Foto de ambiente de un producto (sqlFotosAmbiente/01, tabla SOL_ACC_PRODUCTO_FOTO): una por producto, igual para
 * todos los clientes. Sale a la izquierda del formulario en el configurador nuevo (rediseño, fase 3).
 * El backend la reduce al subirla (JPG de 1600 px como máximo). El pie de foto va en español y portugués.
 * producto: 'enrollable', 'mini', 'zip', 'ver', 'pj' o 'hc'.
 */
@Component({
    selector: 'app-acc-foto-ambiente',
    templateUrl: './acc-foto-ambiente.component.html',
    styleUrls: ['./accionamientos-nuevo.component.css']
})
export class AccFotoAmbienteComponent implements OnChanges {

    @Input() producto = 'enrollable';

    readonly title = 'Foto de ambiente';
    /* producto de la pantalla → tipo de producto (SOL_ARTICULOS_PRODUCTOS) */
    private readonly TIPOS: { [producto: string]: number } = { enrollable: 1, pj: 2, ver: 3, mini: 4, zip: 6, hc: 7 };
    private readonly urlImagen = environment.host_ip + '/api/sm/productos_fotos/imagen/';

    info: any = null;
    pie = '';
    piePt = '';
    subiendo = false;
    guardando = false;

    constructor(private service: HaruService, private toaster: ToastrService) { }

    get tipo(): number { return this.TIPOS[this.producto] || 0; }

    get urlFoto(): string {
        return this.info && this.info.version ? this.urlImagen + this.tipo + '?v=' + this.info.version : '';
    }

    get pieCambiado(): boolean {
        return !!this.info && ((this.info.pie || '') !== this.pie.trim() || (this.info.pie_pt || '') !== this.piePt.trim());
    }

    ngOnChanges(changes: SimpleChanges) {
        if (changes.producto) { this.cargar(); }
    }

    cargar() {
        this.info = null;
        if (!this.tipo) { return; }
        this.service.HTTP_Get('/sm/productos_fotos/info/' + this.tipo).subscribe(
            (r: any) => {
                this.info = r || { version: null };
                this.pie = this.info.pie || '';
                this.piePt = this.info.pie_pt || '';
            },
            err => { this.error(err, 'Error al leer la foto'); }
        );
    }

    elegirFichero(input: HTMLInputElement) {
        input.value = '';
        input.click();
    }

    subir(event: any) {
        const fichero: File = event.target.files && event.target.files[0];
        if (!fichero) { return; }
        if (fichero.size > 30 * 1024 * 1024) {
            this.toaster.warning('La foto ocupa más de 30 MB', this.title);
            return;
        }
        const lector = new FileReader();
        lector.onload = () => {
            this.subiendo = true;
            const body = JSON.stringify({ base64: lector.result, filename: fichero.name, pie: this.pie, pie_pt: this.piePt });
            this.service.HTTP_Post('/sm/productos_fotos/imagen/' + this.tipo, body).subscribe(
                () => {
                    this.subiendo = false;
                    this.toaster.success('Foto guardada', this.title);
                    this.cargar();
                },
                err => { this.subiendo = false; this.error(err, 'Error al guardar la foto'); }
            );
        };
        lector.readAsDataURL(fichero);
    }

    guardarPie() {
        this.guardando = true;
        const body = JSON.stringify({ pie: this.pie, pie_pt: this.piePt });
        this.service.HTTP_Post('/sm/productos_fotos/pie/' + this.tipo, body).subscribe(
            () => {
                this.guardando = false;
                this.toaster.success('Pie de foto guardado', this.title);
                this.cargar();
            },
            err => { this.guardando = false; this.error(err, 'Error al guardar el pie de foto'); }
        );
    }

    quitar() {
        if (!confirm('¿Quitar la foto de ambiente de este producto? El configurador enseñará el formulario a todo el ancho.')) { return; }
        this.service.HTTP_Delete('/sm/productos_fotos/imagen/' + this.tipo).subscribe(
            () => { this.toaster.success('Foto quitada', this.title); this.cargar(); },
            err => { this.error(err, 'Error al quitar la foto'); }
        );
    }

    private error(err: any, defecto: string) {
        const msg = err && err.error && err.error.message && err.error.message !== 'KO' ? err.error.message : defecto;
        this.toaster.error(msg, this.title);
    }
}
