import * as bcrypt from 'bcryptjs';
import { readFileSync } from 'fs';
import { join } from 'path';
import { hoyLimaYmd } from '../common/fechas';
import { D } from '../common/money';
import { PrismaClient, UnidadMedida } from '../generated/prisma/client';

/** Sube este número cuando cambie catalogo-peru.json: las bases existentes importarán lo nuevo una sola vez. */
export const CATALOGO_VERSION = 2;

interface ProductoCatalogo {
  codigo: string; nombre: string; categoria: string; subcategoria?: string; unidad: UnidadMedida; esPorPeso: boolean;
  costo: number; venta: number; stock: number; minimo: number; afectoIgv: boolean;
  /** Días hasta el vencimiento del stock de ejemplo (aproximado por tipo de producto). null = no vence. */
  venceEnDias: number | null;
}

export function leerCatalogo(): ProductoCatalogo[] {
  const ruta = join(__dirname, '..', '..', 'prisma', 'catalogo-peru.json');
  return JSON.parse(readFileSync(ruta, 'utf8'));
}

const enDias = (n: number | null) => (n === null ? null : new Date(new Date(hoyLimaYmd()).getTime() + n * 86400000));
const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Configuración base, series de comprobantes y usuarios iniciales. Es idempotente. */
export async function asegurarBase(prisma: PrismaClient, opciones: { crearUsuarios?: boolean } = {}) {
  const nombreInicial = process.env.SEED_NOMBRE_NEGOCIO?.trim();
  await prisma.configuracion.upsert({ where: { id: 1 }, update: {}, create: { id: 1, ...(nombreInicial ? { nombreNegocio: nombreInicial.slice(0, 80) } : {}) } });
  const cfg = await prisma.configuracion.findUniqueOrThrow({ where: { id: 1 } });
  await prisma.correlativo.upsert({ where: { tipo_serie: { tipo: 'TICKET', serie: cfg.serieTicket } }, update: {}, create: { tipo: 'TICKET', serie: cfg.serieTicket } });
  await prisma.correlativo.upsert({ where: { tipo_serie: { tipo: 'BOLETA', serie: cfg.serieBoleta } }, update: {}, create: { tipo: 'BOLETA', serie: cfg.serieBoleta } });

  if (opciones.crearUsuarios !== false && (await prisma.usuario.count()) === 0) {
    const rondas = Number(process.env.BCRYPT_ROUNDS ?? 10);
    const claveAdmin = process.env.SEED_ADMIN_PASSWORD ?? 'Admin#2026';
    const claveVend = process.env.SEED_VENDEDOR_PASSWORD ?? 'Vende#2026';
    await prisma.usuario.create({ data: { nombre: 'Administrador', username: 'admin', passwordHash: await bcrypt.hash(claveAdmin, rondas), rol: 'ADMIN' } });
    await prisma.usuario.create({ data: { nombre: 'Vendedor de mostrador', username: 'vendedor', passwordHash: await bcrypt.hash(claveVend, rondas), rol: 'VENDEDOR' } });
    console.log(`[seed] Usuarios creados: admin / ${claveAdmin}  y  vendedor / ${claveVend}  — CÁMBIALAS al ingresar.`);
  }
}

/**
 * Importa el catálogo de productos peruanos UNA sola vez por versión (queda anotado en Configuración).
 * - Nunca duplica: salta productos cuyo código o nombre ya exista.
 * - Con STOCK_DE_EJEMPLO=true (por defecto) carga stock y vencimientos de EJEMPLO para poder probar.
 *   Antes de usar el sistema de verdad, pon STOCK_DE_EJEMPLO=false en el archivo .env.
 */
