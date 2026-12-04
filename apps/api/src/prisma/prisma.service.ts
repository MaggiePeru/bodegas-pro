import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client';

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
const esReintentable = (e: any) =>
  e?.code === 'P2034' || /deadlock detected|could not serialize access|40P01|40001/i.test(String(e?.message ?? ''));

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString: process.env.DATABASE_URL,
        max: Number(process.env.DB_POOL_MAX ?? 20),
      }),
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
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
