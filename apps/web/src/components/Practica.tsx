import { GraduationCap, LogOut, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../lib/contexto';
import { Boton, Modal, useAviso } from './ui';

/** Cinta diagonal que marca la práctica en toda la pantalla. */
export const CINTA_PRACTICA = { backgroundImage: 'repeating-linear-gradient(-45deg, #FFB01F 0 12px, #1C2240 12px 24px)' };

/** Franja fija arriba mientras se practica: imposible confundirse con la bodega real. */
export function BarraPractica() {
  const { salirPractica } = useAuth();
  const [reiniciar, setReiniciar] = useState(false);
  return (
    <div role="status" className="bg-tinta text-white">
      <div className="h-2" style={CINTA_PRACTICA} />
      <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4">
        <p className="flex min-w-0 items-center gap-2 font-display text-lg font-semibold sm:text-xl">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-fiado text-tinta"><GraduationCap size={24} strokeWidth={2.4} /></span>
          <span className="truncate"><span className="hidden sm:inline">MODO </span>PRÁCTICA <span className="hidden font-sans text-base font-normal text-white/80 xl:inline">· Nada de esto cuenta en la bodega real</span></span>
        </p>
        <div className="flex shrink-0 gap-2">
          <button onClick={() => setReiniciar(true)} className="flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-white/40 px-3 font-display font-semibold hover:bg-white/10">
            <RotateCcw size={20} /> <span className="hidden sm:inline">Empezar práctica de cero</span><span className="sm:hidden">De cero</span>
          </button>
          <button onClick={salirPractica} className="flex min-h-[48px] items-center gap-2 rounded-xl bg-fiado px-3 font-display font-semibold text-tinta hover:bg-fiado-hover">
            <LogOut size={20} /> Salir<span className="-ml-1 hidden sm:inline">de práctica</span>
          </button>
        </div>
      </div>
      {reiniciar && <ModalReiniciarPractica alCerrar={() => setReiniciar(false)} />}
    </div>
  );
}

function ModalReiniciarPractica({ alCerrar }: { alCerrar: () => void }) {
  const { reiniciarPractica } = useAuth();
  const aviso = useAviso();
  const [cargando, setCargando] = useState(false);
  const confirmar = async () => {
    setCargando(true);
    try { await reiniciarPractica(); } catch (e: any) { aviso(e.message, 'error'); setCargando(false); }
  };
  return (
    <Modal titulo="Empezar la práctica de cero" alCerrar={alCerrar} ancho="max-w-lg">
      <div className="text-tinta">
        <p className="text-lg">Se borran las ventas, cajas y fiados <b>de práctica</b>, y se vuelve a copiar el catálogo con stock.</p>
        <p className="mt-2 text-lg text-suave">La bodega real no se toca.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Boton onClick={alCerrar}>Cancelar</Boton>
          <Boton color="tinta" icono={RotateCcw} cargando={cargando} onClick={confirmar}>EMPEZAR</Boton>
        </div>
      </div>
    </Modal>
  );
}

/** Tarjeta de Inicio para entrar a practicar (empleados nuevos, demostraciones). */
export function TarjetaPractica() {
  const { entrarPractica } = useAuth();
  const aviso = useAviso();
  const [cargando, setCargando] = useState(false);
  const entrar = async () => {
    setCargando(true);
    try { await entrarPractica(); } catch (e: any) { aviso(e.message, 'error'); setCargando(false); }
  };
  return (
    <section className="mt-8 overflow-hidden rounded-3xl border-3 border-tinta bg-papel">
      <div className="h-2" style={CINTA_PRACTICA} />
      <div className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex min-w-0 items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-tinta text-fiado"><GraduationCap size={32} strokeWidth={2.4} /></span>
          <div className="min-w-0">
            <h2 className="text-2xl font-bold">Modo práctica</h2>
            <p className="text-lg text-suave">Para aprender o mostrar el sistema: vende, cobra y fía sin que nada quede registrado.</p>
          </div>
        </div>
        <Boton color="tinta" tamano="lg" icono={GraduationCap} cargando={cargando} onClick={entrar}>PRACTICAR</Boton>
      </div>
    </section>
  );
}
