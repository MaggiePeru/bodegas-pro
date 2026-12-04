/**
 * PRUEBA DE CONCURRENCIA
 * Demuestra que, con varios vendedores cobrando AL MISMO TIEMPO, es imposible vender stock que no existe
 * (bloqueo pesimista SELECT ... FOR UPDATE en PostgreSQL) y que el dinero, el kardex y el stock siempre cuadran.
 */
import { Ctx, Sesion, abrirCaja, auth, crearApp, crearProducto, crearUsuario, limpiarBD, vender } from './helpers';

describe('Concurrencia: nunca se vende lo que no hay', () => {
  let ctx: Ctx;
  let admin: Sesion;
  let vendedores: Sesion[];

  beforeAll(async () => {
    ctx = await crearApp();
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    await limpiarBD(ctx.prisma);
    admin = await crearUsuario(ctx, 'admin', 'ADMIN');
    vendedores = [];
    for (let i = 1; i <= 8; i++) {
      const v = await crearUsuario(ctx, `vendedor${i}`, 'VENDEDOR');
      await abrirCaja(ctx, v, 50);
      vendedores.push(v);
    }
  });

  it('LA ÚLTIMA UNIDAD: 8 vendedores intentan vender la única unidad al mismo tiempo -> solo 1 lo logra', async () => {
    const p = await crearProducto(ctx, { nombre: 'Aceite Primor 1L', precio: 9.5, lotes: [{ cantidad: 1, costo: 8, venceEn: 100 }] });

    const respuestas = await Promise.all(vendedores.map((v) => vender(ctx, v, p.id, 1, 9.5)));

    const exitosas = respuestas.filter((r) => r.status === 201);
    const rechazadas = respuestas.filter((r) => r.status === 409);
    expect(exitosas).toHaveLength(1);
    expect(rechazadas).toHaveLength(7);
    expect(rechazadas[0].body.mensaje).toMatch(/Stock insuficiente/);
    expect(respuestas.filter((r) => r.status >= 500)).toHaveLength(0);

    const lote = await ctx.prisma.lote.findFirstOrThrow({ where: { productoId: p.id } });
    const prod = await ctx.prisma.producto.findUniqueOrThrow({ where: { id: p.id } });
    expect(lote.cantidadDisponible.toString()).toBe('0');
    expect(prod.stockActual.toString()).toBe('0');
    expect(await ctx.prisma.venta.count()).toBe(1); // las rechazadas no dejaron NADA a medias
    expect(await ctx.prisma.pagoVenta.count()).toBe(1);
    expect(await ctx.prisma.movimientoKardex.count({ where: { tipo: 'VENTA' } })).toBe(1);
  });

  it('STOCK 10, 40 intentos simultáneos de 1 unidad -> se venden exactamente 10', async () => {
    const p = await crearProducto(ctx, { nombre: 'Inca Kola 1.5L', precio: 6.5, lotes: [{ cantidad: 10, costo: 5, venceEn: 60 }] });

    const intentos = Array.from({ length: 40 }, (_, i) => vender(ctx, vendedores[i % vendedores.length], p.id, 1, 6.5));
    const respuestas = await Promise.all(intentos);

    expect(respuestas.filter((r) => r.status === 201)).toHaveLength(10);
    expect(respuestas.filter((r) => r.status === 409)).toHaveLength(30);
    expect(respuestas.filter((r) => r.status >= 500)).toHaveLength(0);

    const prod = await ctx.prisma.producto.findUniqueOrThrow({ where: { id: p.id } });
    expect(prod.stockActual.toString()).toBe('0');

    // El stock del producto SIEMPRE es igual a la suma de sus lotes (nunca negativo, nunca descuadrado)
    const suma = await ctx.prisma.lote.aggregate({ where: { productoId: p.id }, _sum: { cantidadDisponible: true } });
    expect(suma._sum.cantidadDisponible!.toString()).toBe(prod.stockActual.toString());

    // Los números de comprobante son correlativos y sin repetir ni saltos
    const ventas = await ctx.prisma.venta.findMany({ orderBy: { numero: 'asc' } });
    expect(ventas.map((v) => v.numero)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    // El dinero en las cajas coincide con lo vendido: 8 cajas x S/50 iniciales + 10 ventas x 6.50
    const efectivo = await ctx.prisma.movimientoCaja.aggregate({ where: { metodoPago: 'EFECTIVO' }, _sum: { monto: true } });
    expect(efectivo._sum.monto!.toString()).toBe(String(8 * 50 + 10 * 6.5));
  });

  it('FEFO bajo presión: 6 ventas simultáneas consumen primero el lote que vence antes', async () => {
    const p = await crearProducto(ctx, {
      nombre: 'Leche Gloria azul',
      precio: 4.3,
      lotes: [
        { cantidad: 3, costo: 3.6, venceEn: 30 },  // vence después
        { cantidad: 3, costo: 3.9, venceEn: 5 },   // vence ANTES (debe salir primero aunque se ingresó después)
      ],
    });
    const [loteTarde, loteTemprano] = p.lotes;

    const respuestas = await Promise.all(vendedores.slice(0, 6).map((v) => vender(ctx, v, p.id, 1, 4.3)));
    expect(respuestas.every((r) => r.status === 201)).toBe(true);

    const consumos = await ctx.prisma.ventaDetalleLote.findMany({ include: { ventaDetalle: { include: { venta: true } } } });
    consumos.sort((a, b) => a.ventaDetalle.venta.numero - b.ventaDetalle.venta.numero);
    expect(consumos.slice(0, 3).every((c) => c.loteId === loteTemprano.id)).toBe(true); // las 3 primeras salen del que vence antes
    expect(consumos.slice(3).every((c) => c.loteId === loteTarde.id)).toBe(true);
  });

  it('COMPRAS, VENTAS y MERMAS al mismo tiempo sobre el mismo producto: sin deadlocks ni errores 500', async () => {
    const p = await crearProducto(ctx, { nombre: 'Fideos Don Vittorio', precio: 3.5, lotes: [{ cantidad: 100, costo: 2.8, venceEn: 200 }] });
    const proveedor = await ctx.prisma.proveedor.create({ data: { nombre: 'Distribuidora Test' } });
    const lote = p.lotes[0];

    const ventas = vendedores.map((v) => vender(ctx, v, p.id, 2, 7));
    const compras = Array.from({ length: 4 }, () =>
      ctx.http().post('/compras').set(auth(admin)).send({
        proveedorId: proveedor.id, items: [{ productoId: p.id, cantidad: 10, costoUnitario: 2.9, fechaVencimiento: '2030-01-01' }],
      }),
    );
    const mermas = Array.from({ length: 3 }, () =>
      ctx.http().post('/mermas').set(auth(admin)).send({ loteId: lote.id, cantidad: 1, motivo: 'ROTURA', detalle: 'Se cayó de la repisa' }),
    );
    const todas = await Promise.all([...ventas, ...compras, ...mermas]);

    expect(todas.filter((r) => r.status >= 500)).toHaveLength(0);
    expect(todas.every((r) => r.status === 201)).toBe(true);

    // Cuadre final exacto: 100 + 40 (compras) - 16 (ventas) - 3 (mermas) = 121
    const prod = await ctx.prisma.producto.findUniqueOrThrow({ where: { id: p.id } });
    expect(prod.stockActual.toString()).toBe('121');
    const suma = await ctx.prisma.lote.aggregate({ where: { productoId: p.id }, _sum: { cantidadDisponible: true } });
    expect(suma._sum.cantidadDisponible!.toString()).toBe('121');

    // El kardex es coherente: el último movimiento refleja el stock final
    const ultimo = await ctx.prisma.movimientoKardex.findFirstOrThrow({ where: { productoId: p.id }, orderBy: { id: 'desc' } });
    expect(ultimo.stockResultante.toString()).toBe('121');
  });

  it('CIERRE DE CAJA vs VENTAS simultáneas: ninguna venta se pierde ni entra a una caja ya cerrada', async () => {
    const p = await crearProducto(ctx, { nombre: 'Pan francés', precio: 0.3, lotes: [{ cantidad: 500, costo: 0.2, venceEn: 2 }] });
    const v = vendedores[0];

    const ventas = Array.from({ length: 15 }, () => vender(ctx, v, p.id, 10, 3));
    const cierre = ctx.http().post('/caja/cerrar').set(auth(v)).send({ efectivoContado: 0 });
    const todas = await Promise.all([...ventas, cierre]);

    expect(todas.filter((r) => r.status >= 500)).toHaveLength(0);
    const caja = await ctx.prisma.caja.findFirstOrThrow({ where: { usuarioId: v.id } });
    expect(caja.estado).toBe('CERRADA');

    // Lo que el sistema dijo que esperaba en efectivo = apertura + SOLO las ventas que quedaron registradas en esa caja
    const exitosas = todas.slice(0, 15).filter((r) => r.status === 201).length;
    expect(caja.efectivoEsperado!.toString()).toBe(String(50 + exitosas * 3));
    expect(await ctx.prisma.venta.count({ where: { cajaId: caja.id } })).toBe(exitosas);
    // Las que llegaron después del cierre fueron rechazadas con mensaje claro
    for (const r of todas.slice(0, 15).filter((r) => r.status !== 201)) {
      expect(r.status).toBe(409);
      expect(r.body.mensaje).toMatch(/caja/i);
    }
  });
});
