import { HandCoins, Pencil, Search, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Boton, Campo, Cargando, ErrorCarga, Modal, Paginador, TecladoNumerico, Titulo, useAviso, useDatos, Vacio, Visor } from '../components/ui';
import { api } from '../lib/api';
import { useAuth, useCaja } from '../lib/contexto';
import { aCent, comprobante, deCent, fecha, fechaHora, METODOS, Metodo, num, soles } from '../lib/formato';
import { ModalNuevoCliente } from './Vender';

export default function Fiado() {
  const { esAdmin } = useAuth();
  const [q, setQ] = useState('');
  const [pagina, setPagina] = useState(1);
  const [nuevo, setNuevo] = useState(false);
  const [elegido, setElegido] = useState<string | null>(null);
  const clientes = useDatos(() => api(`/clientes?limite=20&pagina=${pagina}&q=${encodeURIComponent(q)}`), [q, pagina]);

  return (
    <div className="mx-auto max-w-5xl">
      <Titulo acciones={<Boton color="cobrar" tamano="lg" icono={UserPlus} onClick={() => setNuevo(true)}>NUEVO CLIENTE</Boton>}>Fiado y clientes</Titulo>
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-suave" size={28} />
        <input value={q} onChange={(e) => { setQ(e.target.value); setPagina(1); }} placeholder="Busca por nombre o DNI" aria-label="Buscar cliente"
          className="w-full min-h-[64px] rounded-2xl border-3 border-linea bg-papel pl-14 pr-4 text-xl outline-none focus:border-fiado" />
      </div>
      {clientes.cargando && !clientes.datos ? <Cargando /> : clientes.error ? <ErrorCarga mensaje={clientes.error} reintentar={clientes.recargar} /> : clientes.datos.datos.length === 0 ? (
        <Vacio texto="Aún no hay clientes registrados." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {clientes.datos.datos.map((c: any) => {
            const debe = num(c.saldoDeuda) > 0;
            return (
              <button key={c.id} onClick={() => setElegido(c.id)} className={`flex min-h-[88px] items-center justify-between gap-3 rounded-2xl border-3 p-4 text-left ${debe ? 'border-fiado bg-fiado-claro' : 'border-linea bg-papel'} hover:border-tinta`}>
                <span>
                  <span className="block text-xl font-bold">{c.nombre}</span>
                  <span className="text-suave">{c.telefono ?? 'Sin celular'}{c.numeroDocumento ? `, ${c.tipoDocumento} ${c.numeroDocumento}` : ''}</span>
                </span>
                <span className="text-right">
                  <span className={`num block text-2xl font-bold ${debe ? 'text-fiado-texto' : 'text-suave'}`}>{debe ? soles(c.saldoDeuda) : 'Sin deuda'}</span>
                  <span className="text-suave">límite {soles(c.limiteCredito)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {clientes.datos && <Paginador pagina={pagina} total={clientes.datos.total} limite={20} alCambiar={setPagina} />}
      {nuevo && <ModalNuevoCliente esAdmin={esAdmin} alCerrar={() => setNuevo(false)} alCrear={() => { setNuevo(false); clientes.recargar(); }} />}
      {elegido && <EstadoCuenta id={elegido} alCerrar={() => { setElegido(null); clientes.recargar(); }} />}
    </div>
  );
}

function EstadoCuenta({ id, alCerrar }: { id: string; alCerrar: () => void }) {
  const { esAdmin } = useAuth();
  const estado = useDatos(() => api(`/clientes/${id}/estado-cuenta`), [id]);
  const [abonando, setAbonando] = useState(false);
  const [editando, setEditando] = useState(false);
  const d = estado.datos;
  return (
    <Modal titulo={d?.cliente.nombre ?? 'Cliente'} alCerrar={alCerrar} ancho="max-w-3xl">
      {estado.cargando && !d ? <Cargando /> : estado.error ? <ErrorCarga mensaje={estado.error} /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-3xl border-3 border-fiado bg-fiado-claro p-5">
              <p className="text-lg">Debe en total</p>
              <p className="num text-5xl font-bold text-fiado-texto">{soles(d.deudaTotal)}</p>
            </div>
            <div className="rounded-3xl border-3 border-linea p-5">
              <p className="text-lg">Todavía le puedes fiar</p>
              <p className="num text-3xl font-bold">{soles(Math.max(0, num(d.disponible)))}</p>
              <p className="text-suave">de un límite de {soles(d.cliente.limiteCredito)}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Boton color="cobrar" tamano="lg" icono={HandCoins} disabled={num(d.deudaTotal) <= 0} onClick={() => setAbonando(true)}>RECIBIR PAGO</Boton>
            {esAdmin && <Boton tamano="lg" icono={Pencil} onClick={() => setEditando(true)}>Cambiar límite</Boton>}
          </div>

          <h3 className="mb-2 mt-6 text-xl font-bold">Compras que aún debe</h3>
          {d.ventasPendientes.length === 0 ? <p className="text-lg text-suave">No tiene compras pendientes.</p> : (
            <ul className="space-y-2">
              {d.ventasPendientes.map((v: any) => (
                <li key={v.id} className="flex justify-between rounded-xl border-3 border-linea p-3 text-lg">
                  <span>{fecha(v.fecha)}, {comprobante(v.serie, v.numero)}<br /><span className="text-suave">compra de {soles(v.total)}, pagó {soles(num(v.total) - num(v.saldoPendiente))}</span></span>
                  <span className="num text-xl font-bold text-fiado-texto">{soles(v.saldoPendiente)}</span>
                </li>
              ))}
            </ul>
          )}

          <h3 className="mb-2 mt-6 text-xl font-bold">Historial</h3>
          <ul className="divide-y-2 divide-linea rounded-xl border-3 border-linea">
            {d.movimientos.map((m: any) => {
              const esCargo = m.tipo === 'CARGO';
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 p-3 text-lg">
                  <span>
                    <b>{esCargo ? 'Fió' : m.tipo === 'ABONO' ? 'Pagó' : 'Se anuló una compra'}</b> {m.venta && <span className="text-suave">({comprobante(m.venta.serie, m.venta.numero)})</span>}
                    <br /><span className="text-suave">{fechaHora(m.creadoEn)}, atendió {m.usuario.nombre}</span>
                  </span>
                  <span className="text-right">
                    <span className={`num block text-xl font-bold ${esCargo ? 'text-fiado-texto' : 'text-cobrar'}`}>{esCargo ? '+' : '−'}{soles(m.monto)}</span>
                    <span className="num text-suave">quedó {soles(m.saldoResultante)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          {abonando && <ModalAbono cliente={d.cliente} deuda={d.deudaTotal} alCerrar={() => setAbonando(false)} alTerminar={() => { setAbonando(false); estado.recargar(); }} />}
          {editando && <ModalLimite cliente={d.cliente} alCerrar={() => setEditando(false)} alTerminar={() => { setEditando(false); estado.recargar(); }} />}
        </>
      )}
    </Modal>
  );
}

function ModalAbono({ cliente, deuda, alCerrar, alTerminar }: { cliente: any; deuda: string; alCerrar: () => void; alTerminar: () => void }) {
  const aviso = useAviso();
  const { caja, recargarCaja } = useCaja();
  const [monto, setMonto] = useState('');
  const [metodo, setMetodo] = useState<Metodo>('EFECTIVO');
  const [cargando, setCargando] = useState(false);
  const pasa = aCent(monto) > aCent(deuda);
  const guardar = async () => {
    if (cargando) return;
    setCargando(true);
    try {
      const r = await api(`/clientes/${cliente.id}/abonos`, { method: 'POST', body: { monto: deCent(aCent(monto)), metodoPago: metodo } });
      aviso(`Pago recibido. ${cliente.nombre} aún debe ${soles(r.saldoRestante)}.`, 'exito');
      recargarCaja(); alTerminar();
    } catch (e: any) { aviso(e.message, 'error'); } finally { setCargando(false); }
  };
  return (
    <Modal titulo={`Recibir pago de ${cliente.nombre}`} alCerrar={alCerrar} ancho="max-w-md">
      {!caja?.abierta && <p className="mb-3 rounded-xl border-3 border-fiado bg-fiado-claro p-3 text-lg font-bold text-fiado-texto">Primero abre tu caja para recibir pagos.</p>}
      <p className="text-lg">Debe {soles(deuda)}</p>
      <div className="my-3 grid grid-cols-4 gap-2">
        {(Object.keys(METODOS) as Metodo[]).map((m) => (
          <button key={m} onClick={() => setMetodo(m)} aria-pressed={metodo === m}
            className={`min-h-[60px] rounded-xl border-3 text-lg font-bold ${metodo === m ? METODOS[m].clase + ' ' + METODOS[m].borde : 'border-linea'}`}>{METODOS[m].nombre}</button>
        ))}
      </div>
      <Boton ancho className="mb-3" onClick={() => setMonto(String(num(deuda)))}>Paga todo: {soles(deuda)}</Boton>
      <Visor className="mb-3" texto={`S/ ${monto || '0'}`} />
      <TecladoNumerico valor={monto} alCambiar={setMonto} alEnter={() => caja?.abierta && aCent(monto) > 0 && !pasa && guardar()} />
      {pasa && <p className="mt-2 text-lg font-bold text-peligro">Es más de lo que debe.</p>}
      <Boton color="cobrar" tamano="xl" ancho className="mt-4" disabled={!caja?.abierta || aCent(monto) <= 0 || pasa} cargando={cargando} onClick={guardar}>RECIBIR PAGO</Boton>
    </Modal>
  );
}

function ModalLimite({ cliente, alCerrar, alTerminar }: { cliente: any; alCerrar: () => void; alTerminar: () => void }) {
  const aviso = useAviso();
  const [limite, setLimite] = useState(String(num(cliente.limiteCredito)));
  const [telefono, setTelefono] = useState(cliente.telefono ?? '');
  const guardar = async () => {
    try {
      await api(`/clientes/${cliente.id}`, { method: 'PATCH', body: { limiteCredito: num(limite), telefono: telefono || undefined } });
      aviso('Datos guardados.', 'exito'); alTerminar();
    } catch (e: any) { aviso(e.message, 'error'); }
  };
  return (
    <Modal titulo="Límite de fiado" alCerrar={alCerrar} ancho="max-w-md">
      <div className="space-y-4">
        <Campo etiqueta="¿Hasta cuánto le puedes fiar? (S/)" inputMode="decimal" value={limite} onChange={(e) => setLimite(e.target.value)} />
        <Campo etiqueta="Celular" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        <Boton color="cobrar" tamano="lg" ancho onClick={guardar}>GUARDAR</Boton>
      </div>
    </Modal>
  );
}
