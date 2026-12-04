import { ConflictException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { D, Dec } from './money';

type Tx = Prisma.TransactionClient;

/**
 * ORDEN GLOBAL DE BLOQUEOS (evita deadlocks entre operaciones simultáneas):
 *   caja  ->  cliente  ->  venta  ->  producto  ->  lote  ->  correlativo
 * Toda transacción que bloquee varias cosas debe respetar este orden, y dentro de cada tipo, por id ascendente.
 */

export interface ProductoBloqueado {
  id: string;
  codigo: string;
  nombre: string;
  unidad: string;
  esPorPeso: boolean;
  afectoIgv: boolean;
  precioVenta: Dec;
  precioCompra: Dec;
  stockActual: Dec;
  activo: boolean;
}

export interface LoteBloqueado {
  id: string;
  productoId: string;
  cantidadDisponible: Dec;
  cantidadInicial: Dec;
  costoUnitario: Dec;
  fechaVencimiento: Date | null;
}

/** SELECT ... FOR UPDATE de productos (ordenados por id). Serializa toda venta/compra/merma del mismo producto. */
export async function bloquearProductos(tx: Tx, ids: string[]): Promise<ProductoBloqueado[]> {
  const ordenados = [...new Set(ids)].sort();
  if (ordenados.length === 0) return [];
  const filas = await tx.$queryRaw<any[]>`
    SELECT id, codigo, nombre, unidad::text AS unidad, "esPorPeso", "afectoIgv",
           "precioVenta", "precioCompra", "stockActual", activo
      FROM productos
     WHERE id IN (${Prisma.join(ordenados)})
     ORDER BY id
       FOR UPDATE`;
  return filas.map((f) => ({
    ...f,
    precioVenta: D(f.precioVenta),
    precioCompra: D(f.precioCompra),
    stockActual: D(f.stockActual),
  }));
}

const mapLote = (f: any): LoteBloqueado => ({
  id: f.id,
  productoId: f.productoId,
  cantidadDisponible: D(f.cantidadDisponible),
  cantidadInicial: D(f.cantidadInicial),
  costoUnitario: D(f.costoUnitario),
  fechaVencimiento: f.fechaVencimiento,
});

/**
 * LOTES VENDIBLES en orden FEFO (primero el que vence antes; sin vencimiento al final).
 * Los lotes VENCIDOS quedan excluidos: es imposible venderlos.
 */
export async function bloquearLotesFefo(tx: Tx, productoId: string): Promise<LoteBloqueado[]> {
  const filas = await tx.$queryRaw<any[]>`
    SELECT id, "productoId", "cantidadDisponible", "cantidadInicial", "costoUnitario", "fechaVencimiento"
      FROM lotes
     WHERE "productoId" = ${productoId}
       AND "cantidadDisponible" > 0
       AND ("fechaVencimiento" IS NULL OR "fechaVencimiento" >= (now() AT TIME ZONE 'America/Lima')::date)
     ORDER BY "fechaVencimiento" ASC NULLS LAST, "fechaIngreso" ASC, id ASC
       FOR UPDATE`;
  return filas.map(mapLote);
}

export async function bloquearLotesPorId(tx: Tx, ids: string[]): Promise<LoteBloqueado[]> {
  const ordenados = [...new Set(ids)].sort();
  if (ordenados.length === 0) return [];
  const filas = await tx.$queryRaw<any[]>`
    SELECT id, "productoId", "cantidadDisponible", "cantidadInicial", "costoUnitario", "fechaVencimiento"
      FROM lotes WHERE id IN (${Prisma.join(ordenados)}) ORDER BY id FOR UPDATE`;
  return filas.map(mapLote);
}

/** FOR SHARE: muchas ventas a la vez, pero el CIERRE de caja (FOR UPDATE) espera a que terminen. */
export async function bloquearCajaCompartida(tx: Tx, cajaId: string): Promise<void> {
  const f = await tx.$queryRaw<{ estado: string }[]>`SELECT estado::text AS estado FROM cajas WHERE id = ${cajaId} FOR SHARE`;
  if (!f[0] || f[0].estado !== 'ABIERTA') {
    throw new ConflictException('Tu caja está cerrada. ABRE tu caja para poder vender.');
  }
}

export async function bloquearCliente(tx: Tx, clienteId: string) {
  const f = await tx.$queryRaw<any[]>`
    SELECT id, nombre, "saldoDeuda", "limiteCredito", activo FROM clientes WHERE id = ${clienteId} FOR UPDATE`;
  if (!f[0]) return null;
  return { ...f[0], saldoDeuda: D(f[0].saldoDeuda), limiteCredito: D(f[0].limiteCredito) } as {
    id: string; nombre: string; saldoDeuda: Dec; limiteCredito: Dec; activo: boolean;
  };
}
