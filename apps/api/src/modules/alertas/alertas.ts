import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional } from 'class-validator';
import { D } from '../../common/money';
import { PrismaService } from '../../prisma/prisma.service';

export class AlertasDto {
  @IsOptional() @Type(() => Number) @IsInt() @IsIn([7, 15, 30]) dias?: number;
}

const HOY = `(now() AT TIME ZONE 'America/Lima')::date`;
const HOY_LOCAL = (col: string) => `((${col} AT TIME ZONE 'UTC') AT TIME ZONE 'America/Lima')::date`;

@Injectable()
export class AlertasService {
  constructor(private readonly prisma: PrismaService) {}

  private async dias(dias?: number) {
    if (dias) return dias;
    return (await this.prisma.configuracion.findUniqueOrThrow({ where: { id: 1 } })).diasAlertaVencimiento;
  }

  /** Stock bajo, con los días que durará según el ritmo de ventas de los últimos 30 días. */
  async stockBajo() {
    const filas = await this.prisma.$queryRaw<any[]>`
      SELECT p.id, p.codigo, p.nombre, p.unidad::text AS unidad, p."stockActual", p."stockMinimo",
             COALESCE(v.vendido, 0) AS "vendido30"
        FROM productos p
        LEFT JOIN (
          SELECT d."productoId", SUM(d.cantidad) AS vendido
            FROM venta_detalles d JOIN ventas ve ON ve.id = d."ventaId"
           WHERE ve.estado = 'COMPLETADA' AND ve.fecha >= now() - interval '30 days'
           GROUP BY d."productoId"
        ) v ON v."productoId" = p.id
       WHERE p.activo AND p."stockActual" <= p."stockMinimo"
       ORDER BY p."stockActual" ASC, p.nombre ASC`;
    return filas.map((f) => {
      const stock = D(f.stockActual);
      const porDia = D(f.vendido30).div(30);
      return {
        id: f.id, codigo: f.codigo, nombre: f.nombre, unidad: f.unidad,
        stockActual: stock.toString(), stockMinimo: D(f.stockMinimo).toString(),
        vendidoUltimos30Dias: D(f.vendido30).toString(),
        diasRestantes: porDia.isZero() ? null : Number(stock.div(porDia).toDecimalPlaces(1).toString()),
        mensaje: stock.isZero() ? 'AGOTADO' : porDia.isZero() ? 'Stock bajo' : `Alcanza para ~${stock.div(porDia).floor().toString()} días`,
      };
    });
  }

  /** Lotes vencidos o por vencer en 7/15/30 días. */
  async porVencer(dias?: number) {
    const d = await this.dias(dias);
    const filas = await this.prisma.$queryRawUnsafe<any[]>(
      `SELECT l.id AS "loteId", p.id AS "productoId", p.nombre, p.unidad::text AS unidad, l."cantidadDisponible",
              l."fechaVencimiento", (l."fechaVencimiento" - ${HOY})::int AS dias
         FROM lotes l JOIN productos p ON p.id = l."productoId"
        WHERE l."cantidadDisponible" > 0 AND l."fechaVencimiento" IS NOT NULL
          AND l."fechaVencimiento" <= ${HOY} + $1::int AND p.activo
        ORDER BY l."fechaVencimiento" ASC`, d);
    return {
      diasConfigurados: d,
      lotes: filas.map((f) => ({
        loteId: f.loteId, productoId: f.productoId, nombre: f.nombre, unidad: f.unidad,
        cantidad: D(f.cantidadDisponible).toString(), fechaVencimiento: f.fechaVencimiento, diasParaVencer: f.dias,
        estado: f.dias < 0 ? 'VENCIDO' : f.dias === 0 ? 'VENCE_HOY' : 'POR_VENCER',
      })),
    };
  }

  async alertas(dias?: number) {
    const [stockBajo, vencer] = await Promise.all([this.stockBajo(), this.porVencer(dias)]);
    return { stockBajo, porVencer: vencer.lotes, diasConfigurados: vencer.diasConfigurados };
  }

  /** Resumen del día (hora de Lima). */
  async resumenDia() {
    const [ventas] = await this.prisma.$queryRawUnsafe<any[]>(
      `SELECT COALESCE(SUM(total),0) AS total, COUNT(*)::int AS cantidad FROM ventas
        WHERE estado = 'COMPLETADA' AND ${HOY_LOCAL('fecha')} = ${HOY}`);
    const [recaudado] = await this.prisma.$queryRawUnsafe<any[]>(
      `SELECT COALESCE(SUM(monto),0) AS total FROM movimientos_caja
        WHERE tipo <> 'APERTURA' AND ${HOY_LOCAL('"creadoEn"')} = ${HOY}`);
    const [fiado] = await this.prisma.$queryRaw<any[]>`SELECT COALESCE(SUM("saldoDeuda"),0) AS total, COUNT(*) FILTER (WHERE "saldoDeuda" > 0)::int AS clientes FROM clientes`;
    const [bajo] = await this.prisma.$queryRaw<any[]>`SELECT COUNT(*)::int AS n FROM productos WHERE activo AND "stockActual" <= "stockMinimo"`;
    const dias = await this.dias();
    const [vencer] = await this.prisma.$queryRawUnsafe<any[]>(
      `SELECT COUNT(*)::int AS n FROM lotes l JOIN productos p ON p.id = l."productoId"
        WHERE l."cantidadDisponible" > 0 AND l."fechaVencimiento" IS NOT NULL AND p.activo
          AND l."fechaVencimiento" <= ${HOY} + $1::int`, dias);
    return {
      totalVendido: D(ventas.total).toString(),
      cantidadVentas: ventas.cantidad,
      montoRecaudado: D(recaudado.total).toString(), // lo realmente cobrado hoy (ventas + abonos − anulaciones)
      productosStockBajo: bajo.n,
      lotesPorVencer: vencer.n,
      diasAlertaVencimiento: dias,
      fiadoPendiente: D(fiado.total).toString(),
      clientesConDeuda: fiado.clientes,
    };
  }
}

@Controller()
export class AlertasController {
  constructor(private readonly svc: AlertasService) {}
  @Get('alertas') alertas(@Query() q: AlertasDto) { return this.svc.alertas(q.dias); }
  @Get('alertas/stock-bajo') stockBajo() { return this.svc.stockBajo(); }
  @Get('alertas/por-vencer') porVencer(@Query() q: AlertasDto) { return this.svc.porVencer(q.dias); }
  @Get('resumen-dia') resumen() { return this.svc.resumenDia(); }
}

@Module({ controllers: [AlertasController], providers: [AlertasService] })
export class AlertasModule {}
