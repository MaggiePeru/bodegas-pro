import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request = require('supertest');
import { AppModule } from '../src/app.module';
import { middlewareModo } from '../src/common/modo';
import { crearValidationPipe } from '../src/common/validacion';
import { hoyLimaYmd } from '../src/common/fechas';
import { D } from '../src/common/money';
import { PrismaService } from '../src/prisma/prisma.service';
import { asegurarBase } from '../src/seed/seed';

export interface Ctx { app: INestApplication; prisma: PrismaService; http: () => ReturnType<typeof request> }

export async function crearApp(): Promise<Ctx> {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = mod.createNestApplication();
  app.use(middlewareModo);
  app.useGlobalPipes(crearValidationPipe());
  await app.init();
  return { app, prisma: app.get(PrismaService), http: () => request(app.getHttpServer()) };
}

export async function limpiarBD(prisma: PrismaService) {
  const t = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\_prisma%'`;
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${t.map((x) => `"${x.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  await asegurarBase(prisma, { crearUsuarios: false });
}

export interface Sesion { id: string; token: string; username: string }

export async function crearUsuario(ctx: Ctx, username: string, rol: 'ADMIN' | 'VENDEDOR'): Promise<Sesion> {
  const u = await ctx.prisma.usuario.create({
    data: { nombre: username, username, rol, passwordHash: await bcrypt.hash('Clave#1234', 4) },
  });
  const r = await ctx.http().post('/auth/login').send({ username, password: 'Clave#1234' }).expect(200);
  return { id: u.id, token: r.body.accessToken, username };
}

export const auth = (s: Sesion) => ({ Authorization: `Bearer ${s.token}` });

export async function abrirCaja(ctx: Ctx, s: Sesion, monto = 100) {
  return ctx.http().post('/caja/abrir').set(auth(s)).send({ montoInicial: monto }).expect(201);
}

export const enDias = (n: number) => new Date(new Date(hoyLimaYmd()).getTime() + n * 86400000);

export async function crearProducto(
  ctx: Ctx,
  o: { nombre: string; precio: number; lotes: { cantidad: number; costo: number; venceEn: number | null }[]; porPeso?: boolean; afecto?: boolean; minimo?: number; codigo?: string },
) {
  const cat = (await ctx.prisma.categoria.findFirst()) ?? (await ctx.prisma.categoria.create({ data: { nombre: 'General' } }));
  const stock = o.lotes.reduce((a, l) => a + l.cantidad, 0);
  const p = await ctx.prisma.producto.create({
    data: {
      codigo: o.codigo ?? `T-${Math.random().toString(36).slice(2, 9)}`, nombre: o.nombre, categoriaId: cat.id,
      unidad: o.porPeso ? 'KG' : 'UNIDAD', esPorPeso: !!o.porPeso, afectoIgv: o.afecto ?? true,
      precioCompra: D(o.lotes[0]?.costo ?? 1), precioVenta: D(o.precio), stockMinimo: D(o.minimo ?? 0), stockActual: D(stock),
    },
  });
  const lotes = [];
  for (const l of o.lotes) {
    lotes.push(await ctx.prisma.lote.create({
      data: {
        productoId: p.id, costoUnitario: D(l.costo), cantidadInicial: D(l.cantidad), cantidadDisponible: D(l.cantidad),
        fechaVencimiento: l.venceEn === null ? null : enDias(l.venceEn),
      },
    }));
  }
  return { ...p, lotes };
}

/** Venta rápida en efectivo exacto. */
export function vender(ctx: Ctx, s: Sesion, productoId: string, cantidad: number, total: number) {
  return ctx.http().post('/ventas').set(auth(s)).send({
    items: [{ productoId, cantidad }], pagos: [{ metodo: 'EFECTIVO', monto: total }],
  });
}
