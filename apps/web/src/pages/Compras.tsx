import { Plus, Save, Search, Trash2, Truck } from 'lucide-react';
import { useRef, useState } from 'react';
import { BotonCamara, buscarPorCodigo, ModalCodigoNuevo, useEscaneo } from '../components/Escaner';
import { IconoCategoria } from '../lib/categorias';
import { Boton, Campo, Cargando, Modal, Selector, Titulo, useAviso, useDatos } from '../components/ui';
import { api } from '../lib/api';
import { fecha, num, soles } from '../lib/formato';

interface Item { producto: any; cantidad: string; costo: string; vence: string }

export default function Compras() {
  const aviso = useAviso();
  const proveedores = useDatos(() => api('/proveedores'), []);
  const compras = useDatos(() => api('/compras?limite=10'), []);
  const [proveedorId, setProveedorId] = useState('');
  const [documento, setDocumento] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [nuevoProv, setNuevoProv] = useState(false);
  const [cargando, setCargando] = useState(false);
  const total = items.reduce((a, i) => a + num(i.cantidad) * num(i.costo), 0);
  const [codigoNuevo, setCodigoNuevo] = useState<string | null>(null);
  const cantidades = useRef<Record<string, HTMLInputElement | null>>({});

  /** Agrega el producto a la compra (o suma 1 si ya está) y deja el cursor en su cantidad. */
  const agregarItem = (p: any) => {
    setItems((xs) => {
      const i = xs.findIndex((x) => x.producto.id === p.id);
      if (i >= 0) return xs.map((x, j) => (j === i ? { ...x, cantidad: String(num(x.cantidad) + 1) } : x));
      return [...xs, { producto: p, cantidad: '1', costo: String(num(p.precioCompra)), vence: '' }];
    });
    setTimeout(() => { const el = cantidades.current[p.id]; el?.focus(); el?.select(); }, 50);
  };
  useEscaneo(async (codigo) => {
    if (buscando || nuevoProv || codigoNuevo) return;
    try {
      const p = await buscarPorCodigo(codigo);
      if (p) agregarItem(p); else setCodigoNuevo(codigo);
    } catch (e: any) { aviso(e.message, 'error'); }
  });
  const cambiar = (i: number, k: keyof Item, v: string) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const guardar = async () => {
    setCargando(true);
    try {
      await api('/compras', {
        method: 'POST',
        body: {
          proveedorId, numeroDocumento: documento || undefined,
          items: items.map((i) => ({ productoId: i.producto.id, cantidad: num(i.cantidad), costoUnitario: num(i.costo), fechaVencimiento: i.vence || undefined })),
        },
      });
      aviso('Compra guardada. El stock ya está actualizado.', 'exito');
      setItems([]); setDocumento(''); compras.recargar();
    } catch (e: any) { aviso(e.message, 'error'); } finally { setCargando(false); }
  };
  const valido = proveedorId && items.length > 0 && items.every((i) => num(i.cantidad) > 0 && i.costo !== '');

  return (
    <div className="mx-auto max-w-5xl">
      <Titulo>Registrar compra al proveedor</Titulo>
      <div className="rounded-3xl border-3 border-linea bg-papel p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Selector etiqueta="Proveedor" value={proveedorId} onChange={(e) => setProveedorId(e.target.value)}>
            <option value="">Elige el proveedor</option>
            {proveedores.datos?.map((p: any) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </Selector>
          <Campo etiqueta="N° de factura o guía (opcional)" value={documento} onChange={(e) => setDocumento(e.target.value)} />
          <Boton icono={Plus} onClick={() => setNuevoProv(true)}>Nuevo proveedor</Boton>
        </div>

        <ul className="mt-5 space-y-3">
          {items.map((it, i) => (
            <li key={i} className="rounded-2xl border-3 border-linea p-3">
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="flex items-center gap-3"><IconoCategoria nombre={it.producto.categoria?.nombre} tam="sm" /><b className="text-xl">{it.producto.nombre}</b></span>
                <button aria-label="Quitar" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} className="flex h-[56px] w-[56px] items-center justify-center rounded-xl text-peligro hover:bg-peligro-claro"><Trash2 size={26} /></button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Campo etiqueta={`Cantidad (${it.producto.esPorPeso ? it.producto.unidad.toLowerCase() : 'unidades'})`} inputMode="decimal" value={it.cantidad} onChange={(e) => cambiar(i, 'cantidad', e.target.value)}
                  ref={(el) => { cantidades.current[it.producto.id] = el; }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} />
                <Campo etiqueta="Costo de cada uno (S/)" inputMode="decimal" value={it.costo} onChange={(e) => cambiar(i, 'costo', e.target.value)} />
                <Campo etiqueta="Vence (opcional)" type="date" value={it.vence} onChange={(e) => cambiar(i, 'vence', e.target.value)} />
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex gap-3">
          <Boton icono={Search} tamano="lg" className="flex-1" onClick={() => setBuscando(true)}>AGREGAR PRODUCTO</Boton>
          <BotonCamara alLeer={(c) => buscarPorCodigo(c).then((p) => (p ? agregarItem(p) : setCodigoNuevo(c)))} />
        </div>
        <p className="mt-2 text-suave">Con lector de códigos: pasa cada producto y escribe la cantidad.</p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t-3 border-linea pt-4">
          <p className="text-2xl">Total: <b className="num">{soles(total)}</b></p>
          <Boton color="cobrar" tamano="xl" icono={Save} disabled={!valido} cargando={cargando} onClick={guardar}>GUARDAR COMPRA</Boton>
        </div>
      </div>

      <h2 className="mb-3 mt-8 flex items-center gap-2 text-2xl font-bold"><Truck size={28} /> Últimas compras</h2>
      {compras.cargando ? <Cargando /> : (
        <ul className="space-y-2">
          {compras.datos?.datos.map((c: any) => (
            <li key={c.id} className="flex justify-between rounded-2xl border-3 border-linea bg-papel p-4 text-lg">
              <span><b>{c.proveedor.nombre}</b><br /><span className="text-suave">{fecha(c.fecha)}{c.numeroDocumento && `, ${c.numeroDocumento}`}</span></span>
              <span className="num text-xl font-bold">{soles(c.total)}</span>
            </li>
          ))}
        </ul>
      )}
      {buscando && <BuscarProducto alCerrar={() => setBuscando(false)} alElegir={(p) => { agregarItem(p); setBuscando(false); }} />}
      {codigoNuevo && <ModalCodigoNuevo codigo={codigoNuevo} alCerrar={() => setCodigoNuevo(null)} alResolver={(p) => { setCodigoNuevo(null); agregarItem(p); }} />}
      {nuevoProv && <NuevoProveedor alCerrar={() => setNuevoProv(false)} alCrear={(p) => { setNuevoProv(false); proveedores.recargar(); setProveedorId(p.id); }} />}
    </div>
  );
}

function BuscarProducto({ alCerrar, alElegir }: { alCerrar: () => void; alElegir: (p: any) => void }) {
  const [q, setQ] = useState('');
  const r = useDatos(() => api(`/productos?limite=12&q=${encodeURIComponent(q)}`), [q]);
  return (
    <Modal titulo="Elige el producto" alCerrar={alCerrar}>
      <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Nombre o código" aria-label="Buscar producto"
        className="mb-3 w-full min-h-[64px] rounded-xl border-3 border-linea px-4 text-xl outline-none focus:border-cobrar" />
      {r.cargando && !r.datos ? <Cargando /> : (
        <div className="space-y-2">
          {r.datos?.datos.map((p: any) => (
            <button key={p.id} onClick={() => alElegir(p)} className="flex min-h-[64px] w-full items-center justify-between rounded-xl border-3 border-linea px-4 text-left text-xl hover:border-tinta">
              <b>{p.nombre}</b><span className="num text-suave">hay {num(p.stockActual)}</span>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}

function NuevoProveedor({ alCerrar, alCrear }: { alCerrar: () => void; alCrear: (p: any) => void }) {
  const aviso = useAviso();
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const crear = async () => {
    try { alCrear(await api('/proveedores', { method: 'POST', body: { nombre, telefono: telefono || undefined } })); }
    catch (e: any) { aviso(e.message, 'error'); }
  };
  return (
    <Modal titulo="Nuevo proveedor" alCerrar={alCerrar} ancho="max-w-md">
      <div className="space-y-4">
        <Campo etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
        <Campo etiqueta="Teléfono (opcional)" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        <Boton color="cobrar" tamano="lg" ancho disabled={!nombre.trim()} onClick={crear}>GUARDAR PROVEEDOR</Boton>
      </div>
    </Modal>
  );
}