export async function importarCatalogo(prisma: PrismaClient, opciones: { forzar?: boolean } = {}) {
  const cfg = await prisma.configuracion.findUniqueOrThrow({ where: { id: 1 } });
  if (!opciones.forzar && cfg.catalogoVersion >= CATALOGO_VERSION) return 0;
  // El dueño eligió empezar con el catálogo vacío: se anota para no volver a ofrecerlo en cada arranque.
  if (process.env.CARGAR_CATALOGO === 'false') {
    await prisma.configuracion.update({ where: { id: 1 }, data: { catalogoVersion: CATALOGO_VERSION } });
    return 0;
  }
  const admin = await prisma.usuario.findFirst({ where: { rol: 'ADMIN' }, orderBy: { creadoEn: 'asc' } });
  if (!admin) throw new Error('Se necesita al menos un administrador para importar el catálogo.');
  const conStock = (process.env.STOCK_DE_EJEMPLO ?? 'true') !== 'false';

  const catalogo = leerCatalogo();
  const existentes = await prisma.producto.findMany({ select: { codigo: true, nombre: true } });
  const codigos = new Set(existentes.map((p) => p.codigo.toLowerCase()));
  const nombres = new Set(existentes.map((p) => normalizar(p.nombre)));
  const categorias = new Map((await prisma.categoria.findMany()).map((c) => [normalizar(c.nombre), c.id]));

  let creados = 0;
  for (const p of catalogo) {
    if (codigos.has(p.codigo.toLowerCase()) || nombres.has(normalizar(p.nombre))) continue;
    let categoriaId = categorias.get(normalizar(p.categoria));
    if (!categoriaId) {
      categoriaId = (await prisma.categoria.create({ data: { nombre: p.categoria } })).id;
      categorias.set(normalizar(p.categoria), categoriaId);
    }
    const stock = conStock ? p.stock : 0;
    await prisma.$transaction(async (tx) => {
      const prod = await tx.producto.create({
        data: {
          codigo: p.codigo, nombre: p.nombre, descripcion: p.subcategoria, categoriaId, unidad: p.unidad, esPorPeso: p.esPorPeso,
          afectoIgv: p.afectoIgv, precioCompra: D(p.costo), precioVenta: D(p.venta), stockMinimo: D(p.minimo), stockActual: D(stock),
        },
      });
      if (stock <= 0) return;
      // Perecibles con bastante stock: dos lotes (uno vence antes) para ver el "primero lo que vence" en acción.
      const dividir = p.venceEnDias !== null && p.venceEnDias >= 5 && p.venceEnDias <= 60 && stock >= 10;
      const lotes = dividir
        ? [
            { cantidad: Math.round(stock * 0.4), costo: p.costo * 0.97, dias: Math.max(1, Math.round(p.venceEnDias! * 0.4)) },
            { cantidad: stock - Math.round(stock * 0.4), costo: p.costo, dias: p.venceEnDias },
          ]
        : [{ cantidad: stock, costo: p.costo, dias: p.venceEnDias }];
      let acumulado = D(0);
      for (const l of lotes) {
        const costo = D(l.costo).toDecimalPlaces(4);
        const lote = await tx.lote.create({
          data: { productoId: prod.id, costoUnitario: costo, cantidadInicial: D(l.cantidad), cantidadDisponible: D(l.cantidad), fechaVencimiento: enDias(l.dias) },
        });
        acumulado = acumulado.plus(l.cantidad);
        await tx.movimientoKardex.create({
          data: { productoId: prod.id, loteId: lote.id, tipo: 'STOCK_INICIAL', cantidad: D(l.cantidad), stockResultante: acumulado, costoUnitario: costo, usuarioId: admin.id, nota: 'Stock inicial (datos de ejemplo)' },
        });
      }
    });
    creados++;
  }
  await prisma.configuracion.update({ where: { id: 1 }, data: { catalogoVersion: CATALOGO_VERSION } });
  console.log(`[seed] Catálogo peruano v${CATALOGO_VERSION}: ${creados} productos nuevos${conStock ? ' con stock de ejemplo' : ' (sin stock)'}.`);
  return creados;
}

export async function ejecutarSeed(prisma: PrismaClient) {
  await asegurarBase(prisma);
  await importarCatalogo(prisma);
}
