import { Delete, Loader2, LucideIcon, X } from 'lucide-react';
import { createContext, forwardRef, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { suscribirTeclado } from '../lib/teclado';

// ---------------------------------------------------------------- Botón gigante
export type ColorBoton = 'cobrar' | 'yape' | 'plin' | 'tarjeta' | 'fiado' | 'peligro' | 'neutro' | 'tinta';
const COLORES: Record<ColorBoton, string> = {
  cobrar: 'bg-cobrar hover:bg-cobrar-hover border-cobrar text-white',
  yape: 'bg-yape hover:bg-yape-hover border-yape text-white',
  plin: 'bg-plin hover:bg-plin-hover border-plin text-white',
  tarjeta: 'bg-tarjeta hover:bg-tarjeta-hover border-tarjeta text-white',
  fiado: 'bg-fiado hover:bg-fiado-hover border-fiado text-fiado-texto',
  peligro: 'bg-peligro hover:bg-peligro-hover border-peligro text-white',
  neutro: 'bg-papel hover:bg-fondo border-linea text-tinta',
  tinta: 'bg-tinta hover:bg-black border-tinta text-white',
};
const TAMANOS = {
  md: 'min-h-[60px] px-5 text-lg gap-2',
  lg: 'boton-lg min-h-[72px] px-6 text-xl gap-3',
  xl: 'boton-xl min-h-[96px] px-6 text-2xl sm:text-3xl gap-3',
};

export function Boton({
  color = 'neutro', tamano = 'md', icono: Icono, children, cargando, ancho, className = '', ...resto
}: {
  color?: ColorBoton; tamano?: keyof typeof TAMANOS; icono?: LucideIcon;
  cargando?: boolean; ancho?: boolean;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const iconoTam = tamano === 'xl' ? 36 : tamano === 'lg' ? 28 : 24;
  return (
    <button
      type="button"
      {...resto}
      disabled={resto.disabled || cargando}
      className={`inline-flex items-center justify-center rounded-2xl border-3 font-display font-semibold tracking-wide select-none transition-transform active:scale-[0.96] disabled:opacity-40 disabled:active:scale-100 ${COLORES[color]} ${TAMANOS[tamano]} ${ancho ? 'w-full' : ''} ${className}`}
    >
      {cargando ? <Loader2 size={iconoTam} className="animate-spin" /> : Icono && <Icono size={iconoTam} strokeWidth={2.5} />}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- Ventana (modal)
export function Modal({ titulo, alCerrar, children, ancho = 'max-w-2xl' }: { titulo: string; alCerrar: () => void; children: ReactNode; ancho?: string }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && alCerrar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [alCerrar]);
  // La ventana toma el foco al abrirse (así lo que se escribe va a ella y no a la pantalla de atrás) y lo devuelve al cerrarse.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    if (caja.current && !caja.current.contains(document.activeElement)) caja.current.focus({ preventScroll: true });
    return () => { if (anterior && document.contains(anterior)) anterior.focus({ preventScroll: true }); };
  }, []);
  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-tinta/60 p-0 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && alCerrar()}>
      <div ref={caja} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo} className={`w-full outline-none ${ancho} max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-papel border-3 border-tinta animate-aparecer`}>
        <div className="modal-cabecera sticky top-0 z-10 flex items-center justify-between gap-4 bg-papel border-b-3 border-linea px-6 py-3">
          <h2 className="text-2xl font-bold">{titulo}</h2>
          <button onClick={alCerrar} aria-label="Cerrar" className="flex h-[60px] w-[60px] items-center justify-center rounded-2xl border-3 border-linea hover:bg-fondo">
            <X size={30} strokeWidth={2.5} />
          </button>
        </div>
        <div className="modal-cuerpo p-6">{children}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Campos de formulario
export const Campo = forwardRef<HTMLInputElement, { etiqueta: string; ayuda?: string } & React.InputHTMLAttributes<HTMLInputElement>>(function Campo({ etiqueta, ayuda, className = '', ...resto }, ref) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-lg font-bold">{etiqueta}</span>
      <input ref={ref} {...resto} className="w-full min-h-[60px] rounded-xl border-3 border-linea bg-papel px-4 text-xl outline-none focus:border-cobrar" />
      {ayuda && <span className="mt-1 block text-suave">{ayuda}</span>}
    </label>
  );
});

