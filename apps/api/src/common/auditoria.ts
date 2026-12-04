import { AccionAuditoria, Prisma, PrismaClient } from '../generated/prisma/client';

type Db = Prisma.TransactionClient | PrismaClient;

/** Registro inmutable de quién hizo qué. Se llama DENTRO de la misma transacción del hecho auditado. */
export async function auditar(
  db: Db,
  datos: {
    usuarioId?: string | null;
    accion: AccionAuditoria;
    entidad: string;
    entidadId: string;
    detalle?: Prisma.InputJsonValue;
    ip?: string | null;
  },
) {
  await db.auditoria.create({
    data: {
      usuarioId: datos.usuarioId ?? null,
      accion: datos.accion,
      entidad: datos.entidad,
      entidadId: datos.entidadId,
      detalle: datos.detalle ?? Prisma.JsonNull,
      ip: datos.ip ?? null,
    },
  });
}
