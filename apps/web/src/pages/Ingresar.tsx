import { LogIn, Store } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { Kiosko } from '../components/Kiosko';
import { Boton, Campo } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/contexto';

export default function Ingresar() {
  const { entrar } = useAuth();
  const [negocio, setNegocio] = useState('Mi Bodega');
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  useEffect(() => { api<{ nombreNegocio: string }>('/configuracion/publica').then((c) => setNegocio(c.nombreNegocio)).catch(() => {}); }, []);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setError(''); setCargando(true);
    try { await entrar(usuario.trim(), clave); } catch (err: any) { setError(err.message); } finally { setCargando(false); }
  };

  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-gradient-to-b from-[#BFE6FF] via-[#E4F4FF] to-[#FFF6D9] px-2 py-6">
      <Kiosko letrero="Bodegas Pro">
        <form onSubmit={enviar}>
          <div className="mb-5 flex flex-col items-center gap-2 text-center sm:flex-row sm:gap-3 sm:text-left">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-cobrar text-white"><Store size={32} strokeWidth={2.4} /></span>
            <div className="min-w-0">
              <h1 className="text-3xl font-bold leading-tight">{negocio}</h1>
              <p className="text-lg text-suave">Ingresa para empezar a vender</p>
            </div>
          </div>
          <div className="space-y-4">
            <Campo etiqueta="Usuario" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoFocus autoCapitalize="none" autoComplete="username" required />
            <Campo etiqueta="Contraseña" type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" required />
            {error && <p role="alert" className="rounded-xl border-3 border-peligro bg-peligro-claro p-3 text-lg font-bold text-peligro">{error}</p>}
            <Boton type="submit" color="cobrar" tamano="lg" icono={LogIn} ancho cargando={cargando}>INGRESAR</Boton>
          </div>
        </form>
      </Kiosko>
    </div>
  );
}
