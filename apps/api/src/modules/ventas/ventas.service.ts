import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { auditar } from '../../common/auditoria';
import {
  bloquearCajaCompartida, bloquearCliente, bloquearLotesFefo, bloquearLotesPorId, bloquearProductos,
} from '../../common/bloqueos';
import { UsuarioActual } from '../../common/decorators';
import { finDiaLimaExclusivo, inicioDiaLima } from '../../common/fechas';
import { D, Dec, r2, r3, r4, soles, sumar } from '../../common/money';
import { paginar } from '../../common/paginacion';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AnularVentaDto, CrearVentaDto, FiltroVentasDto } from './ventas.dto';
import { resolverPagos } from './pagos';

/** SUNAT: la boleta por más de S/ 700 exige identificar al comprador (DNI/RUC). Confírmalo con tu contador. */
const LIMITE_BOLETA_SIN_DOCUMENTO = D(700);

interface LineaCalculada {
  productoId: string; codigo: string; nombre: string; unidad: string;
  cantidad: Dec; precio: Dec; subtotal: Dec; afecto: boolean; base: Dec; igv: Dec;
  consumos: { loteId: string; cantidad: Dec; costoUnitario: Dec; costoTotal: Dec }[];
  costoTotal: Dec;
}

/** El VENDEDOR no ve costos ni utilidad. */
export function vistaVenta(v: any, esAdmin: boolean) {
  if (esAdmin) return v;
  const { totalCosto, utilidad, ...resto } = v;
  if (resto.detalles) resto.detalles = resto.detalles.map(({ costoTotal, utilidad: _u, consumos, ...d }: any) => d);
  return resto;
}

@Injectable()
export class VentasService {
  constructor(private readonly prisma: PrismaService) {}

