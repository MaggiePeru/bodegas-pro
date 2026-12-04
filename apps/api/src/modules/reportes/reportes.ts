import { Controller, Get, Injectable, Module, Query, Res, StreamableFile } from '@nestjs/common';
import { IsDateString, IsIn, IsOptional } from 'class-validator';
import type { Response } from 'express';
import { Roles } from '../../common/decorators';
import { finDiaLimaExclusivo, hoyLimaYmd, inicioDiaLima } from '../../common/fechas';
import { D, sumar } from '../../common/money';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { aExcel, aPdf, Reporte } from './exportador';

export class FiltroReporteDto {
  @IsOptional() @IsDateString() desde?: string;
  @IsOptional() @IsDateString() hasta?: string;
  @IsOptional() @IsIn(['json', 'xlsx', 'pdf']) formato?: 'json' | 'xlsx' | 'pdf';
  @IsOptional() @IsIn(['ingresos', 'utilidad']) ordenarPor?: 'ingresos' | 'utilidad';
}

const LIMA = (col: string) => Prisma.raw(`((${col} AT TIME ZONE 'UTC') AT TIME ZONE 'America/Lima')`);
const n = (v: unknown) => Number(D(v as any).toDecimalPlaces(4).toString());

@Injectable()
export class ReportesService {
  constructor(private readonly prisma: PrismaService) {}

  private rango(f: FiltroReporteDto) {
    const hasta = (f.hasta ?? hoyLimaYmd()).slice(0, 10);
    const desde = (f.desde ?? new Date(Date.now() - 5 * 3600 * 1000 - 29 * 86400000).toISOString()).slice(0, 10);
    return { desde, hasta, ini: inicioDiaLima(desde), fin: finDiaLimaExclusivo(hasta), texto: `Del ${desde} al ${hasta}` };
  }

  private async porProducto(ini: Date, fin: Date) {
    const filas = await this.prisma.$queryRaw<any[]>`
      SELECT d."productoId" AS id, MAX(d."nombreProducto") AS producto, MAX(d.unidad::text) AS unidad,
             SUM(d.cantidad) AS cantidad, SUM(d.subtotal) AS ingresos, SUM(d."costoTotal") AS costo, SUM(d.utilidad) AS utilidad
        FROM venta_detalles d JOIN ventas v ON v.id = d."ventaId"
       WHERE v.estado = 'COMPLETADA' AND v.fecha >= ${ini} AND v.fecha < ${fin}
       GROUP BY d."productoId"`;
    return filas.map((f) => ({ id: f.id, producto: f.producto, unidad: f.unidad, cantidad: n(f.cantidad), ingresos: n(f.ingresos), costo: n(f.costo), utilidad: n(f.utilidad) }));
  }

  async topProductos(f: FiltroReporteDto): Promise<Reporte> {
    const r = this.rango(f);
    const campo = f.ordenarPor ?? 'ingresos';
    const filas = (await this.porProducto(r.ini, r.fin)).sort((a, b) => b[campo] - a[campo]).slice(0, 20);
    return {
      titulo: `Top productos por ${campo === 'ingresos' ? 'ingresos' : 'utilidad'}`, subtitulo: r.texto,
      columnas: [
        { clave: 'producto', titulo: 'Producto', tipo: 'texto' }, { clave: 'cantidad', titulo: 'Cantidad', tipo: 'numero' },
        { clave: 'ingresos', titulo: 'Ingresos', tipo: 'moneda' }, { clave: 'costo', titulo: 'Costo', tipo: 'moneda' },
        { clave: 'utilidad', titulo: 'Utilidad', tipo: 'moneda' },
      ],
      filas,
      totales: { ingresos: filas.reduce((a, x) => a + x.ingresos, 0), costo: filas.reduce((a, x) => a + x.costo, 0), utilidad: filas.reduce((a, x) => a + x.utilidad, 0) },
    };
  }

