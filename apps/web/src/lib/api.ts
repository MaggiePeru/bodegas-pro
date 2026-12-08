/** Cliente HTTP: agrega el token, lo renueva solo cuando vence y traduce los errores del servidor. */
const BASE = '/api';
const K_ACCESS = 'bp_access';
const K_REFRESH = 'bp_refresh';
const K_USUARIO = 'bp_usuario';
const K_MODO = 'bp_modo';

export type Rol = 'ADMIN' | 'VENDEDOR';
export interface Usuario { id: string; nombre: string; username: string; rol: Rol }

export class ErrorApi extends Error {
  constructor(public status: number, mensaje: string, public codigo?: string) { super(mensaje); }
}

const leer = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const escribir = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

export const sesion = {
  usuario(): Usuario | null { const u = leer(K_USUARIO); return u ? JSON.parse(u) : null; },
  refreshToken(): string | null { return leer(K_REFRESH); },
  guardar(accessToken: string, refreshToken: string, usuario?: Usuario) {
    escribir(K_ACCESS, accessToken); escribir(K_REFRESH, refreshToken);
    if (usuario) escribir(K_USUARIO, JSON.stringify(usuario));
  },
  borrar() { [K_ACCESS, K_REFRESH, K_USUARIO, K_MODO].forEach((k) => escribir(k, null)); },
};

/** MODO PRÁCTICA de este dispositivo: todo lo que se pida va a la copia de práctica, nunca a la bodega real. */
export const modo = {
  practica(): boolean { return leer(K_MODO) === 'practica'; },
  poner(practica: boolean) { escribir(K_MODO, practica ? 'practica' : null); },
};

let renovando: Promise<boolean> | null = null;
function renovar(): Promise<boolean> {
  if (!renovando) {
    renovando = (async () => {
      const refreshToken = leer(K_REFRESH);
      if (!refreshToken) return false;
      const r = await fetch(`${BASE}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) });
      if (!r.ok) return false;
      const d = await r.json();
      sesion.guardar(d.accessToken, d.refreshToken);
      return true;
    })().finally(() => { setTimeout(() => (renovando = null), 0); });
  }
  return renovando;
}

async function pedir(ruta: string, init: RequestInit = {}, reintento = true): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = leer(K_ACCESS);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (modo.practica()) headers.set('X-Modo', 'practica');
  let r: Response;
  try {
    r = await fetch(`${BASE}${ruta}`, { ...init, headers });
  } catch {
    throw new ErrorApi(0, 'No hay conexión con el sistema. Revisa que el programa esté encendido.');
  }
  if (r.status === 401 && reintento && !ruta.startsWith('/auth/')) {
    if (await renovar()) return pedir(ruta, init, false);
    sesion.borrar();
    window.dispatchEvent(new Event('sesion-expirada'));
  }
  if (!r.ok) {
    let mensaje = 'Algo salió mal. Intenta de nuevo.';
    let codigo: string | undefined;
    try { const e = await r.json(); mensaje = e.mensaje ?? mensaje; codigo = e.codigo; } catch { /* sin cuerpo */ }
    throw new ErrorApi(r.status, mensaje, codigo);
  }
  return r;
}

export async function api<T = any>(ruta: string, opciones: { method?: string; body?: unknown } = {}): Promise<T> {
  const r = await pedir(ruta, { method: opciones.method ?? 'GET', body: opciones.body !== undefined ? JSON.stringify(opciones.body) : undefined });
  const texto = await r.text();
  return (texto ? JSON.parse(texto) : null) as T;
}

/** Descarga un archivo (Excel o PDF) con el token de la sesión. */
export async function descargar(ruta: string, nombre: string) {
  const blob = await (await pedir(ruta)).blob();
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Abre un PDF (ticket) en una pestaña nueva lista para imprimir. */
export async function abrirPdf(ruta: string) {
  const ventana = window.open('', '_blank');
  const blob = await (await pedir(ruta)).blob();
  const url = URL.createObjectURL(blob);
  if (ventana) ventana.location.href = url; else window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
