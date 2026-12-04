import { Ban, Printer } from 'lucide-react';
import { useState } from 'react';
import { Boton, Cargando, ErrorCarga, Modal, Paginador, Titulo, useAviso, useDatos, Vacio } from '../components/ui';
import { abrirPdf, api } from '../lib/api';
import { useAuth, useCaja } from '../lib/contexto';
import { cantidad, comprobante, fechaHora, hora, hoyYmd, METODOS, Metodo, soles } from '../lib/formato';

export default function Ventas() {
  const { esAdmin } = useAuth();
  const aviso = useAviso();
  const [dia, setDia] = useState(hoyYmd());
  const [pagina, setPagina] = useState(1);
  const [detalle, setDetalle] = useState<string | null>(null);
  const ventas = useDatos(() => api(`/ventas?limite=20&pagina=${pagina}&desde=${dia}&hasta=${dia}`), [dia, pagina]);

  return (
    <div className="mx-auto max-w-5xl">
      <Titulo acciones={
        <label className="flex items-center gap-2 text-lg font-bold">Día
          <input type="date" value={dia} max={hoyYmd()} onChange={(e) => { setDia(e.target.value); setPagina(1); }} className="min-h-[60px] rounded-xl border-3 border-linea bg-papel px-3 text-xl" />
        </label>
      }>Ventas {esAdmin ? 'de todos' : 'que hiciste'}</Titulo>

      {ventas.cargando && !ventas.datos ? <Cargando /> : ventas.error ? <ErrorCarga mensaje={ventas.error} reintentar={ventas.recargar} /> : ventas.datos.datos.length === 0 ? (
        <Vacio texto="No hay ventas este día." />
      ) : (
        <ul className="space-y-2">
          {ventas.datos.datos.map((v: any) => {
            const anulada = v.estado === 'ANULADA';
            return (
              <li key={v.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-3 p-4 ${anulada ? 'border-peligro bg-peligro-claro' : v.esFiado ? 'border-fiado bg-papel' : 'border-linea bg-papel'}`}>
                <button onClick={() => setDetalle(v.id)} className="min-h-[60px] flex-1 text-left">
                  <span className="text-xl font-bold">{hora(v.fecha)}</span>
                  <span className="ml-3 text-lg text-suave">{comprobante(v.serie, v.numero)}{esAdmin && `, ${v.vendedor.nombre}`}</span>
                  <span className="mt-1 flex flex-wrap gap-2">
                    {anulada && <Etiqueta clase="bg-peligro text-white">ANULADA</Etiqueta>}
                    {v.esFiado && <Etiqueta clase="bg-fiado text-fiado-texto">Fiado{v.clienteNombre ? `: ${v.clienteNombre}` : ''}</Etiqueta>}
                    {v.pagos.map((p: any) => <Etiqueta key={p.id} clase={METODOS[p.metodoPago as Metodo].clase}>{METODOS[p.metodoPago as Metodo].nombre} {soles(p.monto)}</Etiqueta>)}
                  </span>
                </button>
                <span className={`num text-2xl font-bold ${anulada ? 'line-through' : ''}`}>{soles(v.total)}</span>
                <Boton icono={Printer} aria-label="Ver ticket" onClick={() => abrirPdf(`/ventas/${v.id}/comprobante`).catch((e) => aviso(e.message, 'error'))}>Ticket</Boton>
              </li>
            );
          })}
        </ul>
      )}
      {ventas.datos && <Paginador pagina={pagina} total={ventas.datos.total} limite={20} alCambiar={setPagina} />}
      {detalle && <DetalleVenta id={detalle} alCerrar={() => setDetalle(null)} alAnular={() => { setDetalle(null); ventas.recargar(); }} />}
    </div>
  );
}

const Etiqueta = ({ clase, children }: { clase: string; children: React.ReactNode }) => <span className={`rounded-lg px-2 py-0.5 text-base font-bold ${clase}`}>{children}</span>;

function DetalleVenta({ id, alCerrar, alAnular }: { id: string; alCerrar: () => void; alAnular: () => void }) {
  const { esAdmin } = useAuth();
  const { recargarCaja } = useCaja();
  const aviso = useAviso();
  const venta = useDatos(() => api(`/ventas/${id}`), [id]);
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [cargando, setCargando] = useState(false);
  const v = venta.datos;

  const anular = async () => {
    setCargando(true);
    try {
      await api(`/ventas/${id}/anular`, { method: 'POST', body: { motivo } });
      aviso('Venta anulada. El dinero y la mercadería se devolvieron.', 'exito');
      recargarCaja(); alAnular();
    } catch (e: any) { aviso(e.message, 'error'); } finally { setCargando(false); }
  };

  return (
    <Modal titulo={v ? `${v.tipoComprobante === 'BOLETA' ? 'Boleta' : 'Ticket'} ${comprobante(v.serie, v.numero)}` : 'Venta'} alCerrar={alCerrar}>
      {!v ? <Cargando /> : (
        <>
          <p className="text-lg text-suave">{fechaHora(v.fecha)}, atendió {v.vendedor.nombre}</p>
          {v.estado === 'ANULADA' && <p className="mt-2 rounded-xl border-3 border-peligro bg-peligro-claro p-3 text-lg"><b>Anulada:</b> {v.motivoAnulacion}</p>}
          <ul className="my-4 divide-y-2 divide-dashed divide-linea">
            {v.detalles.map((d: any) => (
              <li key={d.id} className="flex justify-between py-2 text-lg">
                <span>{d.nombreProducto}<br /><span className="text-suave">{cantidad(d.cantidad, d.unidad)} × {soles(d.precioUnitario)}</span></span>
                <span className="num font-bold">{soles(d.subtotal)}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-1 border-t-3 border-tinta pt-3 text-xl">
            <F k="Total" v={soles(v.total)} b />
            {Number(v.redondeo) !== 0 && <F k="Redondeo" v={soles(v.redondeo)} />}
            {v.pagos.map((p: any) => <F key={p.id} k={METODOS[p.metodoPago as Metodo].nombre} v={soles(p.monto)} />)}
            {Number(v.vuelto) > 0 && <F k="Vuelto" v={soles(v.vuelto)} />}
            {v.esFiado && <F k="Quedó debiendo" v={soles(v.saldoPendiente)} />}
            {esAdmin && v.utilidad !== undefined && <F k="Ganancia" v={soles(v.utilidad)} />}
          </div>
          {esAdmin && v.estado === 'COMPLETADA' && (
            !anulando ? <Boton color="peligro" tamano="lg" icono={Ban} ancho className="mt-6" onClick={() => setAnulando(true)}>ANULAR VENTA</Boton> : (
              <div className="mt-6 rounded-2xl border-3 border-peligro p-4">
                <label className="block text-lg font-bold" htmlFor="motivo">¿Por qué se anula?</label>
                <input id="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus placeholder="Ej: el cliente devolvió el producto"
                  className="mt-2 w-full min-h-[60px] rounded-xl border-3 border-linea px-4 text-xl outline-none focus:border-peligro" />
                <p className="mt-2 text-suave">Se devolverá el dinero de la caja y los productos volverán al stock.</p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Boton onClick={() => setAnulando(false)}>No anular</Boton>
                  <Boton color="peligro" disabled={motivo.trim().length < 3} cargando={cargando} onClick={anular}>SÍ, ANULAR</Boton>
                </div>
              </div>
            )
          )}
        </>
      )}
    </Modal>
  );
}
const F = ({ k, v, b }: { k: string; v: string; b?: boolean }) => <div className={`flex justify-between ${b ? 'text-2xl font-bold' : ''}`}><span>{k}</span><span className="num">{v}</span></div>;