  async crear(dto: CrearVentaDto, u: UsuarioActual) {
    const esFiado = dto.esFiado ?? false;
    const tipoComprobante = dto.tipoComprobante ?? 'TICKET';
    if (esFiado && !dto.clienteId) throw new BadRequestException('Para fiar debes elegir un cliente.');
    if (!esFiado && dto.pagos.length === 0) throw new BadRequestException('Indica cómo paga el cliente.');
    if (tipoComprobante === 'BOLETA') this.validarDocumentoCliente(dto);

    // Un mismo producto repetido en el carrito se suma.
    const pedido = new Map<string, Dec>();
    for (const it of dto.items) pedido.set(it.productoId, (pedido.get(it.productoId) ?? D(0)).plus(r3(it.cantidad)));

    const resultado = await this.prisma.tx(async (tx) => {
      // ===== 1) CAJA (FOR SHARE): no se puede vender con la caja cerrada ni mientras se está cerrando =====
      const caja = await tx.caja.findUnique({ where: { usuarioAbiertaId: u.id } });
      if (!caja) throw new ConflictException('Primero debes ABRIR tu caja para poder vender.');
      await bloquearCajaCompartida(tx, caja.id);

      // ===== 2) CLIENTE (si fía) =====
      let cliente: { id: string; nombre: string; saldoDeuda: Dec; limiteCredito: Dec } | null = null;
      if (dto.clienteId) {
        if (esFiado) {
          const c = await bloquearCliente(tx, dto.clienteId);
          if (!c || !c.activo) throw new NotFoundException('Cliente no encontrado.');
          cliente = c;
        } else {
          const c = await tx.cliente.findUnique({ where: { id: dto.clienteId } });
          if (!c || !c.activo) throw new NotFoundException('Cliente no encontrado.');
          cliente = { id: c.id, nombre: c.nombre, saldoDeuda: c.saldoDeuda, limiteCredito: c.limiteCredito };
        }
      }

      const config = await tx.configuracion.findUniqueOrThrow({ where: { id: 1 } });
      const factorIgv = D(1).plus(config.igvPorcentaje.div(100));

      // ===== 3) PRODUCTOS (FOR UPDATE, por id): dos vendedores NO pueden vender la última unidad a la vez =====
      const productos = await bloquearProductos(tx, [...pedido.keys()]);
      if (productos.length !== pedido.size) throw new NotFoundException('Uno de los productos del carrito ya no existe.');

      const lineas: LineaCalculada[] = [];
      const kardex: Prisma.MovimientoKardexUncheckedCreateInput[] = [];
      const stockNuevo = new Map<string, Dec>();

      for (const p of productos) {
        const cant = pedido.get(p.id)!;
        if (!p.activo) throw new ConflictException(`"${p.nombre}" está desactivado y no se puede vender.`);
        if (!p.esPorPeso && !cant.isInteger()) throw new BadRequestException(`"${p.nombre}" se vende por unidad: usa números enteros.`);

        // ===== 4) FEFO: lotes vendibles, el que vence primero va primero. Vencidos excluidos. =====
        const lotes = await bloquearLotesFefo(tx, p.id);
        const disponible = sumar(lotes.map((l) => l.cantidadDisponible));
        if (disponible.lt(cant)) {
          throw new ConflictException(
            `Stock insuficiente de "${p.nombre}": solo quedan ${disponible.toString()} ${p.unidad.toLowerCase()} para vender` +
              (p.stockActual.gt(disponible) ? ' (el resto está vencido).' : '.'),
          );
        }
        let faltante = cant;
        let stock = p.stockActual;
        const consumos: LineaCalculada['consumos'] = [];
        for (const l of lotes) {
          if (faltante.lte(0)) break;
          const toma = l.cantidadDisponible.lt(faltante) ? l.cantidadDisponible : faltante;
          await tx.lote.update({ where: { id: l.id }, data: { cantidadDisponible: { decrement: toma } } });
          stock = stock.minus(toma);
          consumos.push({ loteId: l.id, cantidad: toma, costoUnitario: l.costoUnitario, costoTotal: r4(toma.mul(l.costoUnitario)) });
          kardex.push({
            productoId: p.id, loteId: l.id, tipo: 'VENTA', cantidad: toma.neg(), stockResultante: stock,
            costoUnitario: l.costoUnitario, usuarioId: u.id,
          });
          faltante = faltante.minus(toma);
        }
        stockNuevo.set(p.id, stock);

        const subtotal = r2(cant.mul(p.precioVenta));
        if (subtotal.lte(0)) throw new BadRequestException(`La cantidad de "${p.nombre}" es demasiado pequeña para cobrarse.`);
        const base = p.afectoIgv ? r2(subtotal.div(factorIgv)) : subtotal;
        lineas.push({
          productoId: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, cantidad: cant, precio: p.precioVenta,
          subtotal, afecto: p.afectoIgv, base, igv: subtotal.minus(base), consumos,
          costoTotal: sumar(consumos.map((c) => c.costoTotal)),
        });
      }
      for (const [pid, stock] of stockNuevo) await tx.producto.update({ where: { id: pid }, data: { stockActual: stock } });

      // ===== 5) TOTALES, PAGOS, VUELTO, REDONDEO =====
      const total = sumar(lineas.map((l) => l.subtotal));
      if (tipoComprobante === 'BOLETA' && total.gt(LIMITE_BOLETA_SIN_DOCUMENTO) && !['DNI', 'RUC'].includes(dto.clienteTipoDoc ?? '')) {
        throw new BadRequestException('Las boletas de más de S/ 700 necesitan el DNI o RUC del cliente.');
      }
      const pagos = resolverPagos(total, esFiado, dto.pagos, dto.efectivoRecibido);
      if (esFiado) {
        const nuevaDeuda = cliente!.saldoDeuda.plus(pagos.saldoPendiente);
        if (nuevaDeuda.gt(cliente!.limiteCredito)) {
          throw new ConflictException(
            `${cliente!.nombre} pasaría su límite de crédito (${soles(cliente!.limiteCredito)}). Deuda actual: ${soles(cliente!.saldoDeuda)}.`,
          );
        }
      }

      // ===== 6) CORRELATIVO (FOR UPDATE) =====
      const serie = tipoComprobante === 'BOLETA' ? config.serieBoleta : config.serieTicket;
      const corr = await tx.$queryRaw<{ id: string; ultimoNumero: number }[]>`
        SELECT id, "ultimoNumero" FROM correlativos WHERE tipo = ${tipoComprobante}::"TipoComprobante" AND serie = ${serie} FOR UPDATE`;
      if (!corr[0]) throw new ConflictException(`No está configurada la serie ${serie}.`);
      const numero = corr[0].ultimoNumero + 1;
      await tx.correlativo.update({ where: { id: corr[0].id }, data: { ultimoNumero: numero } });

      // ===== 7) GUARDAR VENTA (+ costo real de cada lote vendido para la utilidad exacta) =====
      const opGravada = sumar(lineas.filter((l) => l.afecto).map((l) => l.base));
      const opExonerada = sumar(lineas.filter((l) => !l.afecto).map((l) => l.base));
      const totalCosto = sumar(lineas.map((l) => l.costoTotal));
      const venta = await tx.venta.create({
        data: {
          cajaId: caja.id, vendedorId: u.id, clienteId: cliente?.id, tipoComprobante, serie, numero,
          clienteTipoDoc: dto.clienteTipoDoc ?? 'SIN_DOCUMENTO', clienteNumeroDoc: dto.clienteNumeroDoc,
          clienteNombre: dto.clienteNombre ?? cliente?.nombre,
          opGravada, opExonerada, igv: sumar(lineas.map((l) => l.igv)), total, redondeo: pagos.redondeo,
          totalCosto, utilidad: total.minus(totalCosto),
          montoPagado: pagos.montoPagado, efectivoRecibido: pagos.efectivoRecibido, vuelto: pagos.vuelto,
          esFiado, saldoPendiente: pagos.saldoPendiente,
          estadoSunat: tipoComprobante === 'BOLETA' ? 'PENDIENTE' : 'NO_APLICA',
          detalles: {
            create: lineas.map((l) => ({
              productoId: l.productoId, codigoProducto: l.codigo, nombreProducto: l.nombre, unidad: l.unidad as any,
              cantidad: l.cantidad, precioUnitario: l.precio, subtotal: l.subtotal, afectoIgv: l.afecto,
              baseImponible: l.base, igv: l.igv, costoTotal: l.costoTotal, utilidad: l.subtotal.minus(l.costoTotal),
              consumos: { create: l.consumos },
            })),
          },
          pagos: { create: pagos.pagos.map((p) => ({ metodoPago: p.metodo, monto: p.monto, referencia: p.referencia })) },
        },
      });
      await tx.movimientoKardex.createMany({ data: kardex.map((k) => ({ ...k, ventaId: venta.id })) });
      await tx.movimientoCaja.createMany({
        data: pagos.pagos.map((p) => ({
          cajaId: caja.id, tipo: 'VENTA' as const, metodoPago: p.metodo, monto: p.monto, ventaId: venta.id,
          usuarioId: u.id, descripcion: `Venta ${serie}-${String(numero).padStart(8, '0')}`,
        })),
      });

      // ===== 8) FIADO =====
      if (esFiado && cliente) {
        const nuevaDeuda = cliente.saldoDeuda.plus(pagos.saldoPendiente);
        await tx.cliente.update({ where: { id: cliente.id }, data: { saldoDeuda: nuevaDeuda } });
        await tx.movimientoCredito.create({
          data: { clienteId: cliente.id, tipo: 'CARGO', monto: pagos.saldoPendiente, saldoResultante: nuevaDeuda, ventaId: venta.id, usuarioId: u.id },
        });
      }
      return tx.venta.findUniqueOrThrow({ where: { id: venta.id }, include: { detalles: { include: { consumos: true } }, pagos: true } });
    });
    return vistaVenta(resultado, u.rol === 'ADMIN');
  }

