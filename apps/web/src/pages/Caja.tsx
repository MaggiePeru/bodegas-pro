import { CheckCircle2, DoorClosed, DoorOpen, History } from 'lucide-react';
import { useState } from 'react';
import { Boton, Cargando, Modal, TecladoNumerico, Titulo, useAviso, useDatos, Visor } from '../components/ui';
import { api } from '../lib/api';
import { useAuth, useCaja } from '../lib/contexto';
import { fechaHora, METODOS, Metodo, soles } from '../lib/formato';

export default function Caja() {
  const { caja, recargarCaja } = useCaja();
  const { esAdmin } = useAuth();
  const [cerrando, setCerrando] = useState(false);
  const [resultado, setResultado] = useState<any>(null);
  const historial = useDatos(() => api('/caja/historial?limite=10'), [caja?.abierta]);

  if (!caja) return <Cargando />;
  return (
    <div className="mx-auto max-w-4xl">
      <Titulo>Caja</Titulo>
      {resultado && <ResultadoCierre r={resultado} alCerrar={() => setResultado(null)} />}

      {!caja.abierta ? <AbrirCaja alAbrir={recargarCaja} /> : (
        <>
          <section className="rounded-3xl border-3 border-cobrar bg-papel p-6">
            <p className="text-lg text-suave">Abierta desde {fechaHora(caja.caja!.fechaApertura)} con {soles(caja.caja!.montoInicial)}</p>
            <p className="mt-2 text-lg">Debe haber en el cajón:</p>
            <p className="num whitespace-nowrap font-display text-5xl font-bold text-cobrar sm:text-6xl">{soles(caja.efectivoEsperado)}</p>
            <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
              {(Object.keys(METODOS) as Metodo[]).map((m) => (
                <div key={m} className={`rounded-2xl border-3 p-4 ${METODOS[m].borde} ${METODOS[m].claro}`}>
                  <p className="text-lg font-bold">{METODOS[m].nombre}</p>
                  <p className="num whitespace-nowrap text-xl font-bold sm:text-2xl">{soles(caja.totalesPorMetodo?.[m])}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-lg">{caja.cantidadVentas} {caja.cantidadVentas === 1 ? 'venta' : 'ventas'} por {soles(caja.totalVendido)}. Cobrado en total: {soles(caja.totalRecaudado)}.</p>
          </section>
          <Boton color="peligro" tamano="xl" icono={DoorClosed} ancho className="mt-6" onClick={() => setCerrando(true)}>CERRAR CAJA</Boton>
          {cerrando && <CerrarCaja esperado={caja.efectivoEsperado!} alCerrar={() => setCerrando(false)} alTerminar={(r) => { setCerrando(false); setResultado(r); recargarCaja(); }} />}
        </>
      )}

      <section className="mt-10">
        <h2 className="mb-3 flex items-center gap-2 text-2xl font-bold"><History size={28} /> Cierres anteriores{esAdmin && ' (todos)'}</h2>
        {historial.cargando ? <Cargando /> : (
          <div className="overflow-x-auto rounded-2xl border-3 border-linea bg-papel">
            <table className="w-full text-left text-lg">
              <thead className="border-b-3 border-linea"><tr>{['Cajero', 'Apertura', 'Cierre', 'Esperado', 'Contado', 'Diferencia'].map((h) => <th key={h} className="p-3">{h}</th>)}</tr></thead>
              <tbody>
                {historial.datos?.datos.filter((c: any) => c.estado === 'CERRADA').map((c: any) => {
                  const d = Number(c.diferencia);
                  return (
                    <tr key={c.id} className="border-b border-linea">
                      <td className="p-3">{c.usuario.nombre}</td><td className="p-3">{fechaHora(c.fechaApertura)}</td><td className="p-3">{fechaHora(c.fechaCierre)}</td>
                      <td className="num p-3">{soles(c.efectivoEsperado)}</td><td className="num p-3">{soles(c.efectivoContado)}</td>
                      <td className={`num p-3 font-bold ${d === 0 ? 'text-cobrar' : d > 0 ? 'text-tarjeta' : 'text-peligro'}`}>{d === 0 ? 'Cuadrado' : `${d > 0 ? 'Sobra' : 'Falta'} ${soles(Math.abs(d))}`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function AbrirCaja({ alAbrir }: { alAbrir: () => void }) {
  const [monto, setMonto] = useState('');
  const [cargando, setCargando] = useState(false);
  const aviso = useAviso();
  const abrir = async () => {
    if (cargando) return;
    setCargando(true);
    try {
      await api('/caja/abrir', { method: 'POST', body: { montoInicial: Number(monto || 0) } });
      aviso('Caja abierta. ¡A vender!', 'exito');
      alAbrir();
    } catch (e: any) { aviso(e.message, 'error'); } finally { setCargando(false); }
  };
  return (
    <section className="mx-auto max-w-md rounded-3xl border-3 border-tinta bg-papel p-6">
      <h2 className="text-2xl font-bold">¿Con cuánto sencillo empiezas?</h2>
      <p className="mb-4 text-lg text-suave">Cuenta el efectivo del cajón antes de vender.</p>
      <Visor className="mb-4" texto={`S/ ${monto || '0'}`} />
      <TecladoNumerico valor={monto} alCambiar={setMonto} alEnter={abrir} />
      <Boton color="cobrar" tamano="xl" icono={DoorOpen} ancho className="mt-4" cargando={cargando} onClick={abrir}>ABRIR CAJA</Boton>
    </section>
  );
}

function CerrarCaja({ esperado, alCerrar, alTerminar }: { esperado: string; alCerrar: () => void; alTerminar: (r: any) => void }) {
  const [contado, setContado] = useState('');
  const [cargando, setCargando] = useState(false);
  const aviso = useAviso();
  const cerrar = async () => {
    if (cargando) return;
    setCargando(true);
    try { alTerminar(await api('/caja/cerrar', { method: 'POST', body: { efectivoContado: Number(contado || 0) } })); }
    catch (e: any) { aviso(e.message, 'error'); } finally { setCargando(false); }
  };
  return (
    <Modal titulo="Cerrar caja" alCerrar={alCerrar} ancho="max-w-md">
      <p className="text-xl">Cuenta TODO el efectivo del cajón y escribe cuánto hay.</p>
      <p className="mb-3 text-suave">El sistema espera {soles(esperado)}.</p>
      <Visor className="mb-4" texto={`S/ ${contado || '0'}`} />
      <TecladoNumerico valor={contado} alCambiar={setContado} alEnter={() => contado !== '' && cerrar()} />
      <Boton color="peligro" tamano="xl" icono={DoorClosed} ancho className="mt-4" disabled={contado === ''} cargando={cargando} onClick={cerrar}>CERRAR CAJA</Boton>
    </Modal>
  );
}

function ResultadoCierre({ r, alCerrar }: { r: any; alCerrar: () => void }) {
  const d = Number(r.cuadre.diferencia);
  const estilo = d === 0 ? 'border-cobrar bg-cobrar-claro text-cobrar' : d > 0 ? 'border-tarjeta bg-tarjeta-claro text-tarjeta' : 'border-peligro bg-peligro-claro text-peligro';
  return (
    <Modal titulo="Caja cerrada" alCerrar={alCerrar} ancho="max-w-lg">
      <div className={`rounded-3xl border-3 p-6 text-center ${estilo}`}>
        <CheckCircle2 size={56} className="mx-auto" />
        <p className="mt-2 text-4xl font-bold">{d === 0 ? 'Cuadrado' : d > 0 ? `Sobran ${soles(d)}` : `Faltan ${soles(-d)}`}</p>
      </div>
      <dl className="mt-5 space-y-2 text-xl">
        <Fila k="El sistema esperaba" v={soles(r.cuadre.efectivoEsperado)} />
        <Fila k="Contaste" v={soles(r.cuadre.efectivoContado)} />
        {(Object.keys(METODOS) as Metodo[]).map((m) => <Fila key={m} k={METODOS[m].nombre} v={soles(r.totalesPorMetodo[m])} />)}
      </dl>
      <Boton color="tinta" tamano="lg" ancho className="mt-6" onClick={alCerrar}>Listo</Boton>
    </Modal>
  );
}
const Fila = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between border-b border-linea py-1"><dt>{k}</dt><dd className="num font-bold">{v}</dd></div>;
