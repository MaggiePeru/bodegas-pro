import { AlertTriangle, Check, DatabaseBackup, Eraser, PackageCheck, PackageX, X } from 'lucide-react';
import { useState } from 'react';
import { api, ErrorApi } from '../lib/api';
import { useAuth } from '../lib/contexto';
import { fechaHora } from '../lib/formato';
import { TarjetaPractica } from './Practica';
import { Boton, Campo, Modal, useAviso, useDatos } from './ui';

const FRASE = 'EMPEZAR DE CERO';
const SE_BORRA = ['Ventas, tickets y boletas', 'Cajas abiertas y cerradas', 'Fiados y abonos', 'Compras y mermas', 'Movimientos de stock (kardex)', 'Registro "Quién hizo qué"'];
const SE_QUEDA = ['Productos, precios y códigos', 'Categorías y proveedores', 'Usuarios y contraseñas', 'Datos del negocio'];

/** Pestaña de Ajustes: práctica para empleados y "empezar de cero" tras la demostración. */
export function PracticaYDatos() {
  const { practica } = useAuth();
  const estado = useDatos(() => api('/practica/estado'), []);
  const [abierto, setAbierto] = useState(false);

  return (
    <div className="space-y-6">
      {!practica && <TarjetaPractica />}
      {estado.datos?.lista && (
        <p className="-mt-3 px-2 text-suave">
          Práctica creada el {fechaHora(estado.datos.creadaEn)} · {estado.datos.ventas} {estado.datos.ventas === 1 ? 'venta' : 'ventas'} de práctica.
        </p>
      )}

      <section className="rounded-3xl border-3 border-peligro bg-papel p-5">
        <h2 className="flex items-center gap-2 text-2xl font-bold"><Eraser className="text-peligro" size={30} /> Empezar de cero</h2>
        <p className="mt-1 text-lg">Úsalo <b>una vez</b>: después de la demostración o de las pruebas, antes de vender de verdad.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Lista titulo="Se borra" items={SE_BORRA} icono={X} clase="border-peligro bg-peligro-claro text-peligro" />
          <Lista titulo="Se queda" items={SE_QUEDA} icono={Check} clase="border-cobrar bg-cobrar-claro text-cobrar" />
        </div>
        <p className="mt-4 flex items-center gap-2 text-lg text-suave"><DatabaseBackup size={22} /> Antes de borrar se guarda una copia de seguridad.</p>
        {practica
          ? <p className="mt-4 rounded-xl border-3 border-fiado bg-fiado-claro p-3 text-lg font-bold text-fiado-texto">Sal del modo práctica para usar esto.</p>
          : <Boton color="peligro" tamano="lg" icono={Eraser} className="mt-4" onClick={() => setAbierto(true)}>EMPEZAR DE CERO…</Boton>}
      </section>
      {abierto && <ModalEmpezarDeCero alCerrar={() => setAbierto(false)} />}
    </div>
  );
}

function Lista({ titulo, items, icono: Icono, clase }: { titulo: string; items: string[]; icono: typeof X; clase: string }) {
  return (
    <div className={`rounded-2xl border-3 p-4 ${clase}`}>
      <p className="mb-2 text-lg font-bold">{titulo}</p>
      <ul className="space-y-1 text-tinta">
        {items.map((t) => <li key={t} className="flex items-start gap-2 text-lg"><Icono size={22} className="mt-0.5 shrink-0" strokeWidth={3} /> {t}</li>)}
      </ul>
    </div>
  );
}

function ModalEmpezarDeCero({ alCerrar }: { alCerrar: () => void }) {
  const aviso = useAviso();
  const [stock, setStock] = useState<'CERO' | 'MANTENER' | null>(null);
  const [borrarClientes, setBorrarClientes] = useState(true);
  const [frase, setFrase] = useState('');
  const [clave, setClave] = useState('');
  const [sinCopia, setSinCopia] = useState<null | boolean>(null); // null = la copia aún no falló
  const [cargando, setCargando] = useState(false);
  const listo = !!stock && frase.trim().toUpperCase() === FRASE && !!clave && sinCopia !== false;

  const ejecutar = async () => {
    setCargando(true);
    try {
      const r = await api<{ copia: string | null }>('/sistema/empezar-de-cero', {
        method: 'POST', body: { clave, confirmacion: frase, stock, borrarClientes, sinCopia: sinCopia === true },
      });
      aviso(r.copia ? `Listo: la bodega empieza de cero. Copia guardada: ${r.copia}` : 'Listo: la bodega empieza de cero.', 'exito');
      setTimeout(() => window.location.assign('/'), 1200);
    } catch (e: any) {
      if (e instanceof ErrorApi && e.codigo === 'SIN_COPIA') setSinCopia(false);
      aviso(e.message, 'error');
      setCargando(false);
    }
  };

  return (
    <Modal titulo="Empezar de cero" alCerrar={alCerrar}>
      <p className="text-lg font-bold">1. ¿Qué hacemos con el stock?</p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <Opcion activa={stock === 'CERO'} onClick={() => setStock('CERO')} icono={PackageX} titulo="Dejarlo en cero"
          texto="Contaré la mercadería y la registraré en Compras. (Recomendado si cargaste stock de ejemplo.)" />
        <Opcion activa={stock === 'MANTENER'} onClick={() => setStock('MANTENER')} icono={PackageCheck} titulo="Mantener el stock de hoy"
          texto="El stock que hay ahora es el real y queda como stock inicial." />
      </div>

      <label className="mt-5 flex min-h-[60px] cursor-pointer items-center gap-3 rounded-2xl border-3 border-linea px-4 text-lg">
        <input type="checkbox" className="h-7 w-7 accent-[#E3262E]" checked={borrarClientes} onChange={(e) => setBorrarClientes(e.target.checked)} />
        <span><b>Borrar también los clientes de fiado</b><br /><span className="text-suave">Si los dejas, se quedan sin deuda.</span></span>
      </label>

      <p className="mt-5 text-lg font-bold">2. Confirma</p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <Campo etiqueta={`Escribe: ${FRASE}`} value={frase} onChange={(e) => setFrase(e.target.value)} autoComplete="off" autoCapitalize="characters" />
        <Campo etiqueta="Tu contraseña de dueño" type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" />
      </div>

      {sinCopia !== null && (
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border-3 border-fiado bg-fiado-claro p-4 text-lg text-fiado-texto">
          <input type="checkbox" className="mt-1 h-7 w-7 shrink-0" checked={sinCopia} onChange={(e) => setSinCopia(e.target.checked)} />
          <span><b className="flex items-center gap-2"><AlertTriangle size={22} /> No se pudo sacar la copia de seguridad.</b>
            Marca aquí solo si estás seguro de borrar <b>sin copia</b> (no se podrá volver atrás).</span>
        </label>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Boton onClick={alCerrar}>Cancelar</Boton>
        <Boton color="peligro" icono={Eraser} disabled={!listo} cargando={cargando} onClick={ejecutar}>BORRAR Y EMPEZAR</Boton>
      </div>
    </Modal>
  );
}

function Opcion({ activa, onClick, icono: Icono, titulo, texto }: { activa: boolean; onClick: () => void; icono: typeof X; titulo: string; texto: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={activa}
      className={`flex items-start gap-3 rounded-2xl border-3 p-4 text-left transition-colors ${activa ? 'border-tinta bg-sol/30' : 'border-linea hover:bg-fondo'}`}>
      <Icono size={32} className="shrink-0" />
      <span><b className="block text-xl">{titulo}</b><span className="text-base text-suave">{texto}</span></span>
    </button>
  );
}