  private validarDocumentoCliente(dto: CrearVentaDto) {
    const { clienteTipoDoc: t, clienteNumeroDoc: n } = dto;
    if (!t || t === 'SIN_DOCUMENTO') return;
    if (t === 'DNI' && !/^\d{8}$/.test(n ?? '')) throw new BadRequestException('El DNI debe tener 8 dígitos.');
    if (t === 'RUC' && !/^(10|15|17|20)\d{9}$/.test(n ?? '')) throw new BadRequestException('El RUC debe tener 11 dígitos.');
  }

  // ====================== ANULACIÓN (solo ADMIN) ======================
  /** Fallos de contraseña al autorizar anulaciones: 5 seguidos => 5 minutos de espera. */
  private fallosAutorizacion = { n: 0, hasta: 0 };

  /** Quién autoriza la anulación: el propio administrador, o el administrador cuya contraseña escribió el vendedor. */
  private async autorizador(actor: UsuarioActual, dto: AnularVentaDto) {
    if (actor.rol === 'ADMIN') return { id: actor.id, nombre: actor.nombre };
    if (!dto.autorizaUsuario || !dto.autorizaClave) {
      throw new ForbiddenException('Para anular, el dueño debe escribir su usuario y contraseña.');
    }
    const f = this.fallosAutorizacion;
    if (f.n >= 5 && f.hasta > Date.now()) throw new ForbiddenException('Demasiados intentos. Espera 5 minutos.');
    const jefe = await this.prisma.real.usuario.findUnique({ where: { username: dto.autorizaUsuario.trim().toLowerCase() } });
    const ok = !!jefe && jefe.activo && jefe.rol === 'ADMIN' && (await bcrypt.compare(dto.autorizaClave, jefe.passwordHash));
    if (!ok || !jefe) {
      this.fallosAutorizacion = { n: (f.hasta > Date.now() ? f.n : 0) + 1, hasta: Date.now() + 5 * 60000 };
      throw new ForbiddenException('El usuario o la contraseña del dueño no son correctos.');
    }
    this.fallosAutorizacion = { n: 0, hasta: 0 };
    return { id: jefe.id, nombre: jefe.nombre };
  }

