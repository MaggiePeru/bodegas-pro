import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { api, modo, sesion, Usuario } from './api';

// ---------------------------------------------------------------- Sesión
interface Auth {
  usuario: Usuario | null; esAdmin: boolean;
  entrar: (u: string, p: string, opciones?: { practica?: boolean }) => Promise<void>; salir: () => void;
  /** Modo práctica: nada de lo que se haga cuenta en la bodega real. */
  practica: boolean; entrarPractica: () => Promise<void>; salirPractica: () => void; reiniciarPractica: () => Promise<void>;
}
const AuthCtx = createContext<Auth>(null as unknown as Auth);
export const useAuth = () => useContext(AuthCtx);

export function ProveedorAuth({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(sesion.usuario());
  const [practica, setPractica] = useState(modo.practica());
  useEffect(() => {
    const fuera = () => { setUsuario(null); setPractica(false); };
    window.addEventListener('sesion-expirada', fuera);
    return () => window.removeEventListener('sesion-expirada', fuera);
  }, []);
  const entrar = async (username: string, password: string, opciones: { practica?: boolean } = {}) => {
    const r = await api<{ accessToken: string; refreshToken: string; usuario: Usuario }>('/auth/login', { method: 'POST', body: { username, password } });
    sesion.guardar(r.accessToken, r.refreshToken, r.usuario);
    if (opciones.practica) {
      await api('/practica/entrar', { method: 'POST' });
      modo.poner(true); setPractica(true);
    }
    setUsuario(r.usuario);
  };
  // Al cambiar de modo se recarga la pantalla: así caja, avisos y listas se leen del lado correcto.
  const entrarPractica = async () => {
    await api('/practica/entrar', { method: 'POST' });
    modo.poner(true);
    window.location.assign('/');
  };
  const salirPractica = () => { modo.poner(false); window.location.assign('/'); };
  const reiniciarPractica = async () => {
    await api('/practica/reiniciar', { method: 'POST' });
    window.location.assign('/');
  };
  const salir = () => {
    // Cierra solo la sesión de ESTE dispositivo; las de otros equipos siguen abiertas
    api('/auth/logout', { method: 'POST', body: { refreshToken: sesion.refreshToken() ?? undefined } }).catch(() => {});
    sesion.borrar(); // también sale del modo práctica
    setPractica(false);
    setUsuario(null);
  };
  return (
    <AuthCtx.Provider value={{ usuario, esAdmin: usuario?.rol === 'ADMIN', entrar, salir, practica, entrarPractica, salirPractica, reiniciarPractica }}>
      {children}
    </AuthCtx.Provider>
  );
}

// ---------------------------------------------------------------- Caja del usuario
export interface ResumenCaja {
  abierta: boolean;
  caja?: { id: string; montoInicial: string; fechaApertura: string };
  totalesPorMetodo?: Record<string, string>;
  efectivoEsperado?: string;
  totalRecaudado?: string;
  cantidadVentas?: number;
  totalVendido?: string;
}
interface CajaCtxT { caja: ResumenCaja | null; recargarCaja: () => Promise<void> }
const CajaCtx = createContext<CajaCtxT>({ caja: null, recargarCaja: async () => {} });
export const useCaja = () => useContext(CajaCtx);

export function ProveedorCaja({ children }: { children: ReactNode }) {
  const [caja, setCaja] = useState<ResumenCaja | null>(null);
  const recargarCaja = useCallback(async () => {
    try { setCaja(await api<ResumenCaja>('/caja/actual')); } catch { /* se muestra en pantalla */ }
  }, []);
  useEffect(() => { recargarCaja(); }, [recargarCaja]);
  return <CajaCtx.Provider value={{ caja, recargarCaja }}>{children}</CajaCtx.Provider>;
}

// ---------------------------------------------------------------- Datos del negocio
export interface Config { nombreNegocio: string; ruc?: string; direccion?: string; telefono?: string; mensajePieTicket: string; diasAlertaVencimiento: number }
const ConfigCtx = createContext<{ config: Config | null; recargarConfig: () => void }>({ config: null, recargarConfig: () => {} });
export const useConfig = () => useContext(ConfigCtx);

export function ProveedorConfig({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<Config | null>(null);
  const recargarConfig = useCallback(() => { api<Config>('/configuracion').then(setConfig).catch(() => {}); }, []);
  useEffect(() => { recargarConfig(); }, [recargarConfig]);
  return <ConfigCtx.Provider value={{ config, recargarConfig }}>{children}</ConfigCtx.Provider>;
}
