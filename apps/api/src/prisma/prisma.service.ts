import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { enPractica } from '../common/modo';
import { Prisma, PrismaClient } from '../generated/prisma/client';

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
const esReintentable = (e: any) =>
  e?.code === 'P2034' || /deadlock detected|could not serialize access|40P01|40001/i.test(String(e?.message ?? ''));

/** Métodos propios de este servicio: nunca se redirigen a la práctica. */
const PROPIOS = new Set<PropertyKey>(['tx', 'real', 'practica', '_real', '_practica', 'onModuleInit', 'onModuleDestroy', 'constructor']);

/**
 * Acceso a la base de datos.
 * - Normalmente trabaja con los datos REALES (esquema "public").
 * - Si el pedido viene en MODO PRÁCTICA, todas las consultas (incluidas las transacciones y el SQL directo)
 *   van solas al esquema "practica". Los servicios no tienen que saber nada: usan this.prisma como siempre.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private _practica?: PrismaClient;
  private _real!: PrismaClient;

  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString: process.env.DATABASE_URL,
        max: Number(process.env.DB_POOL_MAX ?? 20),
      }),
    });
    const real = this;
    this._real = this as unknown as PrismaClient;
    return new Proxy(this, {
      get(destino, prop, receptor) {
        if (PROPIOS.has(prop) || !enPractica()) return Reflect.get(destino, prop, receptor);
        const cliente = real.practica as any;
        const valor = cliente[prop];
        return typeof valor === 'function' ? valor.bind(cliente) : valor;
      },
    });
  }

  /** Datos reales siempre, aunque el pedido venga en modo práctica. */
  get real(): PrismaClient {
    return this._real;
  }

  /** Cliente del esquema de práctica (se crea al primer uso; pocas conexiones). */
  get practica(): PrismaClient {
    if (!this._practica) {
      this._practica = new PrismaClient({
        adapter: new PrismaPg(
          // search_path: para que el SQL directo (FOR UPDATE, búsquedas) también caiga en la práctica
          { connectionString: process.env.DATABASE_URL, max: 5, options: '-c search_path=practica,public' },
          { schema: 'practica' },
        ),
      });
    }
    return this._practica;
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
    await this._practica?.$disconnect();
  }

  /**
   * Transacción ACID. Si cualquier paso falla se revierte TODO.
   * Reintenta automáticamente (hasta 3 veces) si Postgres aborta por deadlock/serialización.
   */
  async tx<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>, intentos = 3): Promise<T> {
    for (let i = 1; ; i++) {
      try {
        return await this.$transaction(fn, { maxWait: 20000, timeout: 30000 });
      } catch (e) {
        if (i < intentos && esReintentable(e)) {
          await dormir(30 * i + Math.random() * 60);
          continue;
        }
        throw e;
      }
    }
  }
}
