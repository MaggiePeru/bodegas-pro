/**
 * Centro del teclado físico.
 * Separa lo que escribe una PERSONA de lo que manda un LECTOR DE CÓDIGO DE BARRAS:
 * el lector "escribe" todo el código en milisegundos y termina con Enter.
 *
 *  - 'escaneo': llegó un código completo del lector (USB o Bluetooth).
 *  - 'tecla'  : una tecla escrita a mano (dígitos, punto, coma, borrar, Enter).
 *
 * Si el cursor está dentro de una caja de texto, el centro no interviene: el texto va a esa caja.
 * Las pantallas se suscriben; la última en suscribirse (la ventana de más arriba) recibe primero.
 */
export type EventoTeclado = { tipo: 'tecla'; tecla: string } | { tipo: 'escaneo'; codigo: string };
/** Devuelve true si usó el evento (así no pasa a la pantalla de abajo). */
export type Oyente = (e: EventoTeclado) => boolean | void;

const oyentes: { id: number; fn: Oyente }[] = [];
let siguiente = 1;
let instalado = false;

const MAX_ENTRE_TECLAS_LECTOR = 45; // ms: más rápido que cualquier persona
const MIN_LARGO_CODIGO = 4;
const ESPERA_MANUAL = 60; // ms: retraso imperceptible para decidir si es persona o lector

let buffer: { tecla: string; t: number }[] = [];
let temporizador: ReturnType<typeof setTimeout> | undefined;

function emitir(e: EventoTeclado): boolean {
  for (let i = oyentes.length - 1; i >= 0; i--) {
    if (oyentes[i].fn(e)) return true;
  }
  return false;
}

function entregarManual() {
  const teclas = buffer;
  buffer = [];
  for (const k of teclas) emitir({ tipo: 'tecla', tecla: k.tecla });
}

function esRafaga(teclas: { t: number }[]) {
  for (let i = 1; i < teclas.length; i++) if (teclas[i].t - teclas[i - 1].t > MAX_ENTRE_TECLAS_LECTOR) return false;
  return true;
}

function enCajaDeTexto(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName === 'INPUT') {
    const tipo = (el as HTMLInputElement).type;
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file'].includes(tipo);
  }
  return false;
}

function alPresionar(ev: KeyboardEvent) {
  if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing) return;
  if (enCajaDeTexto(ev.target)) return;
  const k = ev.key;
  const imprimible = k.length === 1 && k !== ' ';
  if (!imprimible && k !== 'Enter' && k !== 'Backspace') return;

  ev.preventDefault();
  const ahora = performance.now();
  clearTimeout(temporizador);

  if (k === 'Enter') {
    const ultimo = buffer[buffer.length - 1];
    const chars = buffer.filter((b) => b.tecla.length === 1);
    if (chars.length >= MIN_LARGO_CODIGO && esRafaga(buffer) && ultimo && ahora - ultimo.t <= MAX_ENTRE_TECLAS_LECTOR * 3) {
      const codigo = chars.map((b) => b.tecla).join('');
      buffer = [];
      emitir({ tipo: 'escaneo', codigo });
      return;
    }
    entregarManual();
    const usado = emitir({ tipo: 'tecla', tecla: 'Enter' });
    // Nadie usó el Enter: que el botón enfocado funcione como siempre (accesibilidad).
    if (!usado && ev.target instanceof HTMLElement && ev.target.tagName === 'BUTTON') ev.target.click();
    return;
  }

  buffer.push({ tecla: k, t: ahora });
  temporizador = setTimeout(() => {
    // Sin Enter al final: nunca fue un escaneo, lo escribió una persona.
    entregarManual();
  }, ESPERA_MANUAL);
}

export function suscribirTeclado(fn: Oyente): () => void {
  if (!instalado && typeof window !== 'undefined') {
    window.addEventListener('keydown', alPresionar, true);
    instalado = true;
  }
  const id = siguiente++;
  oyentes.push({ id, fn });
  return () => {
    const i = oyentes.findIndex((o) => o.id === id);
    if (i >= 0) oyentes.splice(i, 1);
  };
}

/** Para pruebas automáticas: simula un lector que escribe el código y presiona Enter. */
export function simularEscaneo(codigo: string) {
  emitir({ tipo: 'escaneo', codigo });
}
