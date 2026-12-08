import { Ban, Banknote, Minus, NotebookPen, PartyPopper, Plus, Printer, Scale, ScanBarcode, Search, ShoppingCart, Trash2, UserPlus, X } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { BotonCamara, buscarPorCodigo, FichaProducto, ModalCodigoNuevo, useEscaneo } from '../components/Escaner';
import { FormAnular } from '../components/Anular';
import { Boton, Campo, Cargando, Modal, Opciones, TecladoNumerico, useAviso, useDatos, Visor } from '../components/ui';
import { abrirPdf, api } from '../lib/api';
import { estiloCategoria, IconoCategoria } from '../lib/categorias';
import { useAuth, useCaja } from '../lib/contexto';
import { aCent, cantidad, comprobante, deCent, METODOS, Metodo, num, redondeoCent, soles, subtotalCent } from '../lib/formato';
import { suscribirTeclado } from '../lib/teclado';
import { AbrirCaja } from './Caja';

export interface Producto {
  id: string; codigo: string; nombre: string; unidad: string; esPorPeso: boolean; precioVenta: string; stockActual: string;
  categoria?: { id: string; nombre: string };
}
interface Linea { producto: Producto; cantidad: number }

export default function Vender() {
  const { caja, recargarCaja } = useCaja();
  const aviso = useAviso();
  const [q, setQ] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState('');
  const [carrito, setCarrito] = useState<Linea[]>([]);
  const [pesando, setPesando] = useState<{ producto: Producto; inicial?: number } | null>(null);
  const [contando, setContando] = useState<{ producto: Producto; valor: string; reemplazar: boolean } | null>(null);
  const [codigoNuevo, setCodigoNuevo] = useState<string | null>(null);
  const [cobrando, setCobrando] = useState(false);
  const [fiando, setFiando] = useState(false);
  const [exito, setExito] = useState<any>(null);
  const buscador = useRef<HTMLInputElement>(null);

  useEffect(() => { const t = setTimeout(() => setBusqueda(q), 250); return () => clearTimeout(t); }, [q]);
  const categorias = useDatos(() => api('/categorias'), []);
  const productos = useDatos(
    () => api(`/productos?limite=60&q=${encodeURIComponent(busqueda)}${categoria ? `&categoriaId=${categoria}` : ''}`),
    [busqueda, categoria],
  );

  const totalCent = useMemo(() => carrito.reduce((a, l) => a + subtotalCent(l.cantidad, l.producto.precioVenta), 0), [carrito]);

  /** Agrega (o reemplaza) la cantidad de un producto en la venta. Devuelve false si no hay stock. */
  const agregar = (p: Producto, cant = 1, reemplazar = false) => {
    const actual = carrito.find((l) => l.producto.id === p.id)?.cantidad ?? 0;
    const nueva = Math.round((reemplazar ? cant : actual + cant) * 1000) / 1000;
    if (nueva > num(p.stockActual)) {
      aviso(`Solo hay ${cantidad(p.stockActual, p.unidad)} de ${p.nombre}.`, 'error');
      return false;
    }
    setCarrito((c) => {
      const i = c.findIndex((l) => l.producto.id === p.id);
      if (nueva <= 0) return c.filter((l) => l.producto.id !== p.id);
      if (i >= 0) { const copia = [...c]; copia[i] = { producto: p, cantidad: nueva }; return copia; }
      return [...c, { producto: p, cantidad: nueva }];
    });
    return true;
  };
  /** Tocar un producto: +1 (o abrir la balanza si es al peso). */
  const tocarProducto = (p: Producto) => {
    if (num(p.stockActual) <= 0) return aviso(`${p.nombre} está agotado.`, 'error');
    if (p.esPorPeso) setPesando({ producto: p });
    else agregar(p, 1);
  };
  /** Producto encontrado por código: preguntar cuántos lleva (o cuánto pesa). */
  const pedirCantidad = (p: Producto) => {
    if (num(p.stockActual) <= 0) return aviso(`${p.nombre} está agotado.`, 'error');
    if (p.esPorPeso) return setPesando({ producto: p });
    setContando({ producto: p, valor: '1', reemplazar: true });
  };
  const confirmarCantidad = () => {
    if (!contando) return;
    const n = Number(contando.valor);
    if (!n || n <= 0) return aviso('Escribe cuántos lleva.', 'error');
    if (agregar(contando.producto, n)) setContando(null);
  };

  /** Lector de código de barras o código escrito + Enter. */
  const alEscanear = async (codigo: string) => {
    if (cobrando || fiando) return aviso('Termina este cobro antes de escanear otro producto.', 'error');
    if (pesando || codigoNuevo) return;
    if (exito) setExito(null); // ¡siguiente cliente!
    // Mismo producto escaneado otra vez mientras se pregunta la cantidad: suma uno
    if (contando && contando.producto.codigo.toLowerCase() === codigo.toLowerCase()) {
      return setContando({ ...contando, valor: String((Number(contando.valor) || 0) + 1), reemplazar: false });
    }
    if (contando) confirmarCantidad();
    try {
      const p = await buscarPorCodigo(codigo);
      if (p) pedirCantidad(p);
      else setCodigoNuevo(codigo);
    } catch (e: any) { aviso(e.message, 'error'); }
  };
  useEscaneo(alEscanear);

  // Escribir con el teclado cuando no hay ninguna caja de texto activa: va al buscador
  const hayVentana = !!(pesando || contando || codigoNuevo || cobrando || fiando || exito);
  const estado = useRef({ hayVentana });
  estado.current = { hayVentana };
  useEffect(() => suscribirTeclado((e) => {
    if (e.tipo !== 'tecla' || estado.current.hayVentana || !buscador.current) return false;
    if (e.tecla.length === 1) { setQ((x) => x + e.tecla); buscador.current.focus(); return true; }
    return false;
  }), []);

  const alEnviarBusqueda = async (e: FormEvent) => {
    e.preventDefault();
    const texto = q.trim();
    if (!texto) return;
    const p = await buscarPorCodigo(texto).catch(() => null);
    if (p) { setQ(''); return pedirCantidad(p); }
    const lista: Producto[] = productos.datos?.datos ?? [];
    if (lista.length === 1) { setQ(''); return pedirCantidad(lista[0]); }
    if (/^\d{6,}$/.test(texto) && lista.length === 0) { setQ(''); setCodigoNuevo(texto); }
  };

  const terminar = (venta: any) => {
    setCobrando(false); setFiando(false); setCarrito([]); setExito(venta);
    recargarCaja(); productos.recargar();
  };

  if (!caja) return <Cargando />;
  if (!caja.abierta) {
    return (
      <div className="mx-auto max-w-4xl">
        <p className="mb-4 rounded-2xl border-3 border-fiado bg-fiado-claro p-4 text-xl font-bold text-fiado-texto">Para vender, primero abre tu caja.</p>
        <AbrirCaja alAbrir={recargarCaja} />
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:h-full lg:grid-cols-[1fr_420px]">
      {/* ======== Productos ======== */}
      <section className="flex min-w-0 flex-col lg:min-h-0">
        <div className="mb-3 flex gap-2">
          <form onSubmit={alEnviarBusqueda} className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-suave" size={30} />
            <input ref={buscador} value={q} onChange={(e) => setQ(e.target.value)} autoFocus
              placeholder="Busca o escanea el código"
              aria-label="Buscar producto o escribir código"
              className="w-full min-h-[72px] rounded-2xl border-3 border-tinta bg-papel pl-14 pr-14 text-2xl outline-none focus:border-cobrar" />
            {q && <button type="button" aria-label="Limpiar búsqueda" onClick={() => { setQ(''); buscador.current?.focus(); }} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-xl p-2 hover:bg-fondo"><X size={30} /></button>}
          </form>
          <BotonCamara alLeer={alEscanear} />
        </div>
        <p className="mb-3 flex items-center gap-2 text-base text-suave"><ScanBarcode size={20} /> Con lector de códigos: solo pasa el producto, en cualquier momento.</p>
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
          {[{ id: '', nombre: 'Todo' }, ...(categorias.datos ?? [])].map((c: any) => {
            const est = estiloCategoria(c.id ? c.nombre : null);
            const activo = categoria === c.id;
            return (
              <button key={c.id} onClick={() => setCategoria(c.id)} aria-pressed={activo}
                className={`flex min-h-[56px] shrink-0 items-center gap-2 rounded-2xl border-3 px-4 font-display text-lg font-semibold ${activo ? 'border-tinta bg-tinta text-white' : `border-transparent ${c.id ? est.claro + ' ' + est.texto : 'bg-papel'}`}`}>
                {c.id && <est.icono size={22} strokeWidth={2.4} />}{c.nombre}
              </button>
            );
          })}
        </div>
        <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">
          {productos.cargando && !productos.datos ? <Cargando /> : (productos.datos?.datos ?? []).length === 0 ? (
            <p className="p-8 text-center text-xl text-suave">No se encontró "{busqueda}". Revisa cómo está escrito.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {(productos.datos?.datos ?? []).map((p: Producto) => {
                const agotado = num(p.stockActual) <= 0;
                const enCarrito = carrito.find((l) => l.producto.id === p.id);
                return (
                  <button key={p.id} onClick={() => tocarProducto(p)}
                    className={`relative flex min-h-[150px] flex-col gap-2 rounded-2xl border-3 p-3 text-left shadow-[0_4px_0_#D3DDF0] transition-transform active:translate-y-[2px] active:shadow-none ${agotado ? 'border-linea bg-fondo opacity-60' : enCarrito ? 'border-cobrar bg-cobrar-claro' : 'border-transparent bg-papel hover:border-cielo'}`}>
                    <span className="flex items-center justify-between gap-2">
                      <IconoCategoria nombre={p.categoria?.nombre} tam="sm" />
                      <span className="num whitespace-nowrap font-display text-2xl font-semibold">{soles(p.precioVenta)}</span>
                    </span>
                    <span className="line-clamp-3 text-[17px] font-bold leading-tight">{p.nombre}</span>
                    <span className={`mt-auto flex items-center gap-1 text-base ${agotado ? 'font-bold text-peligro' : 'text-suave'}`}>
                      {p.esPorPeso && <Scale size={18} aria-label="Se vende al peso" />}
                      {agotado ? 'Agotado' : p.esPorPeso ? `por ${p.unidad.toLowerCase()}, hay ${cantidad(p.stockActual, p.unidad)}` : `Hay ${cantidad(p.stockActual, p.unidad)}`}
                    </span>
                    {enCarrito && <span key={enCarrito.cantidad} className="num absolute -left-2 -top-2 animate-rebote rounded-full border-3 border-papel bg-cobrar px-3 py-0.5 font-display text-lg font-semibold text-white">{enCarrito.producto.esPorPeso ? '✓' : enCarrito.cantidad}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ======== Carrito tipo boleta ======== */}
      <section id="venta-actual" aria-label="Venta actual" className="flex min-w-0 flex-col lg:min-h-0">
        <div className="boleta flex flex-col rounded-t-2xl border-x-3 border-t-3 border-tinta lg:min-h-0 lg:flex-1">
          <div className="flex items-center justify-between rounded-t-xl border-b-3 border-dashed border-linea bg-sol px-4 py-3">
            <h2 className="flex items-center gap-2 text-2xl"><ShoppingCart size={28} /> Venta</h2>
            {carrito.length > 0 && <button onClick={() => setCarrito([])} className="min-h-[48px] rounded-xl bg-papel px-3 font-display text-lg font-semibold text-peligro hover:bg-peligro-claro">Vaciar</button>}
          </div>
          <ul className="px-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            {carrito.length === 0 && (
              <li className="flex flex-col items-center gap-2 py-10 text-center text-xl text-suave">
                <ScanBarcode size={44} className="text-cielo" />
                Toca un producto o escanéalo para agregarlo.
              </li>
            )}
            {carrito.map((l) => (
              <li key={l.producto.id} className="animate-aparecer border-b-2 border-dashed border-linea py-3">
                <div className="flex justify-between gap-2">
                  <span className="text-lg font-bold leading-tight">{l.producto.nombre}</span>
                  <span className="num whitespace-nowrap text-xl font-bold">{soles(deCent(subtotalCent(l.cantidad, l.producto.precioVenta)))}</span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  {l.producto.esPorPeso ? (
                    <button onClick={() => setPesando({ producto: l.producto, inicial: l.cantidad })} className="num min-h-[60px] flex-1 rounded-xl border-3 border-linea px-3 text-left text-xl font-bold hover:bg-fondo">
                      <Scale size={20} className="mr-2 inline" />{cantidad(l.cantidad, l.producto.unidad)} × {soles(l.producto.precioVenta)}
                    </button>
                  ) : (
                    <>
                      <button aria-label={`Quitar uno de ${l.producto.nombre}`} onClick={() => agregar(l.producto, -1)} className="flex h-[60px] w-[60px] items-center justify-center rounded-xl border-3 border-linea bg-fondo active:scale-95"><Minus size={30} strokeWidth={3} /></button>
                      <button aria-label={`Cambiar cantidad de ${l.producto.nombre}`} onClick={() => setContando({ producto: l.producto, valor: String(l.cantidad), reemplazar: true })} className="num h-[60px] w-14 rounded-xl text-center font-display text-2xl font-semibold hover:bg-fondo">{l.cantidad}</button>
                      <button aria-label={`Agregar uno de ${l.producto.nombre}`} onClick={() => agregar(l.producto, 1)} className="flex h-[60px] w-[60px] items-center justify-center rounded-xl border-3 border-cobrar bg-cobrar text-white active:scale-95"><Plus size={30} strokeWidth={3} /></button>
                      <span className="flex-1 text-suave">× {soles(l.producto.precioVenta)}</span>
                    </>
                  )}
                  <button aria-label={`Sacar ${l.producto.nombre}`} onClick={() => agregar(l.producto, 0, true)} className="flex h-[60px] w-[60px] items-center justify-center rounded-xl border-3 border-transparent text-peligro hover:bg-peligro-claro"><Trash2 size={28} /></button>
                </div>
              </li>
            ))}
          </ul>
          <div className="border-t-3 border-tinta px-4 py-4">
            <div className="flex items-end justify-between">
              <span className="font-display text-2xl font-semibold">TOTAL</span>
              <span className="num font-display text-5xl font-bold">{soles(deCent(totalCent))}</span>
            </div>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-[3fr_2fr] gap-3">
          <Boton color="cobrar" tamano="xl" icono={Banknote} className="!px-3" disabled={!carrito.length} onClick={() => setCobrando(true)}>COBRAR</Boton>
          <Boton color="fiado" tamano="xl" icono={NotebookPen} className="!px-3" disabled={!carrito.length} onClick={() => setFiando(true)}>FIAR</Boton>
        </div>
      </section>

      {/* Barra fija en celular: el total y COBRAR siempre a mano */}
      {carrito.length > 0 && (
        <div className="sticky bottom-0 flex min-w-0 items-center gap-2 rounded-2xl border-3 border-tinta bg-papel p-2 lg:hidden">
          <a href="#venta-actual" className="min-w-0 flex-1 pl-1">
            <span className="block truncate text-base text-suave">{carrito.length} {carrito.length === 1 ? 'producto' : 'productos'}</span>
            <span className="num block whitespace-nowrap font-display text-2xl font-semibold">{soles(deCent(totalCent))}</span>
          </a>
          <Boton color="fiado" className="!px-3" onClick={() => setFiando(true)}>FIAR</Boton>
          <Boton color="cobrar" className="!px-3" onClick={() => setCobrando(true)}>COBRAR</Boton>
        </div>
      )}

      {contando && (
        <ModalCantidad producto={contando.producto} valor={contando.valor} reemplazar={contando.reemplazar}
          alCambiar={(valor) => setContando({ ...contando, valor })} alUsarReemplazo={() => setContando((c) => c && { ...c, reemplazar: false })}
          alCerrar={() => setContando(null)} alAceptar={confirmarCantidad}
          yaEnVenta={carrito.find((l) => l.producto.id === contando.producto.id)?.cantidad ?? 0} />
      )}
      {codigoNuevo && <ModalCodigoNuevo codigo={codigoNuevo} alCerrar={() => setCodigoNuevo(null)} alResolver={(p) => { setCodigoNuevo(null); productos.recargar(); pedirCantidad(p); }} />}
      {pesando && <ModalPeso producto={pesando.producto} inicial={pesando.inicial} alCerrar={() => setPesando(null)} alAceptar={(kg) => { agregar(pesando.producto, kg, true); setPesando(null); }} />}
      {cobrando && <ModalCobrar carrito={carrito} totalCent={totalCent} alCerrar={() => setCobrando(false)} alTerminar={terminar} />}
      {fiando && <ModalFiar carrito={carrito} totalCent={totalCent} alCerrar={() => setFiando(false)} alTerminar={terminar} />}
      {exito && <ModalExito venta={exito} alCerrar={() => { setExito(null); buscador.current?.focus(); }} />}
    </div>
  );
}

const itemsDe = (carrito: Linea[]) => carrito.map((l) => ({ productoId: l.producto.id, cantidad: l.cantidad }));

// ======================================================== ¿Cuántos lleva? (después de escanear)
function ModalCantidad({ producto, valor, reemplazar, yaEnVenta, alCambiar, alUsarReemplazo, alCerrar, alAceptar }: {
  producto: Producto; valor: string; reemplazar: boolean; yaEnVenta: number;
  alCambiar: (v: string) => void; alUsarReemplazo: () => void; alCerrar: () => void; alAceptar: () => void;
}) {
  const n = Number(valor) || 0;
  return (
    <Modal titulo="¿Cuántos lleva?" alCerrar={alCerrar} ancho="max-w-md">
      <FichaProducto p={producto} />
      {yaEnVenta > 0 && <p className="mt-2 text-lg text-suave">Ya hay {yaEnVenta} en esta venta; se sumarán.</p>}
      <div className="my-3 grid grid-cols-[72px_1fr_72px] items-center gap-2">
        <button aria-label="Uno menos" onClick={() => alCambiar(String(Math.max(1, n - 1)))} className="tecla flex h-[72px] items-center justify-center rounded-2xl border-3 border-linea bg-fondo"><Minus size={34} strokeWidth={3} /></button>
        <Visor texto={valor || '0'} />
        <button aria-label="Uno más" onClick={() => alCambiar(String(n + 1))} className="tecla flex h-[72px] items-center justify-center rounded-2xl border-3 border-cobrar bg-cobrar text-white"><Plus size={34} strokeWidth={3} /></button>
      </div>
      <TecladoNumerico compacto valor={valor} alCambiar={alCambiar} decimales={0} alEnter={alAceptar} reemplazar={reemplazar} alUsarReemplazo={alUsarReemplazo} />
      <Boton color="cobrar" tamano="xl" ancho className="mt-3" disabled={n <= 0} onClick={alAceptar}>
        AGREGAR {n > 0 && <span className="num">= {soles(deCent(subtotalCent(n, producto.precioVenta)))}</span>}
      </Boton>
      <p className="mt-1 text-center text-suave">Escribe la cantidad y presiona Enter</p>
    </Modal>
  );
}

// ======================================================== Producto al peso
function ModalPeso({ producto, inicial, alCerrar, alAceptar }: { producto: Producto; inicial?: number; alCerrar: () => void; alAceptar: (kg: number) => void }) {
  const [modo, setModo] = useState<'peso' | 'soles'>('peso');
  const [valor, setValor] = useState(inicial ? String(inicial) : '');
  const u = producto.unidad.toLowerCase();
  const precioCent = aCent(producto.precioVenta);
  const kg = modo === 'peso' ? num(valor) : Math.floor((aCent(valor) * 1000) / precioCent) / 1000;
  const cobra = subtotalCent(kg, producto.precioVenta);
  const valido = kg > 0 && cobra > 0 && kg <= num(producto.stockActual);
  return (
    <Modal titulo={producto.nombre} alCerrar={alCerrar} ancho="max-w-md">
      <p className="mb-3 text-xl">{soles(producto.precioVenta)} por {u}</p>
      <Opciones valor={modo} alCambiar={(m) => { setModo(m); setValor(''); }} opciones={[{ valor: 'peso', texto: `Por ${u}` }, { valor: 'soles', texto: 'Por soles' }]} />
      <Visor className="my-4" texto={modo === 'soles' ? `S/ ${valor || '0'}` : `${valor || '0'} ${u}`} />
      <TecladoNumerico valor={valor} alCambiar={setValor} decimales={modo === 'peso' ? 3 : 2} alEnter={() => valido && alAceptar(kg)} />
      <p className="num mt-4 text-center text-2xl">
        {kg > 0 ? <><b>{cantidad(kg, producto.unidad)}</b> = <b>{soles(deCent(cobra))}</b></> : 'Escribe cuánto lleva'}
      </p>
      {kg > num(producto.stockActual) && <p className="mt-2 text-center text-lg font-bold text-peligro">Solo hay {cantidad(producto.stockActual, producto.unidad)}</p>}
      <Boton color="cobrar" tamano="lg" ancho className="mt-4" disabled={!valido} onClick={() => alAceptar(kg)}>AGREGAR</Boton>
    </Modal>
  );
}

// ======================================================== Cobrar
function ModalCobrar({ carrito, totalCent, alCerrar, alTerminar }: { carrito: Linea[]; totalCent: number; alCerrar: () => void; alTerminar: (v: any) => void }) {
  const aviso = useAviso();
  const [dividir, setDividir] = useState(false);
  const [metodo, setMetodo] = useState<Metodo>('EFECTIVO');
  const [recibido, setRecibido] = useState('');
  const [partes, setPartes] = useState<Record<'YAPE' | 'PLIN' | 'TARJETA', string>>({ YAPE: '', PLIN: '', TARJETA: '' });
  const [editando, setEditando] = useState<'YAPE' | 'PLIN' | 'TARJETA' | 'RECIBIDO'>('RECIBIDO');
  const [tipo, setTipo] = useState<'TICKET' | 'BOLETA'>('TICKET');
  const [doc, setDoc] = useState<{ tipo: 'SIN_DOCUMENTO' | 'DNI' | 'RUC'; numero: string; nombre: string }>({ tipo: 'SIN_DOCUMENTO', numero: '', nombre: '' });
  const [cargando, setCargando] = useState(false);

  const soloEfectivo = !dividir && metodo === 'EFECTIVO';
  const ajuste = soloEfectivo ? redondeoCent(totalCent) : 0;
  const aCobrar = totalCent + ajuste;
  const otrosCent = dividir ? Object.values(partes).reduce((a, v) => a + aCent(v), 0) : 0;
  const efectivoCent = dividir ? aCobrar - otrosCent : metodo === 'EFECTIVO' ? aCobrar : 0;
  const recibidoCent = recibido === '' ? efectivoCent : aCent(recibido);
  const vueltoCent = recibidoCent - efectivoCent;
  const necesitaDoc = tipo === 'BOLETA' && totalCent > 70000;
  const docValido = doc.tipo === 'SIN_DOCUMENTO' ? !necesitaDoc : doc.tipo === 'DNI' ? /^\d{8}$/.test(doc.numero) : /^\d{11}$/.test(doc.numero);
  const valido = efectivoCent >= 0 && vueltoCent >= 0 && (tipo === 'TICKET' || docValido);

  const valorTeclado = editando === 'RECIBIDO' ? recibido : partes[editando];
  const cambiarTeclado = (v: string) => editando === 'RECIBIDO' ? setRecibido(v) : setPartes((p) => ({ ...p, [editando]: v }));
  const billetes = [1000, 2000, 5000, 10000, 20000].filter((b) => b >= efectivoCent).slice(0, 4);

  const confirmar = async () => {
    if (!valido || cargando) return;
    const pagos: { metodo: Metodo; monto: number }[] = [];
    if (dividir) {
      (['YAPE', 'PLIN', 'TARJETA'] as const).forEach((m) => aCent(partes[m]) > 0 && pagos.push({ metodo: m, monto: deCent(aCent(partes[m])) }));
      if (efectivoCent > 0) pagos.push({ metodo: 'EFECTIVO', monto: deCent(efectivoCent) });
    } else pagos.push({ metodo, monto: deCent(aCobrar) });
    setCargando(true);
    try {
      const venta = await api('/ventas', {
        method: 'POST',
        body: {
          items: itemsDe(carrito), pagos,
          ...(efectivoCent > 0 && recibido !== '' ? { efectivoRecibido: deCent(recibidoCent) } : {}),
          tipoComprobante: tipo,
          ...(tipo === 'BOLETA' ? { clienteTipoDoc: doc.tipo, clienteNumeroDoc: doc.numero || undefined, clienteNombre: doc.nombre || undefined } : {}),
        },
      });
      alTerminar(venta);
    } catch (e: any) { aviso(e.message, 'error'); } finally { setCargando(false); }
  };

  return (
    <Modal titulo="Cobrar" alCerrar={alCerrar} ancho="max-w-4xl">
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <div className="rounded-3xl border-3 border-tinta bg-sol/40 px-4 py-3">
            <p className="text-lg">Total a cobrar</p>
            <p className="num font-display text-5xl font-bold">{soles(deCent(aCobrar))}</p>
            {ajuste !== 0 && <p className="mt-1 text-lg text-suave">Total exacto {soles(deCent(totalCent))}, redondeado {ajuste > 0 ? 'hacia arriba' : 'hacia abajo'} {soles(deCent(Math.abs(ajuste)))}</p>}
          </div>

          <p className="mb-2 mt-3 text-lg font-bold">¿Cómo paga?</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(METODOS) as Metodo[]).map((m) => (
              <Boton key={m} color={m === 'EFECTIVO' ? 'cobrar' : m === 'YAPE' ? 'yape' : m === 'PLIN' ? 'plin' : 'tarjeta'}
                aria-pressed={!dividir && metodo === m}
                className={`!px-1 !text-base ${!dividir && metodo === m ? 'ring-4 ring-offset-2 ring-tinta' : dividir ? 'opacity-50' : ''}`}
                onClick={() => { setDividir(false); setMetodo(m); setEditando('RECIBIDO'); setRecibido(''); }}>
                {METODOS[m].nombre.toUpperCase()}
              </Boton>
            ))}
          </div>

          {dividir && (
            <div className="mt-3 space-y-2">
              {(['YAPE', 'PLIN', 'TARJETA'] as const).map((m) => (
                <button key={m} onClick={() => setEditando(m)} className={`flex min-h-[60px] w-full items-center justify-between rounded-xl border-3 px-4 text-xl ${editando === m ? `${METODOS[m].borde} ${METODOS[m].claro}` : 'border-linea'}`}>
                  <span className="font-bold">{METODOS[m].nombre}</span><span className="num">S/ {partes[m] || '0'}</span>
                </button>
              ))}
              <div className={`flex min-h-[60px] items-center justify-between rounded-xl border-3 px-4 text-xl ${efectivoCent < 0 ? 'border-peligro bg-peligro-claro' : 'border-cobrar bg-cobrar-claro'}`}>
                <span className="font-bold">Efectivo (el resto)</span><span className="num font-bold">{soles(deCent(efectivoCent))}</span>
              </div>
              {efectivoCent < 0 && <p className="text-lg font-bold text-peligro">Los pagos pasan el total.</p>}
            </div>
          )}

          <div className="mt-3">
            <div className="flex flex-wrap gap-2">
              <Opciones valor={tipo} alCambiar={setTipo} opciones={[{ valor: 'TICKET', texto: 'Ticket' }, { valor: 'BOLETA', texto: 'Boleta' }]} />
              <Boton className="flex-1 !px-3 !text-base" aria-pressed={dividir} color={dividir ? 'tinta' : 'neutro'} onClick={() => { setDividir(!dividir); setEditando('YAPE'); setRecibido(''); }}>
                {dividir ? 'Pago dividido' : 'Paga con 2 formas o más'}
              </Boton>
            </div>
            {tipo === 'BOLETA' && (
              <div className="mt-3 space-y-3 rounded-2xl border-3 border-linea p-3">
                <Opciones valor={doc.tipo} alCambiar={(t) => setDoc({ ...doc, tipo: t })} opciones={[{ valor: 'SIN_DOCUMENTO', texto: 'Sin documento' }, { valor: 'DNI', texto: 'DNI' }, { valor: 'RUC', texto: 'RUC' }]} />
                {doc.tipo !== 'SIN_DOCUMENTO' && <Campo etiqueta={`Número de ${doc.tipo}`} inputMode="numeric" value={doc.numero} onChange={(e) => setDoc({ ...doc, numero: e.target.value.replace(/\D/g, '') })} maxLength={doc.tipo === 'DNI' ? 8 : 11} />}
                <Campo etiqueta="Nombre (opcional)" value={doc.nombre} onChange={(e) => setDoc({ ...doc, nombre: e.target.value })} />
                {necesitaDoc && doc.tipo === 'SIN_DOCUMENTO' && <p className="text-lg font-bold text-fiado-texto">Boletas de más de S/ 700 necesitan DNI o RUC.</p>}
              </div>
            )}
          </div>
          {efectivoCent > 0 && (
            <div className={`mt-3 flex items-center justify-between rounded-3xl border-3 px-5 py-2 ${vueltoCent < 0 ? 'border-peligro bg-peligro-claro text-peligro' : 'border-cobrar bg-cobrar-claro text-cobrar'}`}>
              <p className="font-display text-2xl font-semibold">{vueltoCent < 0 ? 'Falta' : 'Vuelto'}</p>
              <p key={vueltoCent} className="num animate-aparecer font-display text-5xl font-bold">{soles(deCent(Math.abs(vueltoCent)))}</p>
            </div>
          )}
          <Boton color="cobrar" tamano="xl" ancho className="mt-3" disabled={!valido} cargando={cargando} onClick={confirmar}>CONFIRMAR COBRO</Boton>
        </div>

        <div>
          {(efectivoCent > 0 || editando !== 'RECIBIDO') && (
            <>
              <p className="mb-2 text-lg font-bold">
                {editando === 'RECIBIDO' ? '¿Con cuánto paga en efectivo?' : `¿Cuánto paga con ${METODOS[editando].nombre}?`}
              </p>
              {editando === 'RECIBIDO' && (
                <div className="mb-3 grid grid-cols-4 gap-2">
                  {billetes.map((b) => (
                    <button key={b} onClick={() => setRecibido(String(deCent(b)))} className="num min-h-[60px] rounded-xl border-3 border-cobrar bg-cobrar-claro font-display text-xl font-semibold">S/ {deCent(b)}</button>
                  ))}
                </div>
              )}
              <Visor tam="md" className="mb-3" texto={`S/ ${valorTeclado || (editando === 'RECIBIDO' ? deCent(efectivoCent).toFixed(2) : '0')}`} />
              <TecladoNumerico valor={valorTeclado} alCambiar={cambiarTeclado} alEnter={confirmar} />
              {dividir && efectivoCent > 0 && editando !== 'RECIBIDO' && (
                <Boton ancho className="mt-3" onClick={() => setEditando('RECIBIDO')}>Ahora: ¿con cuánto paga en efectivo?</Boton>
              )}
              <p className="mt-2 text-center text-suave">También puedes escribir con el teclado. Enter confirma.</p>
            </>
          )}
          {efectivoCent <= 0 && editando === 'RECIBIDO' && (
            <p className="rounded-2xl border-3 border-dashed border-linea p-6 text-center text-xl text-suave">Cobra {soles(deCent(aCobrar))} con {METODOS[metodo].nombre} y confirma.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ======================================================== Fiar
function ModalFiar({ carrito, totalCent, alCerrar, alTerminar }: { carrito: Linea[]; totalCent: number; alCerrar: () => void; alTerminar: (v: any) => void }) {
  const aviso = useAviso();
  const { esAdmin } = useAuth();
  const [q, setQ] = useState('');
  const [cliente, setCliente] = useState<any>(null);
  const [nuevo, setNuevo] = useState(false);
  const [inicial, setInicial] = useState('');
  const [metodo, setMetodo] = useState<Metodo>('EFECTIVO');
  const [cargando, setCargando] = useState(false);
  const clientes = useDatos(() => api(`/clientes?limite=8&q=${encodeURIComponent(q)}`), [q]);

  const inicialCent = aCent(inicial);
  const debeCent = totalCent - inicialCent;
  const deudaNueva = cliente ? aCent(cliente.saldoDeuda) + debeCent : 0;
  const pasaLimite = cliente && deudaNueva > aCent(cliente.limiteCredito);
  const valido = !!cliente && debeCent > 0 && !pasaLimite;

  const fiar = async () => {
    if (!valido || cargando) return;
    setCargando(true);
    try {
      const venta = await api('/ventas', {
        method: 'POST',
        body: { items: itemsDe(carrito), esFiado: true, clienteId: cliente.id, pagos: inicialCent > 0 ? [{ metodo, monto: deCent(inicialCent) }] : [] },
      });
      alTerminar({ ...venta, _cliente: cliente.nombre, _deudaNueva: deudaNueva });
    } catch (e: any) { aviso(e.message, 'error'); } finally { setCargando(false); }
  };

  if (nuevo) return <ModalNuevoCliente esAdmin={esAdmin} alCerrar={() => setNuevo(false)} alCrear={(c) => { setNuevo(false); setCliente(c); }} />;

  return (
    <Modal titulo="Fiar" alCerrar={alCerrar} ancho="max-w-4xl">
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <p className="mb-2 text-lg font-bold">¿A quién le fías?</p>
          {cliente ? (
            <div className="rounded-2xl border-3 border-fiado bg-fiado-claro p-4">
              <p className="font-display text-2xl font-semibold">{cliente.nombre}</p>
              <p className="text-lg">Ya debe {soles(cliente.saldoDeuda)}, puede deber hasta {soles(cliente.limiteCredito)}</p>
              <Boton className="mt-3" onClick={() => setCliente(null)}>Elegir otro</Boton>
            </div>
          ) : (
            <>
              <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Busca por nombre o DNI" aria-label="Buscar cliente"
                className="mb-3 w-full min-h-[60px] rounded-xl border-3 border-linea px-4 text-xl outline-none focus:border-fiado" />
              <div className="space-y-2">
                {clientes.datos?.datos.map((c: any) => (
                  <button key={c.id} onClick={() => setCliente(c)} className="flex min-h-[64px] w-full items-center justify-between rounded-xl border-3 border-linea px-4 text-left hover:border-fiado">
                    <span className="text-xl font-bold">{c.nombre}</span>
                    <span className="num text-lg">{num(c.saldoDeuda) > 0 ? `debe ${soles(c.saldoDeuda)}` : 'sin deuda'}</span>
                  </button>
                ))}
              </div>
              <Boton icono={UserPlus} ancho className="mt-3" onClick={() => setNuevo(true)}>NUEVO CLIENTE</Boton>
            </>
          )}

          {cliente && (
            <>
              <p className="mb-2 mt-5 text-lg font-bold">¿Deja algo a cuenta ahora? (opcional)</p>
              <div className="grid grid-cols-4 gap-2">
                {(Object.keys(METODOS) as Metodo[]).map((m) => (
                  <button key={m} onClick={() => setMetodo(m)} aria-pressed={metodo === m}
                    className={`min-h-[60px] rounded-xl border-3 font-display text-lg font-semibold ${metodo === m ? METODOS[m].clase + ' ' + METODOS[m].borde : 'border-linea'}`}>{METODOS[m].nombre}</button>
                ))}
              </div>
              <Visor tam="md" className="my-3" texto={`S/ ${inicial || '0'}`} />
              <TecladoNumerico valor={inicial} alCambiar={setInicial} alEnter={fiar} />
            </>
          )}
        </div>

        <div className="flex flex-col">
          <div className="rounded-3xl border-3 border-tinta p-4 text-xl">
            <Fila k="Total de la compra" v={soles(deCent(totalCent))} />
            <Fila k="Paga ahora" v={soles(deCent(inicialCent))} />
            <div className="mt-2 flex items-end justify-between">
              <span className="font-bold">Queda debiendo</span>
              <span className="num font-display text-4xl font-bold text-fiado-texto">{soles(deCent(Math.max(debeCent, 0)))}</span>
            </div>
          </div>
          {cliente && (
            <div className={`mt-4 rounded-2xl border-3 p-4 text-xl ${pasaLimite ? 'border-peligro bg-peligro-claro' : 'border-fiado bg-fiado-claro'}`}>
              Su deuda pasará a <b className="num">{soles(deCent(deudaNueva))}</b>.
              {pasaLimite && <p className="mt-1 font-bold text-peligro">Pasa su límite de {soles(cliente.limiteCredito)}.{num(cliente.limiteCredito) === 0 && ' Pide al administrador que le ponga un límite.'}</p>}
            </div>
          )}
          {debeCent <= 0 && inicialCent > 0 && <p className="mt-3 text-lg font-bold text-peligro">Si paga todo, usa COBRAR en lugar de FIAR.</p>}
          <Boton color="fiado" tamano="xl" icono={NotebookPen} ancho className="mt-4" disabled={!valido} cargando={cargando} onClick={fiar}>FIAR</Boton>
        </div>
      </div>
    </Modal>
  );
}

export function ModalNuevoCliente({ esAdmin, alCerrar, alCrear }: { esAdmin: boolean; alCerrar: () => void; alCrear: (c: any) => void }) {
  const aviso = useAviso();
  const [f, setF] = useState({ nombre: '', telefono: '', tipoDocumento: 'SIN_DOCUMENTO', numeroDocumento: '', limiteCredito: '' });
  const [cargando, setCargando] = useState(false);
  const crear = async (e: FormEvent) => {
    e.preventDefault();
    setCargando(true);
    try {
      const c = await api('/clientes', {
        method: 'POST',
        body: {
          nombre: f.nombre, telefono: f.telefono || undefined,
          ...(f.tipoDocumento !== 'SIN_DOCUMENTO' && f.numeroDocumento ? { tipoDocumento: f.tipoDocumento, numeroDocumento: f.numeroDocumento } : {}),
          ...(esAdmin ? { limiteCredito: num(f.limiteCredito) } : {}),
        },
      });
      aviso(`${c.nombre} registrado.`, 'exito');
      alCrear(c);
    } catch (err: any) { aviso(err.message, 'error'); } finally { setCargando(false); }
  };
  return (
    <Modal titulo="Nuevo cliente" alCerrar={alCerrar} ancho="max-w-lg">
      <form onSubmit={crear} className="space-y-4">
        <Campo etiqueta="Nombre" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} required autoFocus />
        <Campo etiqueta="Celular (opcional)" inputMode="tel" value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} />
        <Opciones valor={f.tipoDocumento} alCambiar={(t) => setF({ ...f, tipoDocumento: t })} opciones={[{ valor: 'SIN_DOCUMENTO', texto: 'Sin documento' }, { valor: 'DNI', texto: 'DNI' }, { valor: 'RUC', texto: 'RUC' }]} />
        {f.tipoDocumento !== 'SIN_DOCUMENTO' && <Campo etiqueta={`Número de ${f.tipoDocumento}`} inputMode="numeric" value={f.numeroDocumento} onChange={(e) => setF({ ...f, numeroDocumento: e.target.value.replace(/\D/g, '') })} />}
        {esAdmin ? (
          <Campo etiqueta="¿Hasta cuánto le puedes fiar? (S/)" inputMode="decimal" value={f.limiteCredito} onChange={(e) => setF({ ...f, limiteCredito: e.target.value })} />
        ) : <p className="rounded-xl bg-fiado-claro p-3 text-lg text-fiado-texto">El administrador debe ponerle un límite para poder fiarle.</p>}
        <Boton type="submit" color="cobrar" tamano="lg" ancho cargando={cargando}>GUARDAR CLIENTE</Boton>
      </form>
    </Modal>
  );
}

// ======================================================== Venta terminada (con celebración)
const CONFETI = ['#FFD23F', '#FF4F9A', '#2FB5F5', '#7CC627', '#8E5CF7', '#FF8A34', '#22C7B8'];

function ModalExito({ venta, alCerrar }: { venta: any; alCerrar: () => void }) {
  const aviso = useAviso();
  const [anulando, setAnulando] = useState(false);
  const vuelto = num(venta.vuelto);
  if (anulando) {
    return (
      <Modal titulo={`Anular ${comprobante(venta.serie, venta.numero)}`} alCerrar={alCerrar} ancho="max-w-lg">
        <FormAnular ventaId={venta.id} alAnular={alCerrar} alCancelar={() => setAnulando(false)} />
      </Modal>
    );
  }
  return (
    <Modal titulo={venta.esFiado ? 'Fiado anotado' : 'Venta cobrada'} alCerrar={alCerrar} ancho="max-w-lg">
      <div className="relative">
        {!venta.esFiado && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-4 h-0 overflow-visible">
            {Array.from({ length: 22 }, (_, i) => (
              <span key={i} className="absolute top-0 h-3 w-2 animate-caer rounded-sm"
                style={{ left: `${(i * 47) % 100}%`, background: CONFETI[i % CONFETI.length], animationDelay: `${(i % 7) * 70}ms` }} />
            ))}
          </div>
        )}
        {venta.esFiado ? (
          <div className="rounded-3xl border-3 border-fiado bg-fiado-claro p-6 text-center">
            <p className="font-display text-2xl font-semibold">{venta._cliente} queda debiendo</p>
            <p className="num font-display text-5xl font-bold text-fiado-texto">{soles(venta.saldoPendiente)}</p>
            <p className="mt-2 text-lg">Su deuda total ahora es {soles(deCent(venta._deudaNueva))}</p>
          </div>
        ) : (
          <div className="rounded-3xl border-3 border-cobrar bg-cobrar-claro p-6 text-center text-cobrar">
            <PartyPopper size={44} className="mx-auto" />
            <p className="font-display text-2xl font-semibold">{vuelto > 0 ? 'Entrega de vuelto' : 'Pagó exacto'}</p>
            {vuelto > 0 && <p className="num font-display text-7xl font-bold">{soles(vuelto)}</p>}
          </div>
        )}
      </div>
      <p className="mt-3 text-center text-lg text-suave">{venta.tipoComprobante === 'BOLETA' ? 'Boleta' : 'Ticket'} {comprobante(venta.serie, venta.numero)}</p>
      <div className="mt-5 grid gap-3">
        <Boton tamano="lg" icono={Printer} onClick={() => abrirPdf(`/ventas/${venta.id}/comprobante`).catch((e) => aviso(e.message, 'error'))}>IMPRIMIR {venta.tipoComprobante === 'BOLETA' ? 'BOLETA' : 'TICKET'}</Boton>
        <Boton color="cobrar" tamano="xl" icono={ShoppingCart} autoFocus onClick={alCerrar}>NUEVA VENTA</Boton>
      </div>
      <p className="mt-2 text-center text-suave">O escanea el primer producto del siguiente cliente.</p>
      <button onClick={() => setAnulando(true)} className="mx-auto mt-3 flex min-h-[48px] items-center gap-2 rounded-xl px-3 font-semibold text-peligro underline-offset-4 hover:underline">
        <Ban size={20} /> Me equivoqué: anular esta venta
      </button>
    </Modal>
  );
}

const Fila = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between py-1"><span>{k}</span><span className="num font-bold">{v}</span></div>;