  /** Clasificación ABC (Pareto): A = hasta 80% acumulado de ingresos, B = hasta 95%, C = el resto. */
  async abc(f: FiltroReporteDto): Promise<Reporte> {
    const r = this.rango(f);
    const lista = (await this.porProducto(r.ini, r.fin)).sort((a, b) => b.ingresos - a.ingresos);
    const total = lista.reduce((a, x) => a + x.ingresos, 0);
    let acum = 0;
    const filas = lista.map((x) => {
      const antes = total ? (acum / total) * 100 : 0; // % acumulado ANTES de sumar este producto
      acum += x.ingresos;
      const pct = total ? (x.ingresos / total) * 100 : 0;
      return { producto: x.producto, ingresos: x.ingresos, porcentaje: pct, acumulado: total ? (acum / total) * 100 : 0, clase: antes < 80 ? 'A' : antes < 95 ? 'B' : 'C' };
    });
    return {
      titulo: 'Clasificación ABC (Pareto)', subtitulo: `${r.texto} — A: productos que hacen el 80% de tus ventas`,
      columnas: [
        { clave: 'producto', titulo: 'Producto', tipo: 'texto' }, { clave: 'ingresos', titulo: 'Ingresos', tipo: 'moneda' },
        { clave: 'porcentaje', titulo: '% del total', tipo: 'porcentaje' }, { clave: 'acumulado', titulo: '% acumulado', tipo: 'porcentaje' },
        { clave: 'clase', titulo: 'Clase', tipo: 'texto' },
      ],
      filas, totales: { ingresos: total },
    };
  }

  async ventasPorHora(f: FiltroReporteDto): Promise<Reporte> {
    const r = this.rango(f);
    const filas = await this.prisma.$queryRaw<any[]>`
      SELECT EXTRACT(HOUR FROM ${LIMA('fecha')})::int AS hora, COUNT(*)::int AS ventas, SUM(total) AS monto
        FROM ventas WHERE estado = 'COMPLETADA' AND fecha >= ${r.ini} AND fecha < ${r.fin}
       GROUP BY 1 ORDER BY 1`;
    return {
      titulo: 'Ventas por hora', subtitulo: r.texto,
      columnas: [{ clave: 'hora', titulo: 'Hora', tipo: 'texto' }, { clave: 'ventas', titulo: 'N° de ventas', tipo: 'numero' }, { clave: 'monto', titulo: 'Monto vendido', tipo: 'moneda' }],
      filas: filas.map((x) => ({ hora: `${String(x.hora).padStart(2, '0')}:00`, ventas: x.ventas, monto: n(x.monto) })),
      totales: { ventas: filas.reduce((a, x) => a + x.ventas, 0), monto: filas.reduce((a, x) => a + n(x.monto), 0) },
    };
  }

  async utilidad(f: FiltroReporteDto): Promise<Reporte> {
    const r = this.rango(f);
    const filas = await this.prisma.$queryRaw<any[]>`
      SELECT (${LIMA('fecha')})::date AS dia, COUNT(*)::int AS ventas, SUM(total) AS ingresos, SUM("totalCosto") AS costo, SUM(utilidad) AS utilidad
        FROM ventas WHERE estado = 'COMPLETADA' AND fecha >= ${r.ini} AND fecha < ${r.fin}
       GROUP BY 1 ORDER BY 1`;
    const datos = filas.map((x) => ({ dia: new Date(x.dia).toISOString().slice(0, 10), ventas: x.ventas, ingresos: n(x.ingresos), costo: n(x.costo), utilidad: n(x.utilidad), margen: n(x.ingresos) ? (n(x.utilidad) / n(x.ingresos)) * 100 : 0 }));
    const ti = datos.reduce((a, x) => a + x.ingresos, 0), tu = datos.reduce((a, x) => a + x.utilidad, 0);
    return {
      titulo: 'Utilidad por día', subtitulo: `${r.texto} — utilidad = lo cobrado − costo real de los lotes vendidos`,
      columnas: [
        { clave: 'dia', titulo: 'Día', tipo: 'texto' }, { clave: 'ventas', titulo: 'Ventas', tipo: 'numero' }, { clave: 'ingresos', titulo: 'Ingresos', tipo: 'moneda' },
        { clave: 'costo', titulo: 'Costo', tipo: 'moneda' }, { clave: 'utilidad', titulo: 'Utilidad', tipo: 'moneda' }, { clave: 'margen', titulo: 'Margen', tipo: 'porcentaje' },
      ],
      filas: datos,
      totales: { ventas: datos.reduce((a, x) => a + x.ventas, 0), ingresos: ti, costo: datos.reduce((a, x) => a + x.costo, 0), utilidad: tu, margen: ti ? (tu / ti) * 100 : 0 },
    };
  }

