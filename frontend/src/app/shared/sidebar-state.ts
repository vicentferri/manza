/**
 * Estado (oculto/visible) del menú lateral del equipo interno.
 * Se aplica con la clase 'sidebar-hidden' en <body> (estilos GenesisUI) y se recuerda en localStorage.
 */
const STORAGE_KEY = 'sidebarHidden';

export function isSidebarHidden(): boolean {
  return document.body.classList.contains('sidebar-hidden');
}

/* Duración de la animación del menú (full-layout: transition margin-left .25s) más un margen */
const ESPERA_ANIMACION_MS = 300;
let avisoAncho: any = null;

/**
 * Las rejillas jqx con ancho en porcentaje solo lo recalculan al cambiar el tamaño de la ventana.
 * Al ocultar/mostrar el menú cambia el ancho del contenido pero no el de la ventana, así que
 * se lanza un 'resize' cuando termina la animación para que se ajusten (sin hueco ni corte).
 */
function avisarCambioDeAncho(): void {
  if (avisoAncho) {
    clearTimeout(avisoAncho);
  }
  avisoAncho = setTimeout(() => {
    avisoAncho = null;
    window.dispatchEvent(new Event('resize'));
  }, ESPERA_ANIMACION_MS);
}

export function setSidebarHidden(hidden: boolean): void {
  if (hidden !== isSidebarHidden()) {
    avisarCambioDeAncho();
  }
  if (hidden) {
    document.body.classList.add('sidebar-hidden');
  } else {
    document.body.classList.remove('sidebar-hidden');
  }
  try {
    localStorage.setItem(STORAGE_KEY, hidden ? '1' : '0');
  } catch (e) { }
}

export function restoreSidebarState(): void {
  let hidden = false;
  try {
    hidden = localStorage.getItem(STORAGE_KEY) === '1';
  } catch (e) { }
  setSidebarHidden(hidden);
}
