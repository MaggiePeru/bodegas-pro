import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { spawnSync } from 'child_process';
import { existsSync } from 'fs';
import { basename, join } from 'path';
import { IsBoolean, IsIn, IsOptional, IsString } from 'class-validator';
import { auditar } from '../../common/auditoria';
import { UsuarioActual } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';

export const FRASE_CONFIRMACION = 'EMPEZAR DE CERO';

export class EmpezarDeCeroDto {
  /** Contraseña del administrador que lo pide (por si dejaron la sesión abierta). */
  @IsString() clave: string;
  /** Debe escribir exactamente EMPEZAR DE CERO. */
  @IsString() confirmacion: string;
  /** CERO = todo el stock en 0 (se cargará con Compras). MANTENER = se queda el stock que hay ahora. */
  @IsIn(['CERO', 'MANTENER']) stock: 'CERO' | 'MANTENER';
  /** true = también borra los clientes de fiado. */
  @IsBoolean() borrarClientes: boolean;
  /** Solo si la copia de seguridad falló y el dueño decide seguir igual. */
  @IsOptional() @IsBoolean() sinCopia?: boolean;
}

/** Busca scripts/respaldo.js tanto en desarrollo (src) como compilado (dist). */
function rutaRespaldo() {
  for (const r of [join(__dirname, '..', '..', '..', 'scripts', 'respaldo.js'), join(__dirname, '..', '..', '..', '..', 'scripts', 'respaldo.js'), join(process.cwd(), 'scripts', 'respaldo.js')]) {
    if (existsSync(r)) return r;
  }
  return null;
}

/**
 * EMPEZAR DE CERO: deja la bodega lista para vender de verdad después de la demostración o las pruebas.
 * Borra: ventas, comprobantes, cajas, fiados y abonos, compras, mermas, kardex y el registro "quién hizo qué".
 * Conserva: productos, precios, categorías, proveedores, usuarios y datos del negocio.
 * Antes saca una copia de seguridad (se puede volver atrás con RESTAURAR-RESPALDO).
 */
@Injectable()
export class EmpezarDeCeroService {
  private readonly log = new Logger('EmpezarDeCero');
  constructor(private readonly prisma: PrismaService) {}

  async ejecutar(dto: EmpezarDeCeroDto, u: UsuarioActual, desdePractica = false) {
    if (desdePractica) throw new ForbiddenException('Sal del modo práctica para hacer esto.');
    if (dto.confirmacion.trim().toUpperCase() !== FRASE_CONFIRMACION) {
      throw new BadRequestException(`Escribe exactamente: ${FRASE_CONFIRMACION}`);
    }
    const db = this.prisma.real;
    const admin = await db.usuario.findUnique({ where: { id: u.id } });
    if (!admin || admin.rol !== 'ADMIN' || !(await bcrypt.compare(dto.clave, admin.passwordHash))) {
      throw new ForbiddenException('La contraseña no es correcta.');
    }

    // 1) Copia de seguridad antes de borrar
    let copia: string | null = null;
    if (!dto.sinCopia) {
      const script = rutaRespaldo();
      const r = script
        ? spawnSync(process.execPath, [script, '--motivo', 'antes-de-empezar-de-cero'], { env: process.env, encoding: 'utf8', windowsHide: true, timeout: 300000 })
        : null;
      const m = r?.stdout?.match(/OK: (.+\.dump)/);
      if (!r || r.status !== 0 || !m) {
        const detalle = (r?.stderr || r?.stdout || 'no se encontró el programa de copias').trim().split('\n').pop();
        throw new ConflictException({ message: `No se pudo sacar la copia de seguridad (${detalle}). No se borró nada.`, codigo: 'SIN_COPIA' });
      }
      copia = basename(m[1].trim());
    }

    // 2) Borrar movimientos (TRUNCATE: los registros protegidos solo se pueden vaciar así, nunca editar)
    const conteo = await db.$queryRawUnsafe<{ ventas: number; cajas: number; clientes: number }[]>(
      `SELECT (SELECT count(*) FROM ventas)::int AS ventas, (SELECT count(*) FROM cajas)::int AS cajas, (SELECT count(*) FROM clientes)::int AS clientes`,
    );
    await db.$transaction(async (tx) => {
      const tablas = [
        'kardex', 'auditoria', 'movimientos_caja', 'movimientos_credito', 'venta_detalle_lotes', 'abono_aplicaciones',
        'pagos_venta', 'venta_detalles', 'abonos_fiado', 'mermas', 'ventas', 'cajas',
      ];
      if (dto.stock === 'CERO') tablas.push('lotes', 'compra_detalles', 'compras');
      if (dto.borrarClientes) tablas.push('clientes');
      await tx.$executeRawUnsafe(`TRUNCATE ${tablas.join(', ')} RESTART IDENTITY`);

      if (dto.stock === 'CERO') {
        await tx.$executeRawUnsafe(`UPDATE productos SET "stockActual" = 0`);
      } else {
        // Se queda el stock de hoy como "stock inicial"; las compras de prueba se borran.
        await tx.$executeRawUnsafe(`DELETE FROM lotes WHERE "cantidadDisponible" <= 0`);
        await tx.$executeRawUnsafe(`UPDATE lotes SET "compraDetalleId" = NULL, "cantidadInicial" = "cantidadDisponible", "fechaIngreso" = now()`);
        await tx.$executeRawUnsafe(`DELETE FROM compra_detalles`);
        await tx.$executeRawUnsafe(`DELETE FROM compras`);
        await tx.$executeRawUnsafe(`UPDATE productos p SET "stockActual" = COALESCE((SELECT sum("cantidadDisponible") FROM lotes l WHERE l."productoId" = p.id), 0)`);
        await tx.$executeRawUnsafe(`
          INSERT INTO kardex ("productoId", "loteId", tipo, cantidad, "stockResultante", "costoUnitario", "usuarioId", nota)
          SELECT l."productoId", l.id, 'STOCK_INICIAL', l."cantidadDisponible",
                 sum(l."cantidadDisponible") OVER (PARTITION BY l."productoId" ORDER BY l."fechaVencimiento" NULLS LAST, l.id),
                 l."costoUnitario", $1, 'Stock al empezar de cero'
            FROM lotes l`, u.id);
      }
      if (!dto.borrarClientes) await tx.$executeRawUnsafe(`UPDATE clientes SET "saldoDeuda" = 0`);
      await tx.$executeRawUnsafe(`UPDATE correlativos SET "ultimoNumero" = 0`);
      await auditar(tx as any, {
        usuarioId: u.id, accion: 'DATOS_REINICIADOS', entidad: 'Sistema', entidadId: '1',
        detalle: { stock: dto.stock, borrarClientes: dto.borrarClientes, copia, borrado: conteo[0] },
      });
    }, { maxWait: 20000, timeout: 120000 });

    this.log.warn(`EMPEZAR DE CERO por ${u.username}: ${conteo[0].ventas} ventas y ${conteo[0].cajas} cajas borradas. Copia: ${copia ?? 'ninguna'}`);
    return { mensaje: 'Listo: la bodega empieza de cero.', copia, borrado: conteo[0] };
  }
}
