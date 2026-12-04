import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { auditar } from '../../common/auditoria';
import { bloquearLotesPorId, bloquearProductos } from '../../common/bloqueos';
import { hoyLimaYmd } from '../../common/fechas';
import { D, r3, r4, sumar } from '../../common/money';
import { paginar } from '../../common/paginacion';
import { PrismaService } from '../../prisma/prisma.service';
import { CrearCompraDto, CrearMermaDto, FiltroKardexDto, FiltroMermasDto } from './inventario.dto';

@Injectable()
export class InventarioService {
  constructor(private readonly prisma: PrismaService) {}

  /** Cada ítem comprado crea un LOTE con su costo real y su vencimiento. */
  async registrarCompra(dto: CrearCompraDto, adminId: string) {
    const hoy = hoyLimaYmd();
    for (const it of dto.items) {
      if (it.fechaVencimiento && it.fechaVencimiento.slice(0, 10) < hoy) {
        throw new BadRequestException('No puedes ingresar un lote que ya está vencido.');
      }
    }
    return this.prisma.tx(async (tx) => {
      const proveedor = await tx.proveedor.findUnique({ where: { id: dto.proveedorId } });
      if (!proveedor || !proveedor.activo) throw new NotFoundException('Proveedor no encontrado.');

      const productos = await bloquearProductos(tx, dto.items.map((i) => i.productoId));
      const porId = new Map(productos.map((p) => [p.id, p]));
      for (const it of dto.items) {
        const p = porId.get(it.productoId);
        if (!p) throw new NotFoundException('Uno de los productos de la compra no existe.');
        if (!p.activo) throw new ConflictException(`"${p.nombre}" está desactivado. Reactívalo antes de comprarlo.`);
        if (!p.esPorPeso && !r3(it.cantidad).isInteger()) {
          throw new BadRequestException(`"${p.nombre}" se cuenta por unidad: la cantidad debe ser un número entero.`);
        }
      }

      const detallesCalc = dto.items.map((it) => ({ ...it, cant: r3(it.cantidad), costo: r4(it.costoUnitario), sub: r4(r3(it.cantidad).mul(r4(it.costoUnitario))) }));
      const compra = await tx.compra.create({
        data: {
          proveedorId: dto.proveedorId, usuarioId: adminId, numeroDocumento: dto.numeroDocumento, notas: dto.notas,
          total: sumar(detallesCalc.map((d) => d.sub)),
        },
      });

      const stock = new Map(productos.map((p) => [p.id, p.stockActual]));
      const ultimoCosto = new Map<string, ReturnType<typeof r4>>();
      for (const d of detallesCalc) {
        const detalle = await tx.compraDetalle.create({
          data: {
            compraId: compra.id, productoId: d.productoId, cantidad: d.cant, costoUnitario: d.costo, subtotal: d.sub,
            fechaVencimiento: d.fechaVencimiento ? new Date(d.fechaVencimiento.slice(0, 10)) : null,
          },
        });
        const lote = await tx.lote.create({
          data: {
            productoId: d.productoId, compraDetalleId: detalle.id, codigoLote: d.codigoLote, costoUnitario: d.costo,
            cantidadInicial: d.cant, cantidadDisponible: d.cant, fechaVencimiento: detalle.fechaVencimiento,
          },
        });
        const nuevo = stock.get(d.productoId)!.plus(d.cant);
        stock.set(d.productoId, nuevo);
        ultimoCosto.set(d.productoId, d.costo);
        await tx.movimientoKardex.create({
          data: {
            productoId: d.productoId, loteId: lote.id, tipo: 'COMPRA', cantidad: d.cant, stockResultante: nuevo,
            costoUnitario: d.costo, usuarioId: adminId, compraId: compra.id,
          },
        });
      }
      for (const [pid, nuevoStock] of stock) {
        const p = porId.get(pid)!;
        const costo = ultimoCosto.get(pid)!;
        if (!costo.equals(p.precioCompra)) {
          await tx.historialPrecio.create({
            data: {
              productoId: pid, usuarioId: adminId,
              precioCompraAnterior: p.precioCompra, precioCompraNuevo: costo,
              precioVentaAnterior: p.precioVenta, precioVentaNuevo: p.precioVenta,
            },
          });
        }
        await tx.producto.update({ where: { id: pid }, data: { stockActual: nuevoStock, precioCompra: costo } });
      }
      await auditar(tx, {
        usuarioId: adminId, accion: 'COMPRA', entidad: 'Compra', entidadId: compra.id,
        detalle: { proveedor: proveedor.nombre, total: compra.total.toString(), items: dto.items.length },
      });
      return tx.compra.findUnique({ where: { id: compra.id }, include: { detalles: { include: { lote: true } } } });
    });
  }