  async mermas(f: FiltroReporteDto): Promise<Reporte> {
    const r = this.rango(f);
    const filas = await this.prisma.merma.findMany({
      where: { creadoEn: { gte: r.ini, lt: r.fin } }, orderBy: { creadoEn: 'desc' },
      include: { producto: { select: { nombre: true } }, usuario: { select: { nombre: true } } },
    });
    return {
      titulo: 'Mermas (bajas de mercadería)', subtitulo: r.texto,
      columnas: [
        { clave: 'fecha', titulo: 'Fecha', tipo: 'texto' }, { clave: 'producto', titulo: 'Producto', tipo: 'texto' }, { clave: 'cantidad', titulo: 'Cantidad', tipo: 'numero' },
        { clave: 'motivo', titulo: 'Motivo', tipo: 'texto' }, { clave: 'detalle', titulo: 'Detalle', tipo: 'texto' }, { clave: 'costo', titulo: 'Costo perdido', tipo: 'moneda' },
      ],
      filas: filas.map((m) => ({ fecha: new Date(m.creadoEn.getTime() - 5 * 3600000).toISOString().slice(0, 10), producto: m.producto.nombre, cantidad: n(m.cantidad), motivo: m.motivo, detalle: m.detalle, costo: n(m.costoTotal) })),
      totales: { costo: n(sumar(filas.map((m) => m.costoTotal))) },
    };
  }

  async deudas(): Promise<Reporte> {
    const clientes = await this.prisma.cliente.findMany({ where: { saldoDeuda: { gt: 0 } }, orderBy: { saldoDeuda: 'desc' } });
    return {
      titulo: 'Deudas por cliente (fiado)', subtitulo: `Al ${hoyLimaYmd()}`,
      columnas: [
        { clave: 'cliente', titulo: 'Cliente', tipo: 'texto' }, { clave: 'telefono', titulo: 'Teléfono', tipo: 'texto' },
        { clave: 'limite', titulo: 'Límite', tipo: 'moneda' }, { clave: 'deuda', titulo: 'Debe', tipo: 'moneda' },
      ],
      filas: clientes.map((c) => ({ cliente: c.nombre, telefono: c.telefono ?? '', limite: n(c.limiteCredito), deuda: n(c.saldoDeuda) })),
      totales: { deuda: n(sumar(clientes.map((c) => c.saldoDeuda))) },
    };
  }
}

@Roles('ADMIN')
@Controller('reportes')
export class ReportesController {
  constructor(private readonly svc: ReportesService) {}

  private async responder(r: Reporte, f: FiltroReporteDto, res: Response, nombre: string) {
    if (f.formato === 'xlsx') {
      res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${nombre}.xlsx"` });
      return new StreamableFile(await aExcel(r));
    }
    if (f.formato === 'pdf') {
      res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${nombre}.pdf"` });
      return new StreamableFile(await aPdf(r));
    }
    return r;
  }

  @Get('top-productos') top(@Query() f: FiltroReporteDto, @Res({ passthrough: true }) res: Response) { return this.svc.topProductos(f).then((r) => this.responder(r, f, res, 'top-productos')); }
  @Get('abc') abc(@Query() f: FiltroReporteDto, @Res({ passthrough: true }) res: Response) { return this.svc.abc(f).then((r) => this.responder(r, f, res, 'clasificacion-abc')); }
  @Get('ventas-por-hora') hora(@Query() f: FiltroReporteDto, @Res({ passthrough: true }) res: Response) { return this.svc.ventasPorHora(f).then((r) => this.responder(r, f, res, 'ventas-por-hora')); }
  @Get('utilidad') utilidad(@Query() f: FiltroReporteDto, @Res({ passthrough: true }) res: Response) { return this.svc.utilidad(f).then((r) => this.responder(r, f, res, 'utilidad')); }
  @Get('mermas') mermas(@Query() f: FiltroReporteDto, @Res({ passthrough: true }) res: Response) { return this.svc.mermas(f).then((r) => this.responder(r, f, res, 'mermas')); }
  @Get('deudas') deudas(@Query() f: FiltroReporteDto, @Res({ passthrough: true }) res: Response) { return this.svc.deudas().then((r) => this.responder(r, f, res, 'deudas-clientes')); }
}

@Module({ controllers: [ReportesController], providers: [ReportesService] })
export class ReportesModule {}
