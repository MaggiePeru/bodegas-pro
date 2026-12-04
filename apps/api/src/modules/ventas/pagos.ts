import { BadRequestException } from '@nestjs/common';
import { D, Dec, r2, redondeoEfectivo, soles, sumar } from '../../common/money';
import { MetodoPago } from '../../generated/prisma/client';

export interface PagoEntrada { metodo: MetodoPago; monto: number; referencia?: string }
export interface PagoResuelto { metodo: MetodoPago; monto: Dec; referencia?: string }

export interface ResultadoPagos {
  redondeo: Dec;          // entre -0.09 y +0.05, solo si el pago es 100% efectivo
  totalACobrar: Dec;      // total + redondeo
  pagos: PagoResuelto[];  // montos realmente aplicados a la venta
  montoPagado: Dec;
  saldoPendiente: Dec;    // > 0 solo si es fiado
  efectivoRecibido: Dec | null;
  vuelto: Dec;
}

/**
 * Reglas de cobro (función pura, fácil de probar):
 *  - Pago 100% efectivo en una sola línea: de .95 a .99 sube al sol siguiente; si no, baja a S/ 0.10 (ver redondeoEfectivo).
 *  - Pagos mixtos (Efectivo/Yape/Plin/Tarjeta): deben sumar EXACTAMENTE el total.
 *  - Fiado: pago inicial opcional (menor al total); el resto queda como deuda.
 *  - El vuelto solo existe sobre el efectivo.
 */
export function resolverPagos(total: Dec, esFiado: boolean, entrada: PagoEntrada[], efectivoRecibido?: number): ResultadoPagos {
  const pagos: PagoResuelto[] = entrada.map((p) => ({ metodo: p.metodo, monto: r2(p.monto), referencia: p.referencia }));
  const pagado = sumar(pagos.map((p) => p.monto));
  let redondeo = D(0);
  let totalACobrar = total;
  let saldoPendiente = D(0);

  if (esFiado) {
    if (pagado.gte(total)) throw new BadRequestException('Si el cliente paga todo, no es fiado. Quita la opción FIAR o baja el pago inicial.');
    saldoPendiente = total.minus(pagado);
  } else {
    const soloEfectivo = pagos.length === 1 && pagos[0].metodo === 'EFECTIVO';
    if (soloEfectivo) {
      redondeo = redondeoEfectivo(total);
      totalACobrar = total.plus(redondeo);
      const m = pagos[0].monto;
      if (!m.equals(total) && !m.equals(totalACobrar)) {
        throw new BadRequestException(`El monto en efectivo debe ser ${soles(totalACobrar)} (total ${soles(total)}).`);
      }
      pagos[0].monto = totalACobrar;
    } else if (!pagado.equals(total)) {
      throw new BadRequestException(`Los pagos suman ${soles(pagado)} pero el total es ${soles(total)}.`);
    }
  }

  const efectivoAplicado = sumar(pagos.filter((p) => p.metodo === 'EFECTIVO').map((p) => p.monto));
  let recibido: Dec | null = null;
  let vuelto = D(0);
  if (efectivoRecibido !== undefined) {
    if (efectivoAplicado.isZero()) throw new BadRequestException('Indicaste efectivo recibido, pero no hay pago en efectivo.');
    recibido = r2(efectivoRecibido);
    if (recibido.lt(efectivoAplicado)) {
      throw new BadRequestException(`El efectivo recibido (${soles(recibido)}) no alcanza para ${soles(efectivoAplicado)}.`);
    }
    vuelto = recibido.minus(efectivoAplicado);
  }
  const montoPagado = sumar(pagos.map((p) => p.monto));
  return { redondeo, totalACobrar, pagos, montoPagado, saldoPendiente, efectivoRecibido: recibido, vuelto };
}
