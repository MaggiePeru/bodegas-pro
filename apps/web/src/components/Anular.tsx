import { Ban, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api';
import { useAuth, useCaja } from '../lib/contexto';
import { Boton, Campo, useAviso } from './ui';

const MOTIVOS = ['Me equivoqué de producto', 'Cobré de más', 'El cliente devolvió', 'Venta repetida'];

/**
 * Anular una venta por error o emergencia.
 * - El dueño anula directo.
 * - Un vendedor necesita que el dueño escriba su usuario y contraseña ahí mismo (así nadie anula a escondidas).
 * La venta no se borra: queda marcada ANULADA con el motivo, quién la pidió y quién la autorizó.
 */
export function FormAnular({ ventaId, alAnular, alCancelar }: { ventaId: string; alAnular: () => void; alCancelar: () => void }) {
  const { esAdmin } = useAuth();
  const { recargarCaja } = useCaja();
  const aviso = useAviso();
  const [motivo, setMotivo] = useState('');
  const [jefe, setJefe] = useState('');
  const [clave, setClave] = useState('');
  const [cargando, setCargando] = useState(false);
  const listo = motivo.trim().length >= 3 && (esAdmin || (jefe.trim() && clave));

  const anular = async () => {
    setCargando(true);
    try {
      await api(`/ventas/${ventaId}/anular`, {
        method: 'POST',
        body: { motivo: motivo.trim(), ...(esAdmin ? {} : { autorizaUsuario: jefe.trim(), autorizaClave: clave }) },
      });
      aviso('Venta anulada. El dinero salió de la caja y los productos volvieron al stock.', 'exito');
      recargarCaja(); alAnular();
    } catch (e: any) { aviso(e.message, 'error'); setCargando(false); }
  };

  return (
    <div className="rounded-2xl border-3 border-peligro bg-papel p-4 text-left">
      <p className="text-lg font-bold">¿Por qué se anula?</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {MOTIVOS.map((m) => (
          <button key={m} type="button" onClick={() => setMotivo(m)}
            className={`min-h-[48px] rounded-xl border-3 px-3 text-base font-semibold ${motivo === m ? 'border-peligro bg-peligro-claro text-peligro' : 'border-linea hover:bg-fondo'}`}>
            {m}
          </button>
        ))}
      </div>
      <input aria-label="Motivo de la anulación" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="O escribe el motivo"
        className="mt-3 w-full min-h-[60px] rounded-xl border-3 border-linea px-4 text-xl outline-none focus:border-peligro" />

      {!esAdmin && (
        <div className="mt-4 rounded-2xl border-3 border-fiado bg-fiado-claro p-3">
          <p className="flex items-center gap-2 text-lg font-bold text-fiado-texto"><ShieldCheck size={24} /> Autoriza el dueño</p>
          <p className="text-fiado-texto">Pídele que escriba su usuario y contraseña.</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Usuario del dueño" value={jefe} onChange={(e) => setJefe(e.target.value)} autoCapitalize="none" autoComplete="off" />
            <Campo etiqueta="Contraseña del dueño" type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="new-password" />
          </div>
        </div>
      )}

      <p className="mt-3 text-suave">Se devolverá el dinero de la caja (o se borra la deuda si fue fiado) y los productos volverán al stock.</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Boton onClick={alCancelar}>No anular</Boton>
        <Boton color="peligro" icono={Ban} disabled={!listo} cargando={cargando} onClick={anular}>SÍ, ANULAR</Boton>
      </div>
    </div>
  );
}
