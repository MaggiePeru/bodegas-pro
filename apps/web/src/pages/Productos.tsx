import { CalendarClock, EyeOff, PackagePlus, Pencil, RotateCcw, Scale, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BotonCamara, buscarPorCodigo, ModalCodigoNuevo, useEscaneo } from '../components/Escaner';
import { IconoCategoria } from '../lib/categorias';
import { ModalNuevoProducto } from '../components/ModalNuevoProducto';
import { Boton, Campo, Cargando, ErrorCarga, Modal, Opciones, Paginador, Titulo, useAviso, useDatos, Vacio } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/contexto';
import { cantidad, fechaHora, fechaSimple, num, soles } from '../lib/formato';

export default function Productos() {
  const { esAdmin } = useAuth();
  const [q, setQ] = useState('');
  const [pagina, setPagina] = useState(1);
  const [filtro, setFiltro] = useState<'todos' | 'bajo' | 'inactivos'>('todos');
  const [nuevo, setNuevo] = useState(false);
  const [editar, setEditar] = useState<any>(null);
  const [movimientos, setMovimientos] = useState<any>(null);
  const productos = useDatos(
    () => api(`/productos?limite=20&pagina=${pagina}&q=${encodeURIComponent(q)}${filtro === 'bajo' ? '&soloStockBajo=true' : ''}${filtro === 'inactivos' ? '&incluirInactivos=true' : ''}`),
    [q, pagina, filtro],
  );
  const lista = (productos.datos?.datos ?? []).filter((p: any) => filtro !== 'inactivos' || !p.activo);
  const [codigoNuevo, setCodigoNuevo] = useState<string | null>(null);
  const aviso = useAviso();

  /** Escanear en Productos: muestra ese producto, o permite registrarlo / asignarle el código. */
  const alEscanear = async (codigo: string) => {
    if (nuevo || editar || movimientos || codigoNuevo) return;
    try {
      const p = await buscarPorCodigo(codigo);
      setFiltro('todos'); setPagina(1);
      if (p) { setQ(codigo); if (esAdmin) setEditar(p); }
      else if (esAdmin) setCodigoNuevo(codigo);
      else aviso(`El código ${codigo} no está registrado. Pídeselo al administrador.`, 'error');
    } catch (e: any) { aviso(e.message, 'error'); }
  };
  useEscaneo(alEscanear);

  return (
    <div className="mx-auto max-w-6xl">
      <Titulo acciones={esAdmin && <Boton color="cobrar" tamano="lg" icono={PackagePlus} onClick={() => setNuevo(true)}>NUEVO PRODUCTO</Boton>}>Productos</Titulo>
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-[260px] flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-suave" size={28} />
          <input value={q} onChange={(e) => { setQ(e.target.value); setPagina(1); }} placeholder="Busca por nombre o código" aria-label="Buscar producto"
            className="w-full min-h-[64px] rounded-2xl border-3 border-linea bg-papel pl-14 pr-4 text-xl outline-none focus:border-cobrar" />
        </div>
        <BotonCamara alLeer={alEscanear} />
        <Opciones valor={filtro} alCambiar={(f) => { setFiltro(f); setPagina(1); }} opciones={[
          { valor: 'todos', texto: 'Todos' }, { valor: 'bajo', texto: 'Se están acabando' }, ...(esAdmin ? [{ valor: 'inactivos' as const, texto: 'Desactivados' }] : []),
        ]} />
      </div>

      {productos.cargando && !productos.datos ? <Cargando /> : productos.error ? <ErrorCarga mensaje={productos.error} reintentar={productos.recargar} /> : lista.length === 0 ? (
        <Vacio texto={filtro === 'bajo' ? 'Ningún producto se está acabando.' : 'No hay productos con ese nombre.'} />
      ) : (
        <ul className="space-y-2">
          {lista.map((p: any) => {
            const bajo = num(p.stockActual) <= num(p.stockMinimo);
            return (
              <li key={p.id} className={`flex flex-wrap items-center gap-3 rounded-2xl border-3 p-4 ${!p.activo ? 'border-linea bg-fondo opacity-70' : bajo ? 'border-fiado bg-fiado-claro' : 'border-transparent bg-papel shadow-[0_3px_0_#D3DDF0]'}`}>
                <IconoCategoria nombre={p.categoria?.nombre} />
                <div className="min-w-[200px] flex-1">
                  <p className="flex items-center gap-2 text-xl font-bold">{p.esPorPeso && <Scale size={22} aria-label="Al peso" />}{p.nombre}</p>
                  <p className="text-suave">{p.categoria?.nombre}, código {p.codigo}{!p.activo && ', DESACTIVADO'}</p>
                </div>
                <div className="text-right">
                  <p className="num text-2xl font-bold">{soles(p.precioVenta)}{p.esPorPeso && <span className="text-lg">/{p.unidad.toLowerCase()}</span>}</p>
                  {esAdmin && <p className="num text-suave">costo {soles(p.precioCompra)}</p>}
                </div>
                <div className="w-40 text-right">
                  <p className={`num text-xl font-bold ${bajo ? 'text-fiado-texto' : ''}`}>{cantidad(p.stockActual, p.unidad)}</p>
                  <p className="text-suave">mínimo {num(p.stockMinimo)}</p>
                </div>
                {esAdmin && (
                  <div className="flex gap-2">
                    <Boton icono={CalendarClock} onClick={() => setMovimientos(p)}>Movimientos y vencimientos</Boton>
                    <Boton icono={Pencil} aria-label={`Editar ${p.nombre}`} onClick={() => setEditar(p)}>Editar</Boton>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {productos.datos && <Paginador pagina={pagina} total={productos.datos.total} limite={20} alCambiar={setPagina} />}
      {nuevo && <ModalNuevoProducto alCerrar={() => setNuevo(false)} alGuardar={() => { setNuevo(false); productos.recargar(); }} />}
      {codigoNuevo && <ModalCodigoNuevo codigo={codigoNuevo} alCerrar={() => setCodigoNuevo(null)} alResolver={(p) => { setCodigoNuevo(null); setQ(p.codigo); productos.recargar(); }} />}
      {editar && <ModalEditar producto={editar} alCerrar={() => setEditar(null)} alGuardar={() => { setEditar(null); productos.recargar(); }} />}
      {movimientos && <ModalMovimientos producto={movimientos} alCerrar={() => { setMovimientos(null); productos.recargar(); }} />}
    </div>
  );
}

// ---------------------------------------------------------------- Editar precios
function ModalEditar({ producto, alCerrar, alGuardar }: { producto: any; alCerrar: () => void; alGuardar: () => void }) {
  const aviso = useAviso();
  const [f, setF] = useState({ codigo: producto.codigo, nombre: producto.nombre, precioCompra: String(num(producto.precioCompra)), precioVenta: String(num(producto.precioVenta)), stockMinimo: String(num(producto.stockMinimo)) });
  const historial = useDatos(() => api(`/productos/${producto.id}/historial-precios`), [producto.id]);
  const guardar = async () => {
    try {
      await api(`/productos/${producto.id}`, { method: 'PATCH', body: { codigo: f.codigo.trim(), nombre: f.nombre, precioCompra: num(f.precioCompra), precioVenta: num(f.precioVenta), stockMinimo: num(f.stockMinimo) } });
      aviso('Cambios guardados.', 'exito'); alGuardar();
    } catch (e: any) { aviso(e.message, 'error'); }
  };
  const activar = async () => {
    try {
      if (producto.activo) await api(`/productos/${producto.id}`, { method: 'DELETE' });
      else await api(`/productos/${producto.id}/reactivar`, { method: 'POST' });
      aviso(producto.activo ? 'Producto desactivado. Ya no aparece para vender.' : 'Producto activado de nuevo.', 'exito'); alGuardar();
    } catch (e: any) { aviso(e.message, 'error'); }
  };
  return (
    <Modal titulo={`Editar ${producto.nombre}`} alCerrar={alCerrar}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Campo etiqueta="Nombre" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
          <Campo etiqueta="Código de barras" value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} ayuda="Haz clic aquí y pasa el producto por el lector" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="Te cuesta (S/)" inputMode="decimal" value={f.precioCompra} onChange={(e) => setF({ ...f, precioCompra: e.target.value })} />
          <Campo etiqueta="Lo vendes a (S/)" inputMode="decimal" value={f.precioVenta} onChange={(e) => setF({ ...f, precioVenta: e.target.value })} />
          <Campo etiqueta="Avisar cuando queden" inputMode="decimal" value={f.stockMinimo} onChange={(e) => setF({ ...f, stockMinimo: e.target.value })} />
        </div>
        <Boton color="cobrar" tamano="lg" ancho onClick={guardar}>GUARDAR CAMBIOS</Boton>
        <Boton color={producto.activo ? 'peligro' : 'neutro'} icono={producto.activo ? EyeOff : RotateCcw} ancho onClick={activar}>
          {producto.activo ? 'DESACTIVAR PRODUCTO' : 'ACTIVAR DE NUEVO'}
        </Boton>
        <h3 className="pt-2 text-xl font-bold">Cambios de precio</h3>
        {historial.datos?.length === 0 ? <p className="text-suave">Nunca cambió de precio.</p> : (
          <ul className="divide-y-2 divide-linea text-lg">
            {historial.datos?.map((h: any) => (
              <li key={h.id} className="py-2">{fechaHora(h.creadoEn)}, {h.usuario.nombre}: venta {soles(h.precioVentaAnterior)} a <b>{soles(h.precioVentaNuevo)}</b>, costo {soles(h.precioCompraAnterior)} a <b>{soles(h.precioCompraNuevo)}</b></li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- Movimientos y vencimientos (lotes + kardex + mermas)
const TIPOS: Record<string, string> = { STOCK_INICIAL: 'Stock inicial', COMPRA: 'Compra', VENTA: 'Venta', MERMA: 'Baja', ANULACION_VENTA: 'Venta anulada', AJUSTE: 'Ajuste' };

function ModalMovimientos({ producto, alCerrar }: { producto: any; alCerrar: () => void }) {
  const lotes = useDatos(() => api(`/productos/${producto.id}/lotes`), [producto.id]);
  const kardex = useDatos(() => api(`/kardex?productoId=${producto.id}&limite=30`), [producto.id]);
  const [baja, setBaja] = useState<any>(null);
  return (
    <Modal titulo={producto.nombre} alCerrar={alCerrar} ancho="max-w-4xl">
      <h3 className="mb-2 text-xl font-bold">Lo que hay, por fecha de vencimiento</h3>
      <p className="mb-3 text-suave">Se vende primero lo que vence antes. Lo vencido no se puede vender.</p>
      {lotes.cargando ? <Cargando /> : lotes.datos?.length === 0 ? <p className="text-lg text-suave">No hay stock.</p> : (
        <ul className="space-y-2">
          {lotes.datos?.map((l: any) => (
            <li key={l.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-3 p-3 ${l.vencido ? 'border-peligro bg-peligro-claro' : l.diasParaVencer !== null && l.diasParaVencer <= 15 ? 'border-fiado bg-fiado-claro' : 'border-linea'}`}>
              <span className="text-lg">
                <b className="num text-xl">{cantidad(l.cantidadDisponible, producto.unidad)}</b> a costo {soles(l.costoUnitario)}<br />
                {l.fechaVencimiento ? (l.vencido ? <b className="text-peligro">VENCIÓ el {fechaSimple(l.fechaVencimiento)}</b> : <>Vence el {fechaSimple(l.fechaVencimiento)} ({l.diasParaVencer === 0 ? 'hoy' : l.diasParaVencer === 1 ? 'mañana' : `en ${l.diasParaVencer} días`})</>) : 'No vence'}
              </span>
              <Boton color="peligro" icono={Trash2} onClick={() => setBaja(l)}>DAR DE BAJA</Boton>
            </li>
          ))}
        </ul>
      )}
      <h3 className="mb-2 mt-6 text-xl font-bold">Movimientos</h3>
      {kardex.cargando ? <Cargando /> : (
        <div className="overflow-x-auto rounded-2xl border-3 border-linea">
          <table className="w-full text-left text-lg">
            <thead className="border-b-3 border-linea"><tr>{['Fecha', 'Qué pasó', 'Cantidad', 'Quedó', 'Quién'].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
            <tbody>
              {kardex.datos?.datos.map((k: any) => (
                <tr key={k.id} className="border-b border-linea">
                  <td className="p-2">{fechaHora(k.creadoEn)}</td>
                  <td className="p-2">{TIPOS[k.tipo] ?? k.tipo}{k.nota && <span className="block text-base text-suave">{k.nota}</span>}</td>
                  <td className={`num p-2 font-bold ${num(k.cantidad) < 0 ? 'text-peligro' : 'text-cobrar'}`}>{num(k.cantidad) > 0 ? '+' : ''}{num(k.cantidad)}</td>
                  <td className="num p-2">{num(k.stockResultante)}</td>
                  <td className="p-2">{k.usuario.nombre}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {baja && <ModalBaja lote={baja} producto={producto} alCerrar={() => setBaja(null)} alTerminar={() => { setBaja(null); lotes.recargar(); kardex.recargar(); }} />}
    </Modal>
  );
}

function ModalBaja({ lote, producto, alCerrar, alTerminar }: { lote: any; producto: any; alCerrar: () => void; alTerminar: () => void }) {
  const aviso = useAviso();
  const [motivo, setMotivo] = useState(lote.vencido ? 'VENCIMIENTO' : 'ROTURA');
  const [cant, setCant] = useState(String(num(lote.cantidadDisponible)));
  const [detalle, setDetalle] = useState(lote.vencido ? 'Producto vencido' : '');
  const [cargando, setCargando] = useState(false);
  const guardar = async () => {
    setCargando(true);
    try {
      await api('/mermas', { method: 'POST', body: { loteId: lote.id, cantidad: num(cant), motivo, detalle } });
      aviso('Baja registrada.', 'exito'); alTerminar();
    } catch (e: any) { aviso(e.message, 'error'); } finally { setCargando(false); }
  };
  return (
    <Modal titulo={`Dar de baja: ${producto.nombre}`} alCerrar={alCerrar} ancho="max-w-lg">
      <div className="space-y-4">
        <div>
          <p className="mb-1 text-lg font-bold">¿Qué pasó?</p>
          <Opciones valor={motivo} alCambiar={setMotivo} opciones={[{ valor: 'VENCIMIENTO', texto: 'Se venció' }, { valor: 'ROTURA', texto: 'Se rompió' }, { valor: 'PERDIDA', texto: 'Se perdió' }, { valor: 'OTRO', texto: 'Otro' }]} />
        </div>
        <Campo etiqueta={`Cantidad (hay ${cantidad(lote.cantidadDisponible, producto.unidad)})`} inputMode="decimal" value={cant} onChange={(e) => setCant(e.target.value)} />
        <Campo etiqueta="Cuéntalo en pocas palabras (obligatorio)" value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="Ej: se cayó de la repisa" />
        <Boton color="peligro" tamano="lg" icono={Trash2} ancho disabled={detalle.trim().length < 3 || num(cant) <= 0} cargando={cargando} onClick={guardar}>DAR DE BAJA</Boton>
      </div>
    </Modal>
  );
}
