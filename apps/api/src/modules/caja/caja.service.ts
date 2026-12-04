import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { auditar } from '../../common/auditoria';
import { D, r2, sumar } from '../../common/money';
import { paginar, PaginacionDto } from '../../common/paginacion';
import { MetodoPago, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { UsuarioActual } from '../../common/decorators';

export class AbrirCajaDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) montoInicial: number;
}
export class CerrarCajaDto {
  /** Efectivo contado físicamente en el cajón. */
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) efectivoContado: number;
  @IsOptional() @IsString() observaciones?: string;
}

const METODOS: MetodoPago[] = ['EFECTIVO', 'YAPE', 'PLIN', 'TARJETA'];

@Injectable()
export class CajaService {
  constructor(private readonly prisma: PrismaService) {}

  async abrir(dto: AbrirCajaDto, u: UsuarioActual) {
    const monto = r2(dto.montoInicial);
    try {
      return await this.prisma.tx(async (tx) => {
        // usuarioAbiertaId es UNIQUE: la base de datos impide dos cajas abiertas del mismo usuario.
        const caja = await tx.caja.create({
          data: { usuarioId: u.id, usuarioAbiertaId: u.id, estado: 'ABIERTA', montoInicial: monto },
        });
        await tx.movimientoCaja.create({
          data: { cajaId: caja.id, tipo: 'APERTURA', metodoPago: 'EFECTIVO', monto, usuarioId: u.id, descripcion: 'Monto inicial' },
        });
        await auditar(tx, { usuarioId: u.id, accion: 'APERTURA_CAJA', entidad: 'Caja', entidadId: caja.id, detalle: { montoInicial: monto.toString() } });
        return caja;
      });
    } catch (e: any) {
      if (e?.code === 'P2002') throw new ConflictException('Ya tienes una caja abierta. Ciérrala antes de abrir otra.');
      throw e;
    }
  }

  /** Totales separados por método. Efectivo incluye el monto inicial. */
  private async totales(db: Prisma.TransactionClient | PrismaService, cajaId: string) {
    const filas = await db.movimientoCaja.groupBy({ by: ['metodoPago'], where: { cajaId }, _sum: { monto: true } });
    const por: Record<MetodoPago, ReturnType<typeof D>> = { EFECTIVO: D(0), YAPE: D(0), PLIN: D(0), TARJETA: D(0) };
    for (const f of filas) por[f.metodoPago] = D(f._sum.monto ?? 0);
    return por;
  }

  async actual(u: UsuarioActual) {
    const caja = await this.prisma.caja.findUnique({ where: { usuarioAbiertaId: u.id } });
    if (!caja) return { abierta: false as const, mensaje: 'No tienes caja abierta.' };
    return { abierta: true as const, ...(await this.resumen(caja.id)) };
  }

  async resumen(cajaId: string) {
    const caja = await this.prisma.caja.findUnique({ where: { id: cajaId }, include: { usuario: { select: { nombre: true } } } });
    if (!caja) throw new NotFoundException('Caja no encontrada.');
    const totales = await this.totales(this.prisma, cajaId);
    const ventas = await this.prisma.venta.aggregate({
      where: { cajaId, estado: 'COMPLETADA' }, _sum: { total: true }, _count: true,
    });
    return {
      caja,
      totalesPorMetodo: Object.fromEntries(METODOS.map((m) => [m, totales[m].toString()])),
      efectivoEsperado: totales.EFECTIVO.toString(),
      totalRecaudado: sumar(Object.values(totales)).minus(caja.montoInicial).toString(),
      cantidadVentas: ventas._count,
      totalVendido: (ventas._sum.total ?? D(0)).toString(),
    };
  }

  async obtener(id: string, u: UsuarioActual) {
    const r = await this.resumen(id);
    if (u.rol !== 'ADMIN' && r.caja.usuarioId !== u.id) throw new ForbiddenException('Esa caja no es tuya.');
    return r;
  }

  async historial(f: PaginacionDto, u: UsuarioActual) {
    const where = u.rol === 'ADMIN' ? {} : { usuarioId: u.id };
    const { take, skip, pagina, limite } = paginar(f);
    const [total, datos] = await Promise.all([
      this.prisma.caja.count({ where }),
      this.prisma.caja.findMany({ where, take, skip, orderBy: { fechaApertura: 'desc' }, include: { usuario: { select: { nombre: true } } } }),
    ]);
    return { datos, total, pagina, limite };
  }

  /** Cierre con cuadre: efectivo esperado por el sistema vs contado. El ADMIN puede cerrar cualquier caja. */
  async cerrar(dto: CerrarCajaDto, u: UsuarioActual, cajaId?: string) {
    const objetivo = cajaId
      ? await this.prisma.caja.findUnique({ where: { id: cajaId } })
      : await this.prisma.caja.findUnique({ where: { usuarioAbiertaId: u.id } });
    if (!objetivo) throw new NotFoundException(cajaId ? 'Caja no encontrada.' : 'No tienes una caja abierta.');
    if (u.rol !== 'ADMIN' && objetivo.usuarioId !== u.id) throw new ForbiddenException('Solo puedes cerrar tu propia caja.');

    return this.prisma.tx(async (tx) => {
      // FOR UPDATE: espera a que terminen las ventas en curso (ellas toman FOR SHARE) y bloquea nuevas.
      const f = await tx.$queryRaw<{ estado: string }[]>`SELECT estado::text AS estado FROM cajas WHERE id = ${objetivo.id} FOR UPDATE`;
      if (f[0]?.estado !== 'ABIERTA') throw new ConflictException('Esta caja ya está cerrada.');

      const totales = await this.totales(tx, objetivo.id);
      const esperado = totales.EFECTIVO;
      const contado = r2(dto.efectivoContado);
      const diferencia = contado.minus(esperado);
      const cerrada = await tx.caja.update({
        where: { id: objetivo.id },
        data: {
          estado: 'CERRADA', usuarioAbiertaId: null, fechaCierre: new Date(),
          totalEfectivo: totales.EFECTIVO, totalYape: totales.YAPE, totalPlin: totales.PLIN, totalTarjeta: totales.TARJETA,
          efectivoEsperado: esperado, efectivoContado: contado, diferencia, observaciones: dto.observaciones,
        },
      });
      await auditar(tx, {
        usuarioId: u.id, accion: 'CIERRE_CAJA', entidad: 'Caja', entidadId: objetivo.id,
        detalle: { esperado: esperado.toString(), contado: contado.toString(), diferencia: diferencia.toString() },
      });
      return {
        caja: cerrada,
        cuadre: {
          efectivoEsperado: esperado.toString(),
          efectivoContado: contado.toString(),
          diferencia: diferencia.toString(),
          resultado: diferencia.isZero() ? 'CUADRADO' : diferencia.gt(0) ? 'SOBRANTE' : 'FALTANTE',
        },
        totalesPorMetodo: Object.fromEntries(METODOS.map((m) => [m, totales[m].toString()])),
      };
    });
  }
}
