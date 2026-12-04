import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { auditar } from '../../common/auditoria';
import { UsuarioActual } from '../../common/decorators';
import { bloquearCajaCompartida, bloquearCliente } from '../../common/bloqueos';
import { D, r2, soles } from '../../common/money';
import { paginar, PaginacionDto } from '../../common/paginacion';
import { MetodoPago, TipoDocumento } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export class CrearClienteDto {
  @IsString() @IsNotEmpty() nombre: string;
  @IsOptional() @IsEnum(TipoDocumento) tipoDocumento?: TipoDocumento;
  @IsOptional() @IsString() numeroDocumento?: string;
  @IsOptional() @IsString() telefono?: string;
  @IsOptional() @IsString() direccion?: string;
  /** Solo el ADMIN puede fijar el límite de crédito. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) limiteCredito?: number;
}
export class ActualizarClienteDto {
  @IsOptional() @IsString() @IsNotEmpty() nombre?: string;
  @IsOptional() @IsString() telefono?: string;
  @IsOptional() @IsString() direccion?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) limiteCredito?: number;
}
export class BuscarClientesDto extends PaginacionDto {
  @IsOptional() @IsString() q?: string;
}
export class AbonoDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) monto: number;
  @IsEnum(MetodoPago) metodoPago: MetodoPago;
  @IsOptional() @IsString() referencia?: string;
  @IsOptional() @IsString() nota?: string;
}

function validarDocumento(tipo?: TipoDocumento, numero?: string) {
  if (!numero) return;
  if (tipo === 'DNI' && !/^\d{8}$/.test(numero)) throw new BadRequestException('El DNI debe tener 8 dígitos.');
  if (tipo === 'RUC' && !/^(10|15|17|20)\d{9}$/.test(numero)) throw new BadRequestException('El RUC debe tener 11 dígitos y empezar con 10, 15, 17 o 20.');
}

@Injectable()
export class ClientesService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(f: BuscarClientesDto) {
    const terminos = (f.q ?? '').trim().split(/\s+/).filter(Boolean);
    const where = {
      activo: true,
      AND: terminos.map((t) => ({ OR: [{ nombre: { contains: t, mode: 'insensitive' as const } }, { numeroDocumento: { contains: t } }] })),
    };
    const { take, skip, pagina, limite } = paginar(f);
    const [total, datos] = await Promise.all([
      this.prisma.cliente.count({ where }),
      this.prisma.cliente.findMany({ where, take, skip, orderBy: { nombre: 'asc' } }),
    ]);
    return { datos, total, pagina, limite };
  }

  async crear(dto: CrearClienteDto, u: UsuarioActual) {
    validarDocumento(dto.tipoDocumento, dto.numeroDocumento);
    if (dto.numeroDocumento && (await this.prisma.cliente.findUnique({ where: { numeroDocumento: dto.numeroDocumento } }))) {
      throw new ConflictException('Ya existe un cliente con ese documento.');
    }
    return this.prisma.cliente.create({
      data: { ...dto, nombre: dto.nombre.trim(), limiteCredito: u.rol === 'ADMIN' ? D(dto.limiteCredito ?? 0) : D(0) },
    });
  }

  async actualizar(id: string, dto: ActualizarClienteDto, u: UsuarioActual) {
    if (dto.limiteCredito !== undefined && u.rol !== 'ADMIN') {
      throw new BadRequestException('Solo el administrador puede cambiar el límite de crédito.');
    }
    const existe = await this.prisma.cliente.findUnique({ where: { id } });
    if (!existe) throw new NotFoundException('Cliente no encontrado.');
    return this.prisma.cliente.update({ where: { id }, data: dto });
  }

  /** Estado de cuenta visual: deudas pendientes + todos los cargos y abonos con saldo resultante. */
  async estadoCuenta(id: string) {
    const cliente = await this.prisma.cliente.findUnique({ where: { id } });
    if (!cliente) throw new NotFoundException('Cliente no encontrado.');
    const [pendientes, movimientos] = await Promise.all([
      this.prisma.venta.findMany({
        where: { clienteId: id, estado: 'COMPLETADA', saldoPendiente: { gt: 0 } },
        orderBy: { fecha: 'asc' },
        select: { id: true, serie: true, numero: true, fecha: true, total: true, montoPagado: true, saldoPendiente: true },
      }),
      this.prisma.movimientoCredito.findMany({
        where: { clienteId: id }, orderBy: { creadoEn: 'desc' }, take: 100,
        include: { venta: { select: { serie: true, numero: true } }, usuario: { select: { nombre: true } } },
      }),
    ]);
    return {
      cliente,
      deudaTotal: cliente.saldoDeuda,
      disponible: cliente.limiteCredito.minus(cliente.saldoDeuda),
      ventasPendientes: pendientes,
      movimientos,
    };
  }

  /** Abono parcial: se aplica a las deudas más antiguas primero y entra a la caja del que cobra. */
  async abonar(clienteId: string, dto: AbonoDto, u: UsuarioActual) {
    const monto = r2(dto.monto);
    const caja = await this.prisma.caja.findUnique({ where: { usuarioAbiertaId: u.id } });
    if (!caja) throw new ConflictException('Para recibir un abono primero debes ABRIR tu caja.');

    return this.prisma.tx(async (tx) => {
      await bloquearCajaCompartida(tx, caja.id); // orden global: caja -> cliente -> venta
      const cliente = await bloquearCliente(tx, clienteId);
      if (!cliente) throw new NotFoundException('Cliente no encontrado.');
      if (cliente.saldoDeuda.isZero()) throw new ConflictException('Este cliente no tiene deudas.');
      if (monto.gt(cliente.saldoDeuda)) {
        throw new ConflictException(`El abono (${soles(monto)}) es mayor que la deuda (${soles(cliente.saldoDeuda)}).`);
      }
      const pendientes = await tx.$queryRaw<{ id: string; saldoPendiente: any }[]>`
        SELECT id, "saldoPendiente" FROM ventas
         WHERE "clienteId" = ${clienteId} AND estado = 'COMPLETADA' AND "saldoPendiente" > 0
         ORDER BY fecha ASC, id ASC FOR UPDATE`;

      const abono = await tx.abonoFiado.create({
        data: { clienteId, cajaId: caja.id, usuarioId: u.id, monto, metodoPago: dto.metodoPago, referencia: dto.referencia, nota: dto.nota },
      });
      let restante = monto;
      for (const v of pendientes) {
        if (restante.lte(0)) break;
        const saldo = D(v.saldoPendiente);
        const aplica = restante.lt(saldo) ? restante : saldo;
        await tx.abonoAplicacion.create({ data: { abonoId: abono.id, ventaId: v.id, monto: aplica } });
        await tx.venta.update({ where: { id: v.id }, data: { saldoPendiente: { decrement: aplica } } });
        restante = restante.minus(aplica);
      }
      const nuevoSaldo = cliente.saldoDeuda.minus(monto);
      await tx.cliente.update({ where: { id: clienteId }, data: { saldoDeuda: nuevoSaldo } });
      await tx.movimientoCredito.create({
        data: { clienteId, tipo: 'ABONO', monto, saldoResultante: nuevoSaldo, abonoId: abono.id, usuarioId: u.id },
      });
      await tx.movimientoCaja.create({
        data: { cajaId: caja.id, tipo: 'ABONO_FIADO', metodoPago: dto.metodoPago, monto, abonoId: abono.id, usuarioId: u.id, descripcion: `Abono de ${cliente.nombre}` },
      });
      await auditar(tx, {
        usuarioId: u.id, accion: 'ABONO_FIADO', entidad: 'AbonoFiado', entidadId: abono.id,
        detalle: { cliente: cliente.nombre, monto: monto.toString(), metodo: dto.metodoPago, saldoRestante: nuevoSaldo.toString() },
      });
      return { abono, saldoRestante: nuevoSaldo };
    });
  }
}