  /**
   * ANULAR una venta por error o emergencia: devuelve el stock a los mismos lotes, saca el dinero de la caja
   * y borra la deuda si fue fiada. La venta NO desaparece: queda marcada ANULADA con motivo, quién y cuándo.
   */
  async anular(ventaId: string, dto: AnularVentaDto, actor: UsuarioActual) {
    const pre = await this.prisma.venta.findUnique({
      where: { id: ventaId },
      include: { pagos: true, detalles: { include: { consumos: true } }, caja: { select: { estado: true } } },
    });
    if (!pre) throw new NotFoundException('Venta no encontrada.');
    if (pre.estado === 'ANULADA') throw new ConflictException('Esta venta ya fue anulada.');
    if (actor.rol !== 'ADMIN' && pre.vendedorId !== actor.id) throw new ForbiddenException('Solo puedes anular tus propias ventas. Pide al dueño que lo haga.');
    const autoriza = await this.autorizador(actor, dto);

    return this.prisma.tx(async (tx) => {
      // Orden global: caja -> cliente -> venta -> producto -> lote
      // El dinero se devuelve en la caja original si sigue abierta; si no, en la caja abierta de quien anula.
      let cajaDestinoId: string | null = null;
      if (pre.pagos.length > 0) {
        if (pre.caja.estado === 'ABIERTA') cajaDestinoId = pre.cajaId;
        else {
          const cajaAdmin = await tx.caja.findUnique({ where: { usuarioAbiertaId: actor.id } });
          if (!cajaAdmin) throw new ConflictException('La caja de esa venta ya está cerrada. ABRE tu caja para devolver el dinero desde ahí.');
          cajaDestinoId = cajaAdmin.id;
        }
        await bloquearCajaCompartida(tx, cajaDestinoId);
      }
      if (pre.clienteId && pre.esFiado) await bloquearCliente(tx, pre.clienteId);

      const f = await tx.$queryRaw<{ estado: string }[]>`SELECT estado::text AS estado FROM ventas WHERE id = ${ventaId} FOR UPDATE`;
      if (f[0]?.estado === 'ANULADA') throw new ConflictException('Esta venta ya fue anulada.');
      if (pre.esFiado && (await tx.abonoAplicacion.count({ where: { ventaId } })) > 0) {
        throw new ConflictException('Esta venta fiada ya recibió abonos. Para anularla primero hay que resolver esos abonos con el administrador.');
      }

      // Devolver stock EXACTAMENTE a los mismos lotes.
      const consumos = pre.detalles.flatMap((d) => d.consumos.map((c) => ({ ...c, productoId: d.productoId })));
      const productos = await bloquearProductos(tx, consumos.map((c) => c.productoId));
      await bloquearLotesPorId(tx, consumos.map((c) => c.loteId));
      const stock = new Map(productos.map((p) => [p.id, p.stockActual]));
      for (const c of consumos) {
        await tx.lote.update({ where: { id: c.loteId }, data: { cantidadDisponible: { increment: c.cantidad } } });
        const nuevo = stock.get(c.productoId)!.plus(c.cantidad);
        stock.set(c.productoId, nuevo);
        await tx.movimientoKardex.create({
          data: {
            productoId: c.productoId, loteId: c.loteId, tipo: 'ANULACION_VENTA', cantidad: c.cantidad, stockResultante: nuevo,
            costoUnitario: c.costoUnitario, usuarioId: actor.id, ventaId, nota: `Anulación: ${dto.motivo}`,
          },
        });
      }
      for (const [pid, s] of stock) await tx.producto.update({ where: { id: pid }, data: { stockActual: s } });

      // Revertir el dinero.
      if (cajaDestinoId) {
        await tx.movimientoCaja.createMany({
          data: pre.pagos.map((p) => ({
            cajaId: cajaDestinoId!, tipo: 'ANULACION_VENTA' as const, metodoPago: p.metodoPago, monto: p.monto.neg(), ventaId,
            usuarioId: actor.id, descripcion: `Anulación venta ${pre.serie}-${String(pre.numero).padStart(8, '0')}`,
          })),
        });
      }
      // Revertir la deuda.
      if (pre.esFiado && pre.clienteId && pre.saldoPendiente.gt(0)) {
        const c = await tx.cliente.findUniqueOrThrow({ where: { id: pre.clienteId } });
        const nueva = c.saldoDeuda.minus(pre.saldoPendiente);
        await tx.cliente.update({ where: { id: c.id }, data: { saldoDeuda: nueva } });
        await tx.movimientoCredito.create({
          data: { clienteId: c.id, tipo: 'ANULACION_CARGO', monto: pre.saldoPendiente, saldoResultante: nueva, ventaId, usuarioId: actor.id },
        });
      }
      const anulada = await tx.venta.update({
        where: { id: ventaId },
        data: { estado: 'ANULADA', motivoAnulacion: dto.motivo.trim(), anuladaPorId: autoriza.id, fechaAnulacion: new Date(), saldoPendiente: 0 },
      });
      await auditar(tx, {
        usuarioId: autoriza.id, accion: 'ANULACION_VENTA', entidad: 'Venta', entidadId: ventaId,
        detalle: {
          comprobante: `${pre.serie}-${pre.numero}`, total: pre.total.toString(), motivo: dto.motivo.trim(),
          ...(actor.id !== autoriza.id ? { pedidoPor: actor.nombre, autorizadoPor: autoriza.nombre } : {}),
        },
      });
      return anulada;
    });
  }

