import { Camera, CameraOff, Link2, PackagePlus, ScanBarcode, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, ErrorApi } from '../lib/api';
import { IconoCategoria } from '../lib/categorias';
import { useAuth } from '../lib/contexto';
import { cantidad, soles } from '../lib/formato';
import { suscribirTeclado } from '../lib/teclado';
import { ModalNuevoProducto } from './ModalNuevoProducto';
import { Boton, Cargando, Modal, useAviso, useDatos } from './ui';

/** Busca un producto activo por su código exacto. Devuelve null si no existe. */
export async function buscarPorCodigo(codigo: string) {
  try {
    return await api(`/productos/por-codigo/${encodeURIComponent(codigo.trim())}`);
  } catch (e) {
    if (e instanceof ErrorApi && e.status === 404) return null;
    throw e;
  }
}

/** Escucha el lector de código de barras (USB/Bluetooth) mientras la pantalla está abierta. */
export function useEscaneo(alEscanear: (codigo: string) => void) {
  const ref = useRef(alEscanear);
  ref.current = alEscanear;
  useEffect(() => suscribirTeclado((e) => {
    if (e.tipo !== 'escaneo') return false;
    ref.current(e.codigo);
    return true;
  }), []);
}

// ======================================================== Cámara
export function BotonCamara({ alLeer, texto = 'CÁMARA' }: { alLeer: (codigo: string) => void; texto?: string }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <Boton color="tinta" icono={Camera} onClick={() => setAbierta(true)} aria-label="Escanear con la cámara" className="shrink-0 !px-4"><span className="hidden sm:inline">{texto}</span></Boton>
      {abierta && <ModalCamara alCerrar={() => setAbierta(false)} alLeer={(c) => { setAbierta(false); alLeer(c); }} />}
    </>
  );
}

function ModalCamara({ alCerrar, alLeer }: { alCerrar: () => void; alLeer: (codigo: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const leido = useRef(false);
  const alLeerRef = useRef(alLeer);
  alLeerRef.current = alLeer;

  useEffect(() => {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError('La cámara solo funciona en la computadora donde está instalado el sistema (dirección localhost). En una tablet o celular usa un lector de código de barras Bluetooth, o escribe el código.');
      return;
    }
    let controles: { stop: () => void } | undefined;
    let vivo = true;
    (async () => {
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
        const pistas = new Map();
        pistas.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF]);
        const lector = new BrowserMultiFormatReader(pistas);
        if (!vivo || !video.current) return;
        controles = await lector.decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current, (resultado) => {
          if (resultado && !leido.current) {
            leido.current = true;
            navigator.vibrate?.(80);
            controles?.stop();
            alLeerRef.current(resultado.getText());
          }
        });
        if (!vivo) controles.stop();
      } catch (e: any) {
        setError(e?.name === 'NotAllowedError'
          ? 'No diste permiso para usar la cámara. Tócale al candado de la barra de direcciones y permite la cámara.'
          : e?.name === 'NotFoundError' ? 'No se encontró ninguna cámara en este equipo.' : 'No se pudo abrir la cámara.');
      }
    })();
    return () => { vivo = false; controles?.stop(); };
  }, []);

  return (
    <Modal titulo="Escanear con la cámara" alCerrar={alCerrar} ancho="max-w-lg">
      {error ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <CameraOff size={56} className="text-peligro" />
          <p className="text-xl">{error}</p>
        </div>
      ) : (
        <>
          <div className="relative overflow-hidden rounded-2xl border-3 border-tinta bg-black">
            <video ref={video} className="aspect-[4/3] w-full object-cover" muted playsInline />
            <div className="pointer-events-none absolute inset-x-8 top-1/2 h-1 -translate-y-1/2 rounded bg-peligro shadow-[0_0_12px_#E3262E]" />
          </div>
          <p className="mt-3 text-center text-xl">Pon el código de barras frente a la cámara, sobre la línea roja.</p>
        </>
      )}
    </Modal>
  );
}

// ======================================================== Código que no está registrado
/**
 * El código escaneado no existe en el sistema.
 *  - ADMIN: crear el producto con ese código, o asignar el código a un producto que ya existe
 *    (útil la primera vez: los productos del catálogo traen códigos de ejemplo).
 *  - VENDEDOR: aviso para pedírselo al administrador.
 */