export function Selector({ etiqueta, children, className = '', ...resto }: { etiqueta: string } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-lg font-bold">{etiqueta}</span>
      <select {...resto} className="w-full min-h-[60px] rounded-xl border-3 border-linea bg-papel px-4 text-xl outline-none focus:border-cobrar">
        {children}
      </select>
    </label>
  );
}

/** Opciones grandes tipo interruptor (en vez de menús desplegables). */
export function Opciones<T extends string | number>({ valor, opciones, alCambiar }: { valor: T; opciones: { valor: T; texto: string }[]; alCambiar: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {opciones.map((o) => (
        <button key={String(o.valor)} type="button" onClick={() => alCambiar(o.valor)} aria-pressed={valor === o.valor}
          className={`min-h-[60px] rounded-xl border-3 px-5 text-lg font-bold ${valor === o.valor ? 'bg-tinta text-white border-tinta' : 'bg-papel border-linea hover:bg-fondo'}`}>
          {o.texto}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Visor de números (donde se ve lo que se escribe)
/** Muestra el número con un cursor que parpadea: indica que también se puede escribir con el teclado. */
export function Visor({ texto, tam = 'lg', className = '' }: { texto: string; tam?: 'md' | 'lg'; className?: string }) {
  return (
    <p className={`visor num flex items-center justify-end gap-1 rounded-2xl border-3 border-cielo bg-[#F4FAFF] px-4 font-display font-semibold ${tam === 'lg' ? 'py-3 text-5xl' : 'py-2 text-4xl'} ${className}`}>
      <span>{texto}</span>
      <span aria-hidden="true" className={`inline-block w-[3px] animate-parpadeo rounded bg-cielo ${tam === 'lg' ? 'h-11' : 'h-9'}`} />
    </p>
  );
}

// ---------------------------------------------------------------- Teclado numérico en pantalla (y teclado físico)
/**
 * Se puede tocar en pantalla o escribir con el teclado de la computadora:
 * números, punto o coma para decimales, Borrar (⌫) y Enter para confirmar.
 * `reemplazar`: la próxima tecla reemplaza el valor (útil cuando ya viene un valor sugerido, ej. "1").
 */
export function TecladoNumerico({ valor, alCambiar, decimales = 2, alEnter, reemplazar, alUsarReemplazo, compacto }: {
  valor: string; alCambiar: (v: string) => void; decimales?: number; alEnter?: () => void;
  reemplazar?: boolean; alUsarReemplazo?: () => void;
  /** Dos filas (1-5 y 6-0): ocupa la mitad de alto. Ideal para cantidades enteras. */
  compacto?: boolean;
}) {
  const pulsar = (t: string) => {
    let base = valor;
    if (reemplazar && t !== 'borrar') { base = ''; alUsarReemplazo?.(); }
    if (t === 'borrar') { if (reemplazar) alUsarReemplazo?.(); return alCambiar(reemplazar ? '' : valor.slice(0, -1)); }
    if (t === '.') {
      if (decimales === 0 || base.includes('.')) return;
      return alCambiar((base || '0') + '.');
    }
    const [, dec] = base.split('.');
    if (dec !== undefined && dec.length >= decimales) return;
    if (base.replace('.', '').length >= 8) return;
    alCambiar(base === '0' ? t : base + t);
  };
  // El último estado siempre a mano para el teclado físico
  const ref = useRef({ pulsar, alEnter });
  ref.current = { pulsar, alEnter };
  useEffect(() => suscribirTeclado((e) => {
    if (e.tipo !== 'tecla') return false;
    const k = e.tecla;
    if (/^[0-9]$/.test(k)) { ref.current.pulsar(k); return true; }
    if (k === '.' || k === ',') { ref.current.pulsar('.'); return true; }
    if (k === 'Backspace') { ref.current.pulsar('borrar'); return true; }
    if (k === 'Enter' && ref.current.alEnter) { ref.current.alEnter(); return true; }
    return false;
  }), []);

  const teclas = compacto
    ? ['1', '2', '3', '4', '5', 'borrar', '6', '7', '8', '9', '0', decimales > 0 ? '.' : '']
    : ['7', '8', '9', '4', '5', '6', '1', '2', '3', decimales > 0 ? '.' : '', '0', 'borrar'];
  return (
    <div className={`grid gap-2 ${compacto ? 'grid-cols-6' : 'grid-cols-3'}`}>
      {teclas.map((t, i) =>
        t === '' ? <div key={i} /> : (
          <button key={i} type="button" onClick={() => pulsar(t)} aria-label={t === 'borrar' ? 'Borrar' : t}
            className={`tecla num flex h-[72px] items-center justify-center rounded-2xl border-3 font-display text-3xl font-semibold active:scale-95 ${t === 'borrar' ? 'border-[#FFC9CB] bg-peligro-claro text-peligro' : 'border-linea bg-papel shadow-[0_3px_0_#D3DDF0] hover:bg-[#F4FAFF]'}`}>
            {t === 'borrar' ? <Delete size={32} /> : t}
          </button>
        ),
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Avisos
type TipoAviso = 'exito' | 'error' | 'info';
const AvisoCtx = createContext<(texto: string, tipo?: TipoAviso) => void>(() => {});
export const useAviso = () => useContext(AvisoCtx);

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<{ id: number; texto: string; tipo: TipoAviso }[]>([]);
  const sig = useRef(1);
  const mostrar = useCallback((texto: string, tipo: TipoAviso = 'info') => {
    const id = sig.current++;
    setAvisos((a) => [...a, { id, texto, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), tipo === 'error' ? 6000 : 3500);
  }, []);
  const estilo = { exito: 'bg-cobrar text-white border-cobrar', error: 'bg-peligro text-white border-peligro', info: 'bg-tinta text-white border-tinta' };
  return (
    <AvisoCtx.Provider value={mostrar}>
      {children}
      <div aria-live="assertive" className="pointer-events-none fixed top-4 left-1/2 z-50 flex w-[min(92vw,640px)] -translate-x-1/2 flex-col gap-2">
        {avisos.map((a) => (
          <div key={a.id} className={`rounded-2xl border-3 px-6 py-4 text-xl font-bold ${estilo[a.tipo]}`}>{a.texto}</div>
        ))}
      </div>
    </AvisoCtx.Provider>
  );
}

// ---------------------------------------------------------------- Carga de datos
export function useDatos<T>(cargar: () => Promise<T>, deps: unknown[] = []) {
  const [datos, setDatos] = useState<T | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [v, setV] = useState(0);
  useEffect(() => {
    let vivo = true;
    setCargando(true);
    cargar()
      .then((d) => { if (vivo) { setDatos(d); setError(null); } })
      .catch((e) => { if (vivo) setError(e.message); })
      .finally(() => { if (vivo) setCargando(false); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, v]);
  return { datos, cargando, error, recargar: () => setV((x) => x + 1), setDatos };
}

export function Cargando({ texto = 'Cargando...' }: { texto?: string }) {
  return <div className="flex items-center justify-center gap-3 p-10 text-xl text-suave"><Loader2 className="animate-spin" size={30} />{texto}</div>;
}
export function ErrorCarga({ mensaje, reintentar }: { mensaje: string; reintentar?: () => void }) {
  return (
    <div className="rounded-2xl border-3 border-peligro bg-peligro-claro p-6 text-xl">
      <p className="font-bold">{mensaje}</p>
      {reintentar && <Boton className="mt-4" onClick={reintentar}>Intentar de nuevo</Boton>}
    </div>
  );
}
export function Vacio({ texto, children }: { texto: string; children?: ReactNode }) {
  return <div className="rounded-2xl border-3 border-dashed border-linea p-10 text-center text-xl text-suave">{texto}{children && <div className="mt-4">{children}</div>}</div>;
}
export function Titulo({ children, acciones }: { children: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold">{children}</h1>
      {acciones && <div className="flex flex-wrap gap-3">{acciones}</div>}
    </div>
  );
}
export function Paginador({ pagina, total, limite, alCambiar }: { pagina: number; total: number; limite: number; alCambiar: (p: number) => void }) {
  const paginas = Math.max(1, Math.ceil(total / limite));
  if (paginas <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-center gap-4">
      <Boton disabled={pagina <= 1} onClick={() => alCambiar(pagina - 1)}>Anterior</Boton>
      <span className="text-lg">Página {pagina} de {paginas}</span>
      <Boton disabled={pagina >= paginas} onClick={() => alCambiar(pagina + 1)}>Siguiente</Boton>
    </div>
  );
}