  // ====================== Consultas ======================
  async listar(f: FiltroVentasDto, u: UsuarioActual) {
    const where: Prisma.VentaWhereInput = {
      estado: f.estado, clienteId: f.clienteId,
      vendedorId: u.rol === 'ADMIN' ? undefined : u.id,
      fecha: {
        gte: f.desde ? inicioDiaLima(f.desde.slice(0, 10)) : undefined,
        lt: f.hasta ? finDiaLimaExclusivo(f.hasta.slice(0, 10)) : undefined,
      },
    };
    const { take, skip, pagina, limite } = paginar(f);
    const [total, datos] = await Promise.all([
      this.prisma.venta.count({ where }),
      this.prisma.venta.findMany({
        where, take, skip, orderBy: { fecha: 'desc' },
        include: { pagos: true, vendedor: { select: { nombre: true } } },
      }),
    ]);
    return { datos: datos.map((v) => vistaVenta(v, u.rol === 'ADMIN')), total, pagina, limite };
  }

  async obtener(id: string, u: UsuarioActual) {
    const v = await this.prisma.venta.findUnique({
      where: { id },
      include: { detalles: true, pagos: true, vendedor: { select: { nombre: true } }, cliente: true },
    });
    if (!v) throw new NotFoundException('Venta no encontrada.');
    if (u.rol !== 'ADMIN' && v.vendedorId !== u.id) throw new ForbiddenException('Esa venta no es tuya.');
    return vistaVenta(v, u.rol === 'ADMIN');
  }
}
