import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { auditar } from '../../common/auditoria';
import { bloquearProductos } from '../../common/bloqueos';
import { D, r3, r4 } from '../../common/money';
import { paginar } from '../../common/paginacion';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ActualizarProductoDto, BuscarProductosDto, CrearCategoriaDto, CrearProductoDto, CrearProveedorDto } from './catalogo.dto';

const UNIDADES_PESO = ['KG', 'GRAMO', 'LITRO', 'ML'];

/** El VENDEDOR no ve costos ni márgenes. */
export function vistaProducto<T extends Record<string, any>>(p: T, esAdmin: boolean) {
  if (esAdmin) return p;
  const { precioCompra, ...resto } = p;
  return resto;
}

@Injectable()
export class CatalogoService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- Búsqueda ----------
  async buscar(f: BuscarProductosDto, esAdmin: boolean) {
    const terminos = (f.q ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 6);
    const where: Prisma.ProductoWhereInput = {
      activo: f.incluirInactivos ? undefined : true,
      categoriaId: f.categoriaId,
    };
    const filtros: Prisma.Sql[] = [];
    // Cada palabra debe aparecer en el nombre o en el código, sin importar tildes ni mayúsculas ("atun" encuentra "Atún").
    for (const t of terminos) {
      const patron = `%${t.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
      filtros.push(Prisma.sql`(unaccent(nombre) ILIKE unaccent(${patron}) OR codigo ILIKE ${patron})`);
    }
    if (f.soloStockBajo) filtros.push(Prisma.sql`activo AND "stockActual" <= "stockMinimo"`);
    if (filtros.length) {
      const ids = await this.prisma.$queryRaw<{ id: string }[]>`SELECT id FROM productos WHERE ${Prisma.join(filtros, ' AND ')} LIMIT 5000`;
      where.id = { in: ids.map((i) => i.id) };
    }
    const { take, skip, pagina, limite } = paginar(f);
    const [total, datos] = await Promise.all([
      this.prisma.producto.count({ where }),
      this.prisma.producto.findMany({
        where, take, skip, orderBy: { nombre: 'asc' },
        include: { categoria: { select: { id: true, nombre: true } } },
      }),
    ]);
    return { datos: datos.map((p) => vistaProducto(p, esAdmin)), total, pagina, limite };
  }

  /** Para lector de código de barras: coincidencia exacta. */
  async porCodigo(codigo: string, esAdmin: boolean) {
    const p = await this.prisma.producto.findFirst({
      where: { codigo: { equals: codigo.trim(), mode: 'insensitive' }, activo: true },
      include: { categoria: { select: { id: true, nombre: true } } },
    });
    if (!p) throw new NotFoundException(`No existe un producto con el código "${codigo}".`);
    return vistaProducto(p, esAdmin);
  }

  async obtener(id: string, esAdmin: boolean) {
    const p = await this.prisma.producto.findUnique({ where: { id }, include: { categoria: true, proveedor: true } });
    if (!p) throw new NotFoundException('Producto no encontrado.');
    return vistaProducto(p, esAdmin);
  }

  // ---------- Crear ----------
  async crear(dto: CrearProductoDto, adminId: string) {
    if (!dto.categoriaId && !dto.categoriaNombre) {
      throw new BadRequestException('Elige una categoría (o escribe el nombre de una nueva).');
    }
    const esPorPeso = dto.esPorPeso ?? false;
    const unidad = dto.unidad ?? (esPorPeso ? 'KG' : 'UNIDAD');
    if (esPorPeso && !UNIDADES_PESO.includes(unidad)) {
      throw new BadRequestException('Un producto al peso debe medirse en KG, GRAMO, LITRO o ML.');
    }
    const codigo = (dto.codigo ?? `P${Date.now().toString(36).toUpperCase()}`).trim();
    const stockInicial = r3(dto.stockInicial ?? 0);
    if (!esPorPeso && !stockInicial.isInteger()) throw new BadRequestException('Este producto se cuenta por unidad: el stock debe ser entero.');

    return this.prisma.tx(async (tx) => {
      if (await tx.producto.findUnique({ where: { codigo } })) {
        throw new ConflictException(`Ya existe un producto con el código "${codigo}".`);
      }
      let categoriaId = dto.categoriaId;
      if (!categoriaId) {
        const nombre = dto.categoriaNombre!.trim();
        const existente = await tx.categoria.findFirst({ where: { nombre: { equals: nombre, mode: 'insensitive' } } });
        categoriaId = existente?.id ?? (await tx.categoria.create({ data: { nombre } })).id;
      }
      const p = await tx.producto.create({
        data: {
          codigo, nombre: dto.nombre.trim(), categoriaId, proveedorId: dto.proveedorId,
          unidad, esPorPeso, afectoIgv: dto.afectoIgv ?? true,
          precioCompra: r4(dto.precioCompra), precioVenta: D(dto.precioVenta),
          stockMinimo: r3(dto.stockMinimo ?? 0), stockActual: stockInicial,
        },
      });
      if (stockInicial.gt(0)) {
        const lote = await tx.lote.create({
          data: {
            productoId: p.id, costoUnitario: r4(dto.precioCompra), cantidadInicial: stockInicial, cantidadDisponible: stockInicial,
            fechaVencimiento: dto.fechaVencimiento ? new Date(dto.fechaVencimiento.slice(0, 10)) : null,
          },
        });
        await tx.movimientoKardex.create({
          data: {
            productoId: p.id, loteId: lote.id, tipo: 'STOCK_INICIAL', cantidad: stockInicial, stockResultante: stockInicial,
            costoUnitario: r4(dto.precioCompra), usuarioId: adminId, nota: 'Stock inicial al crear el producto',
          },
        });
      }
      await auditar(tx, { usuarioId: adminId, accion: 'PRODUCTO_CREADO', entidad: 'Producto', entidadId: p.id, detalle: { codigo, nombre: p.nombre } });
      return p;
    });
  }

  // ---------- Actualizar (con historial de precios) ----------
  async actualizar(id: string, dto: ActualizarProductoDto, adminId: string) {
    return this.prisma.tx(async (tx) => {
      const [actual] = await bloquearProductos(tx, [id]);
      if (!actual) throw new NotFoundException('Producto no encontrado.');
      const data: Prisma.ProductoUncheckedUpdateInput = {};
      if (dto.codigo !== undefined && dto.codigo.trim() !== actual.codigo) {
        const codigo = dto.codigo.trim();
        const otro = await tx.producto.findFirst({ where: { codigo: { equals: codigo, mode: 'insensitive' }, id: { not: id } }, select: { nombre: true } });
        if (otro) throw new ConflictException(`El código ${codigo} ya lo tiene "${otro.nombre}".`);
        data.codigo = codigo;
        await auditar(tx, {
          usuarioId: adminId, accion: 'PRODUCTO_EDITADO', entidad: 'Producto', entidadId: id,
          detalle: { producto: actual.nombre, codigoAnterior: actual.codigo, codigoNuevo: codigo },
        });
      }
      if (dto.nombre !== undefined) data.nombre = dto.nombre.trim();
      if (dto.categoriaId !== undefined) data.categoriaId = dto.categoriaId;
      if (dto.proveedorId !== undefined) data.proveedorId = dto.proveedorId;
      if (dto.unidad !== undefined) data.unidad = dto.unidad;
      if (dto.esPorPeso !== undefined) data.esPorPeso = dto.esPorPeso;
      if (dto.afectoIgv !== undefined) data.afectoIgv = dto.afectoIgv;
      if (dto.stockMinimo !== undefined) data.stockMinimo = r3(dto.stockMinimo);
      const nuevoCompra = dto.precioCompra !== undefined ? r4(dto.precioCompra) : actual.precioCompra;
      const nuevoVenta = dto.precioVenta !== undefined ? D(dto.precioVenta) : actual.precioVenta;
      const cambioPrecio = !nuevoCompra.equals(actual.precioCompra) || !nuevoVenta.equals(actual.precioVenta);
      if (cambioPrecio) {
        data.precioCompra = nuevoCompra;
        data.precioVenta = nuevoVenta;
        await tx.historialPrecio.create({
          data: {
            productoId: id, usuarioId: adminId,
            precioCompraAnterior: actual.precioCompra, precioCompraNuevo: nuevoCompra,
            precioVentaAnterior: actual.precioVenta, precioVentaNuevo: nuevoVenta,
          },
        });
        await auditar(tx, {
          usuarioId: adminId, accion: 'CAMBIO_PRECIO', entidad: 'Producto', entidadId: id,
          detalle: {
            antes: { compra: actual.precioCompra.toString(), venta: actual.precioVenta.toString() },
            despues: { compra: nuevoCompra.toString(), venta: nuevoVenta.toString() },
          },
        });
      }
      return tx.producto.update({ where: { id }, data });
    });
  }

  // ---------- Borrado lógico ----------
  async desactivar(id: string, adminId: string) {
    return this.cambiarActivo(id, false, adminId);
  }
  async reactivar(id: string, adminId: string) {
    return this.cambiarActivo(id, true, adminId);
  }
  private async cambiarActivo(id: string, activo: boolean, adminId: string) {
    return this.prisma.tx(async (tx) => {
      const [p] = await bloquearProductos(tx, [id]);
      if (!p) throw new NotFoundException('Producto no encontrado.');
      const r = await tx.producto.update({ where: { id }, data: { activo, desactivadoEn: activo ? null : new Date() } });
      await auditar(tx, {
        usuarioId: adminId, accion: 'PRODUCTO_DESACTIVADO', entidad: 'Producto', entidadId: id,
        detalle: { activo, nombre: p.nombre },
      });
      return r;
    });
  }

  historialPrecios(productoId: string) {
    return this.prisma.historialPrecio.findMany({
      where: { productoId }, orderBy: { creadoEn: 'desc' },
      include: { usuario: { select: { nombre: true } } },
    });
  }

  // ---------- Categorías y proveedores ----------
  categorias() {
    return this.prisma.categoria.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } });
  }
  async crearCategoria(dto: CrearCategoriaDto) {
    const nombre = dto.nombre.trim();
    if (await this.prisma.categoria.findFirst({ where: { nombre: { equals: nombre, mode: 'insensitive' } } })) {
      throw new ConflictException('Esa categoría ya existe.');
    }
    return this.prisma.categoria.create({ data: { nombre } });
  }
  proveedores() {
    return this.prisma.proveedor.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } });
  }
  crearProveedor(dto: CrearProveedorDto) {
    return this.prisma.proveedor.create({ data: { ...dto, nombre: dto.nombre.trim() } });
  }
}
