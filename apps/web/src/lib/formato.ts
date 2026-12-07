/** El servidor envía dinero y cantidades como texto ("12.9") para no perder precisión. */
export const num = (v: string | number | null | undefined) => Number(v ?? 0);
/** Con espacio que no se corta: "S/" y el número nunca quedan en líneas distintas. */
export const soles = (v: string | number | null | undefined) => `S/\u00A0${num(v).toFixed(2)}`;
export const aCent = (v: string | number | null | undefined) => Math.round(num(v) * 100);
export const deCent = (c: number) => c / 100;

/** Subtotal en céntimos, con el mismo redondeo que el servidor (mitad hacia arriba). */
export function subtotalCent(cantidad: number, precio: string | number) {
  const milesimas = Math.round(cantidad * 1000);
  const precioCent = aCent(precio);
  return Math.floor((milesimas * precioCent + 500) / 1000);
}

/**
 * Redondeo de efectivo (igual que el servidor): de .95 a .99 sube al sol siguiente;
 * el resto baja a la decena de céntimos. Devuelve el ajuste en céntimos.
 */
export function redondeoCent(totalCent: number) {
  const centimos = totalCent % 100;
  if (centimos >= 95) return 100 - centimos;
  return -(totalCent % 10);
}

const UNIDADES: Record<string, [string, string]> = {
  UNIDAD: ['unidad', 'unidades'], KG: ['kg', 'kg'], GRAMO: ['g', 'g'], LITRO: ['litro', 'litros'],
  ML: ['ml', 'ml'], PAQUETE: ['paquete', 'paquetes'], CAJA: ['caja', 'cajas'], DOCENA: ['docena', 'docenas'],
  BOLSA: ['bolsa', 'bolsas'], GALON: ['galón', 'galones'],
};
export function cantidad(v: string | number, unidad: string) {
  const n = num(v);
  const [uno, varios] = UNIDADES[unidad] ?? [unidad.toLowerCase(), unidad.toLowerCase()];
  const texto = Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/, '');
  return `${texto} ${n === 1 ? uno : varios}`;
}

const zona = { timeZone: 'America/Lima' } as const;
export const fechaHora = (d: string | Date) => new Date(d).toLocaleString('es-PE', { ...zona, dateStyle: 'short', timeStyle: 'short' });
export const hora = (d: string | Date) => new Date(d).toLocaleTimeString('es-PE', { ...zona, hour: '2-digit', minute: '2-digit' });
export const fecha = (d: string | Date) => new Date(d).toLocaleDateString('es-PE', { ...zona, day: '2-digit', month: '2-digit', year: 'numeric' });
/** Fecha tipo DATE del servidor (sin hora): no aplicar zona horaria. */
export const fechaSimple = (d: string) => d.slice(0, 10).split('-').reverse().join('/');
export const hoyYmd = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
export const haceDiasYmd = (n: number) => new Date(Date.now() - 5 * 3600 * 1000 - n * 86400000).toISOString().slice(0, 10);
export const comprobante = (serie: string, numero: number) => `${serie}-${String(numero).padStart(8, '0')}`;

export const METODOS = {
  EFECTIVO: { nombre: 'Efectivo', clase: 'bg-cobrar text-white', borde: 'border-cobrar', claro: 'bg-cobrar-claro' },
  YAPE: { nombre: 'Yape', clase: 'bg-yape text-white', borde: 'border-yape', claro: 'bg-yape-claro' },
  PLIN: { nombre: 'Plin', clase: 'bg-plin text-white', borde: 'border-plin', claro: 'bg-plin-claro' },
  TARJETA: { nombre: 'Tarjeta', clase: 'bg-tarjeta text-white', borde: 'border-tarjeta', claro: 'bg-tarjeta-claro' },
} as const;
export type Metodo = keyof typeof METODOS;