  listarCompras(p: { pagina?: number; limite?: number }) {
    const { take, skip, pagina, limite } = paginar(p);
    return this.prisma.compra
      .findMany({ take, skip, orderBy: { fecha: 'desc' }, include: { proveedor: { select: { nombre: true } } } })
      .then(async (datos) => ({ datos, total: await this.prisma.compra.count(), pagina, limite }));
  }

  /** Lotes de un producto con bandera de vencido (para "Movimientos y Vencimientos"). */
  async lotesDeProducto(productoId: string) {
    const hoy = new Date(hoyLimaYmd());
    const lotes = await this.prisma.lote.findMany({
      where: { productoId, cantidadDisponible: { gt: 0 } },
      orderBy: [{ fechaVencimiento: { sort: 'asc', nulls: 'last' } }, { fechaIngreso: 'asc' }],
    });
    return lotes.map((l) => ({
      ...l,
      vencido: !!l.fechaVencimiento && l.fechaVencimiento < hoy,
      diasParaVencer: l.fechaVencimiento ? Math.round((l.fechaVencimiento.getTime() - hoy.getTime()) / 86400000) : null,
    }));
  }

  /** Kardex auditable (inmutable) de un producto. */
  async kardex(f: FiltroKardexDto) {
    const where = { productoId: f.productoId, tipo: f.tipo };
    const { take, skip, pagina, limite } = paginar(f);
    const [total, datos] = await Promise.all([
      this.prisma.movimientoKardex.count({ where }),
      this.prisma.movimientoKardex.findMany({
        where, take, skip, orderBy: { id: 'desc' },
        include: { lote: { select: { codigoLote: true, fechaVencimiento: true } }, usuario: { select: { nombre: true } } },
      }),
    ]);
    return { datos, total, pagina, limite };
  }

  // ---------- Mermas ----------
  async registrarMerma(dto: CrearMermaDto, adminId: string) {
    const cant = r3(dto.cantidad);
    const pre = await this.prisma.lote.findUnique({ where: { id: dto.loteId }, select: { productoId: true } });
    if (!pre) throw new NotFoundException('Lote no encontrado.');
    return this.prisma.tx(async (tx) => {
      const [producto] = await bloquearProductos(tx, [pre.productoId]); // orden global: producto -> lote
      const [lote] = await bloquearLotesPorId(tx, [dto.loteId]);
      if (!lote) throw new NotFoundException('Lote no encontrado.');
      if (!producto.esPorPeso && !cant.isInteger()) throw new BadRequestException('La cantidad debe ser un número entero.');
      if (lote.cantidadDisponible.lt(cant)) {
        throw new ConflictException(`El lote solo tiene ${lote.cantidadDisponible.toString()} disponibles.`);
      }
      const nuevoStock = producto.stockActual.minus(cant);
      await tx.lote.update({ where: { id: lote.id }, data: { cantidadDisponible: { decrement: cant } } });
      await tx.producto.update({ where: { id: producto.id }, data: { stockActual: nuevoStock } });
      const merma = await tx.merma.create({
        data: {
          productoId: producto.id, loteId: lote.id, cantidad: cant, motivo: dto.motivo, detalle: dto.detalle.trim(),
          costoUnitario: lote.costoUnitario, costoTotal: r4(cant.mul(lote.costoUnitario)), usuarioId: adminId,
        },
      });
      await tx.movimientoKardex.create({
        data: {
          productoId: producto.id, loteId: lote.id, tipo: 'MERMA', cantidad: cant.neg(), stockResultante: nuevoStock,
          costoUnitario: lote.costoUnitario, usuarioId: adminId, mermaId: merma.id, nota: `${dto.motivo}: ${dto.detalle.trim()}`,
        },
      });
      await auditar(tx, {
        usuarioId: adminId, accion: 'MERMA', entidad: 'Merma', entidadId: merma.id,
        detalle: { producto: producto.nombre, cantidad: cant.toString(), motivo: dto.motivo, detalle: dto.detalle.trim(), costo: merma.costoTotal.toString() },
      });
      return merma;
    });
  }

  async listarMermas(f: FiltroMermasDto) {
    const where = { productoId: f.productoId, motivo: f.motivo };
    const { take, skip, pagina, limite } = paginar(f);
    const [total, datos] = await Promise.all([
      this.prisma.merma.count({ where }),
      this.prisma.merma.findMany({
        where, take, skip, orderBy: { creadoEn: 'desc' },
        include: { producto: { select: { nombre: true, unidad: true } }, usuario: { select: { nombre: true } } },
      }),
    ]);
    return { datos, total, pagina, limite };
  }
}