export function ModalCodigoNuevo({ codigo, alCerrar, alResolver }: { codigo: string; alCerrar: () => void; alResolver: (producto: any) => void }) {
  const { esAdmin } = useAuth();
  const [modo, setModo] = useState<'elegir' | 'crear' | 'asignar'>('elegir');

  if (modo === 'crear') return <ModalNuevoProducto codigoInicial={codigo} alCerrar={alCerrar} alGuardar={alResolver} />;
  if (modo === 'asignar') return <ModalAsignarCodigo codigo={codigo} alCerrar={alCerrar} alAsignar={alResolver} />;

  return (
    <Modal titulo="Código nuevo" alCerrar={alCerrar} ancho="max-w-lg">
      <div className="flex items-center gap-4 rounded-2xl border-3 border-fiado bg-fiado-claro p-4">
        <ScanBarcode size={48} className="shrink-0 text-fiado-texto" />
        <div>
          <p className="text-xl">Este código todavía no está en el sistema:</p>
          <p className="num font-display text-3xl font-semibold">{codigo}</p>
        </div>
      </div>
      {esAdmin ? (
        <div className="mt-5 grid gap-3">
          <Boton color="cobrar" tamano="lg" icono={Link2} onClick={() => setModo('asignar')}>ES UN PRODUCTO QUE YA TENGO</Boton>
          <Boton tamano="lg" icono={PackagePlus} onClick={() => setModo('crear')}>CREAR PRODUCTO NUEVO</Boton>
          <p className="text-lg text-suave">La primera vez que escanees cada producto, elige "Es un producto que ya tengo" y búscalo: desde ahí el lector lo reconocerá siempre.</p>
        </div>
      ) : (
        <>
          <p className="mt-4 text-xl">Pide al administrador que registre este código. Por ahora, busca el producto escribiendo su nombre.</p>
          <Boton color="tinta" tamano="lg" icono={Search} ancho className="mt-4" onClick={alCerrar}>BUSCAR POR NOMBRE</Boton>
        </>
      )}
    </Modal>
  );
}

function ModalAsignarCodigo({ codigo, alCerrar, alAsignar }: { codigo: string; alCerrar: () => void; alAsignar: (p: any) => void }) {
  const aviso = useAviso();
  const [q, setQ] = useState('');
  const [guardando, setGuardando] = useState<string | null>(null);
  const r = useDatos(() => api(`/productos?limite=10&q=${encodeURIComponent(q)}`), [q]);
  const asignar = async (p: any) => {
    setGuardando(p.id);
    try {
      const actualizado = await api(`/productos/${p.id}`, { method: 'PATCH', body: { codigo } });
      aviso(`Listo: ${p.nombre} ahora tiene el código ${codigo}.`, 'exito');
      alAsignar({ ...p, ...actualizado });
    } catch (e: any) { aviso(e.message, 'error'); } finally { setGuardando(null); }
  };
  return (
    <Modal titulo={`¿Qué producto es el ${codigo}?`} alCerrar={alCerrar}>
      <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Escribe parte del nombre, ej: inca kola 1.5" aria-label="Buscar producto"
        className="mb-3 w-full min-h-[64px] rounded-xl border-3 border-linea px-4 text-xl outline-none focus:border-cobrar" />
      {r.cargando && !r.datos ? <Cargando /> : (
        <div className="space-y-2">
          {r.datos?.datos.map((p: any) => (
            <button key={p.id} disabled={!!guardando} onClick={() => asignar(p)}
              className="flex min-h-[72px] w-full items-center gap-3 rounded-2xl border-3 border-linea px-3 text-left hover:border-cobrar disabled:opacity-50">
              <IconoCategoria nombre={p.categoria?.nombre} tam="sm" />
              <span className="flex-1"><b className="text-lg">{p.nombre}</b><br /><span className="text-suave">código actual {p.codigo}</span></span>
              <span className="num text-lg font-bold">{soles(p.precioVenta)}</span>
            </button>
          ))}
          {r.datos?.datos.length === 0 && <p className="p-4 text-center text-lg text-suave">No hay productos con ese nombre.</p>}
        </div>
      )}
    </Modal>
  );
}

/** Tarjeta con el producto encontrado (para ventanas de cantidad). */
export function FichaProducto({ p }: { p: any }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border-3 border-linea p-3">
      <IconoCategoria nombre={p.categoria?.nombre} tam="lg" />
      <div className="min-w-0">
        <p className="font-display text-2xl font-semibold leading-tight">{p.nombre}</p>
        <p className="text-lg text-suave"><b className="num text-tinta">{soles(p.precioVenta)}</b>. Hay {cantidad(p.stockActual, p.unidad)}</p>
      </div>
    </div>
  );
}
