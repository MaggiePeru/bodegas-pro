import { AsyncLocalStorage } from 'async_hooks';

/**
 * MODO PRÁCTICA: cada pedido que llega con la cabecera  X-Modo: practica  trabaja sobre el esquema "practica"
 * (una copia de la bodega para aprender) en vez de los datos reales. El contexto viaja con el pedido.
 */
const contexto = new AsyncLocalStorage<{ practica: boolean }>();

export const enPractica = () => contexto.getStore()?.practica === true;
export const conModo = <T>(practica: boolean, fn: () => T) => contexto.run({ practica }, fn);

/** Rutas que SIEMPRE usan los datos reales: ingreso, sesiones, datos de conexión y la gestión de la práctica misma. */
const SIEMPRE_REAL = /^(\/api)?\/(auth|sistema|practica)(\/|$)|^(\/api)?\/configuracion\/publica/;

export function middlewareModo(req: any, res: any, next: () => void) {
  const practica = String(req.headers['x-modo'] ?? '').toLowerCase() === 'practica' && !SIEMPRE_REAL.test(req.path);
  if (practica && /^(\/api)?\/usuarios(\/|$)/.test(req.path) && req.method !== 'GET') {
    res.status(403).json({ statusCode: 403, mensaje: 'En modo práctica no se pueden cambiar usuarios. Sal de la práctica para hacerlo.' });
    return;
  }
  conModo(practica, next);
}
