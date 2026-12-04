import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ejecutarSeed } from './seed';

/**
 * En cada arranque: asegura configuración y usuarios iniciales, e importa el catálogo peruano
 * si esta versión aún no se importó (una sola vez). Desactivable con AUTO_SEED=false.
 */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly log = new Logger('Seed');
  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap() {
    if (process.env.AUTO_SEED === 'false') return;
    try {
      await ejecutarSeed(this.prisma);
    } catch (e: any) {
      this.log.error(`No se pudieron cargar los datos iniciales: ${e.message}`);
    }
  }
}
