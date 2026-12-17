/*
 * Cara del tejido (sqlTejidos/04-06): los tejidos marcados como «reverso» en el maestro se ofrecen dos veces en el desplegable
 * de color, «color V» (verso) y «color R» (reverso), en los productos con el interruptor activado (opciones.cara_tejido).
 * La cara es obligatoria en esos tejidos; la línea la lleva en su selección nueva (nacc / nzip.tejido_cara) y el texto del color
 * con la letra detrás, como el configurador antiguo («GRIS ANTRACITA V»).
 * Común para cualquier producto: hoy lo usan el enrollable nuevo y el cajón ZIP nuevo.
 */

export type Cara = '' | 'V' | 'R';

export interface OpcionColor {
   /** valor del <option>: color y cara separados por SEPARADOR */
   valor: string;
   /** lo que ve el cliente: «GRIS ANTRACITA V» */
   texto: string;
   color: string;
   cara: Cara;
}

const SEPARADOR = '|';

/** Opciones del desplegable de color: un color reversible sale dos veces (V y R) */
export function opcionesColor(colores: string[], reversible: (color: string) => boolean): OpcionColor[] {
   const opciones: OpcionColor[] = [];
   colores.forEach(color => {
      if (reversible(color)) {
         (['V', 'R'] as Cara[]).forEach(cara => opciones.push({ valor: valorColor(color, cara), texto: textoColor(color, cara), color, cara }));
      } else {
         opciones.push({ valor: valorColor(color, ''), texto: color, color, cara: '' });
      }
   });
   return opciones;
}

/** Valor del <option> de un color y su cara ('' sin color) */
export function valorColor(color: string, cara: Cara): string {
   return color ? color + SEPARADOR + (cara || '') : '';
}

/** Color y cara de un valor del <option> (la cara es lo que va detrás del último separador) */
export function leerValorColor(valor: string): { color: string, cara: Cara } {
   const v = valor || '';
   const i = v.lastIndexOf(SEPARADOR);
   if (i < 0) { return { color: v, cara: '' }; }
   const cara = v.substring(i + 1);
   return { color: v.substring(0, i), cara: cara === 'V' || cara === 'R' ? cara : '' };
}

/** Texto del color con su cara: «GRIS ANTRACITA V» */
export function textoColor(color: string, cara: Cara): string {
   return cara ? (color || '') + ' ' + cara : (color || '');
}

/** Cara de una línea guardada ('V', 'R' o '') */
export function caraDe(valor: any): Cara {
   const v = String(valor || '').trim().toUpperCase();
   return v === 'V' || v === 'R' ? v : '';
}

/** Cara de la foto del tejido (tejidos_imagenes: A = verso, B = reverso) */
export function caraImagen(cara: Cara): string {
   return cara === 'V' ? 'A' : cara === 'R' ? 'B' : null;
}
