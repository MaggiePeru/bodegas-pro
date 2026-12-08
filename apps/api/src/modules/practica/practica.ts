import { Controller, Get, Injectable, Logger, Module, Post } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SQL_COPIAR_CATALOGO, SQL_COPIAR_USUARIOS, SQL_CREAR_ESQUEMA, SQL_HUELLA, SQL_STOCK_PRACTICA } from './practica.sql';

/** Número fijo para el candado de Postgres: dos equipos no pueden rehacer la práctica a la vez. */
const CANDADO = 727001;

interface Marca { huella: string; creadaEn: string }

/**
 * MODO PRÁCTICA: una copia de la bodega para aprender o hacer demostraciones.
 * Las ventas, cajas, fiados y compras de práctica NUNCA tocan los datos reales ni sus reportes.
 */
@Injectable()
export class PracticaService {
  private readonly log = new Logger('Práctica');
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.real; // la gestión siempre se hace desde la conexión real
  }

  private async marca(): Promise<Marca | null> {
    const r = await this.db.$queryRawUnsafe<{ c: string | null }[]>(
      `SELECT obj_description(oid, 'pg_namespace') AS c FROM pg_namespace WHERE nspname = 'practica'`,
    );
    if (!r.length || !r[0].c) return null;
    try { return JSON.parse(r[0].c); } catch { return null; }
  }

  async estado() {
    const m = await this.marca();
    if (!m) return { lista: false, creadaEn: null, ventas: 0 };
    const v = await this.db.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM practica.ventas`).catch(() => [{ n: 0 }]);
    return { lista: true, creadaEn: m.creadaEn, ventas: v[0].n };
  }

  /** Borra TODA la práctica y la vuelve a crear desde la bodega real (productos, precios, stock, usuarios). */
  async reiniciar() {
    const inicio = Date.now();
    await this.db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${CANDADO})`);
      await this.reconstruir(tx);
    }, { maxWait: 20000, timeout: 120000 });
    this.log.log(`Práctica creada de nuevo en ${Date.now() - inicio} ms`);
    return this.estado();
  }

  /**
   * Al entrar a practicar: crea la práctica si no existe (o si el sistema se actualizó)
   * y trae los usuarios y productos nuevos de la bodega real.
   */
  async entrar() {
    await this.db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${CANDADO})`);
      const [{ huella }] = await tx.$queryRawUnsafe<{ huella: string }[]>(SQL_HUELLA);
      const m = await this.marca();
      if (!m || m.huella !== huella) {
        await this.reconstruir(tx);
        return;
      }
      await ejecutar(tx, SQL_COPIAR_USUARIOS);
      // Productos y categorías creados en la bodega real después de crear la práctica
      await ejecutar(tx, `
        SELECT practica.copiar_de_real('categorias', 'ON CONFLICT DO NOTHING');
        SELECT practica.copiar_de_real('proveedores', 'ON CONFLICT DO NOTHING');
        SELECT practica.copiar_de_real('productos', 'ON CONFLICT DO NOTHING');
        UPDATE practica.productos p SET "stockActual" = 0 WHERE NOT EXISTS (SELECT 1 FROM practica.lotes l WHERE l."productoId" = p.id);
        INSERT INTO practica.lotes (id, "productoId", "costoUnitario", "cantidadInicial", "cantidadDisponible")
        SELECT gen_random_uuid()::text, p.id, p."precioCompra", CASE WHEN p."esPorPeso" THEN 20 ELSE 50 END, CASE WHEN p."esPorPeso" THEN 20 ELSE 50 END
          FROM practica.productos p WHERE p.activo AND NOT EXISTS (SELECT 1 FROM practica.lotes l WHERE l."productoId" = p.id);
        UPDATE practica.productos p SET "stockActual" = COALESCE((SELECT sum("cantidadDisponible") FROM practica.lotes l WHERE l."productoId" = p.id), 0)
         WHERE "stockActual" = 0;`);
    }, { maxWait: 20000, timeout: 120000 });
    return this.estado();
  }

  private async reconstruir(tx: any) {
    const [{ huella }] = await tx.$queryRawUnsafe(SQL_HUELLA);
    await ejecutar(tx, SQL_CREAR_ESQUEMA);
    await ejecutar(tx, SQL_COPIAR_USUARIOS);
    await ejecutar(tx, SQL_COPIAR_CATALOGO);
    await ejecutar(tx, SQL_STOCK_PRACTICA);
    const marca: Marca = { huella, creadaEn: new Date().toISOString() };
    await tx.$executeRawUnsafe(`COMMENT ON SCHEMA practica IS '${JSON.stringify(marca).replace(/'/g, "''")}'`);
  }
}

/** Ejecuta varias sentencias separadas por ";" (respeta los bloques $$ ... $$ y $f$ ... $f$). */
async function ejecutar(tx: any, sql: string) {
  for (const s of dividirSql(sql)) await tx.$executeRawUnsafe(s);
}

export function dividirSql(sql: string): string[] {
  const partes: string[] = [];
  let actual = '';
  let etiqueta: string | null = null; // dentro de $tag$ ... $tag$
  for (let i = 0; i < sql.length; i++) {
    const m = /^\$[A-Za-z_]*\$/.exec(sql.slice(i, i + 40));
    if (m && (etiqueta === null || m[0] === etiqueta)) {
      etiqueta = etiqueta === null ? m[0] : null;
      actual += m[0]; i += m[0].length - 1; continue;
    }
    const ch = sql[i];
    if (ch === ';' && etiqueta === null) { if (actual.trim()) partes.push(actual.trim()); actual = ''; continue; }
    actual += ch;
  }
  if (actual.trim()) partes.push(actual.trim());
  return partes;
}

@Controller('practica')
export class PracticaController {
  constructor(private readonly svc: PracticaService) {}

  @Get('estado')
  estado() {
    return this.svc.estado();
  }

  /** Cualquier usuario puede practicar: no toca nada real. */
  @Post('entrar')
  entrar() {
    return this.svc.entrar();
  }

  /** "Empezar la práctica de cero": borra lo practicado y deja todo como recién copiado. */
  @Post('reiniciar')
  reiniciar() {
    return this.svc.reiniciar();
  }
}

@Module({ controllers: [PracticaController], providers: [PracticaService], exports: [PracticaService] })
export class PracticaModule {}
