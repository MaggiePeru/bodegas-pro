import { Prisma } from '../generated/prisma/client';

export type Dec = Prisma.Decimal;
export type DecValue = string | number | Prisma.Decimal;

/** Siempre construimos Decimal desde texto para evitar errores de coma flotante (0.1 + 0.2). */
export const D = (v: DecValue): Dec => new Prisma.Decimal(typeof v === 'number' ? String(v) : v);
const HALF_UP = Prisma.Decimal.ROUND_HALF_UP;
export const r2 = (v: DecValue): Dec => D(v).toDecimalPlaces(2, HALF_UP);
export const r3 = (v: DecValue): Dec => D(v).toDecimalPlaces(3, HALF_UP);
export const r4 = (v: DecValue): Dec => D(v).toDecimalPlaces(4, HALF_UP);
export const sumar = (valores: Dec[]): Dec => valores.reduce((a, b) => a.plus(b), D(0));
export const soles = (v: DecValue): string => `S/ ${r2(v).toFixed(2)}`;

/** Desde qué céntimos se sube al sol siguiente (regla del negocio). */
export const UMBRAL_REDONDEO_ARRIBA = '0.95';

/**
 * Redondeo de efectivo (no circulan monedas de 1 y 5 céntimos; el mínimo es S/ 0.10).
 * Regla del negocio:
 *   - Céntimos de .95 a .99  -> se sube al sol siguiente.     Ej: 10.97 -> 11.00 (+0.03)
 *   - Cualquier otro caso    -> se baja a la decena de céntimos. Ej: 10.94 -> 10.90 (-0.04)
 * Devuelve el ajuste (entre -0.09 y +0.05) que se suma al total. Solo aplica a pagos 100% en efectivo.
 * Nota legal: Indecopi (Ley 29571) exige que el redondeo favorezca al cliente; el tramo hacia arriba
 * es decisión del dueño del negocio. Para volver al redondeo siempre hacia abajo, basta cambiar esta función.
 */
export function redondeoEfectivo(total: DecValue): Dec {
  const t = D(total);
  const centimos = t.minus(t.floor());
  if (centimos.gte(UMBRAL_REDONDEO_ARRIBA)) return t.ceil().minus(t);
  return t.mul(10).floor().div(10).minus(t);
}
