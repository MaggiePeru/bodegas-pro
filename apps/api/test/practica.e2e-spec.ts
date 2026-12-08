import { existsSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { Ctx, Sesion, abrirCaja, auth, crearApp, crearProducto, crearUsuario, limpiarBD, vender } from './helpers';

const P = { 'X-Modo': 'practica' };
const respaldos = mkdtempSync(join(tmpdir(), 'bp-respaldos-'));

describe('Modo práctica, empezar de cero y anulación de emergencia', () => {
  let ctx: Ctx;
  let admin: Sesion;
  let vend: Sesion;

  beforeAll(async () => {
    process.env.RESPALDO_CARPETA = respaldos;
    ctx = await crearApp();
  });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => {
    await limpiarBD(ctx.prisma);
    admin = await crearUsuario(ctx, 'admin', 'ADMIN');
    vend = await crearUsuario(ctx, 'vendedor', 'VENDEDOR');
  });

  const contarReal = async () => {
    const r = await ctx.prisma.real.$queryRawUnsafe<{ v: number; c: number }[]>(
      `SELECT (SELECT count(*) FROM public.ventas)::int AS v, (SELECT count(*) FROM public.cajas)::int AS c`,
    );
    return r[0];
  };

  // ---------------------------------------------------------------- Práctica
  describe('Modo práctica', () => {
    it('vender en práctica NO toca la bodega real (ventas, caja, stock, kardex ni correlativos)', async () => {
      const p = await crearProducto(ctx, { nombre: 'Inca Kola 500ml', precio: 3, lotes: [{ cantidad: 10, costo: 2, venceEn: 60 }] });
      const sinStock = await crearProducto(ctx, { nombre: 'Arroz a granel', precio: 4.2, porPeso: true, lotes: [] });
      await ctx.http().post('/practica/reiniciar').set(auth(vend)).expect(201);

      // La práctica es una copia: mismos productos; los que no tienen stock reciben stock de práctica
      const prods = await ctx.http().get('/productos').set(auth(vend)).set(P).expect(200);
      const lista = prods.body.datos ?? prods.body;
      expect(lista.find((x: any) => x.id === p.id).stockActual).toBe('10');
      expect(lista.find((x: any) => x.id === sinStock.id).stockActual).toBe('20');

      await ctx.http().post('/caja/abrir').set(auth(vend)).set(P).send({ montoInicial: 50 }).expect(201);
      await ctx.http().get('/caja/actual').set(auth(vend)).expect(200).expect((r) => expect(r.body.abierta).toBe(false)); // real: cerrada
      const v = await ctx.http().post('/ventas').set(auth(vend)).set(P)
        .send({ items: [{ productoId: p.id, cantidad: 4 }], pagos: [{ metodo: 'EFECTIVO', monto: 12 }] }).expect(201);
      expect(v.body.numero).toBe(1);

      expect(await contarReal()).toEqual({ v: 0, c: 0 });
      expect((await ctx.prisma.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe('10');
      expect(await ctx.prisma.movimientoKardex.count()).toBe(0);
      expect((await ctx.prisma.correlativo.findFirstOrThrow({ where: { tipo: 'TICKET' } })).ultimoNumero).toBe(0);

      const enPractica = await ctx.http().get('/ventas').set(auth(admin)).set(P).expect(200);
      expect(enPractica.body.total ?? enPractica.body.datos?.length).toBe(1);
      const enReal = await ctx.http().get('/ventas').set(auth(admin)).expect(200);
      expect(enReal.body.total ?? enReal.body.datos?.length).toBe(0);

      // El ticket de práctica lleva la marca
      await ctx.http().get(`/ventas/${v.body.id}/comprobante`).set(auth(vend)).set(P).expect(200);

      // Anular en práctica (usa SQL directo con FOR UPDATE: también debe caer en la práctica)
      await ctx.http().post(`/ventas/${v.body.id}/anular`).set(auth(admin)).set(P).send({ motivo: 'Practicando anulación' }).expect(201);
      const estado = await ctx.http().get('/practica/estado').set(auth(admin)).expect(200);
      expect(estado.body).toMatchObject({ lista: true, ventas: 1 });

      // Empezar la práctica de cero
      await ctx.http().post('/practica/reiniciar').set(auth(vend)).expect(201);
      expect((await ctx.http().get('/practica/estado').set(auth(admin)).expect(200)).body.ventas).toBe(0);
      await ctx.http().get('/caja/actual').set(auth(vend)).set(P).expect(200).expect((r) => expect(r.body.abierta).toBe(false));
    });

    it('al entrar trae usuarios y productos nuevos de la bodega real; en práctica no se tocan usuarios', async () => {
      await ctx.http().post('/practica/entrar').set(auth(admin)).expect(201);
      const nuevo = await crearProducto(ctx, { nombre: 'Galleta nueva', precio: 1, lotes: [] });
      const otro = await crearUsuario(ctx, 'cajera2', 'VENDEDOR');
      await ctx.http().post('/practica/entrar').set(auth(otro)).expect(201);
      const r = await ctx.http().get(`/productos/${nuevo.id}`).set(auth(otro)).set(P).expect(200);
      expect(r.body.stockActual).toBe('50');
      await abrirCajaPractica(otro);
      await ctx.http().post('/usuarios').set(auth(admin)).set(P).send({ nombre: 'X', username: 'xx', password: 'Clave#1234', rol: 'VENDEDOR' }).expect(403);
      // El login y las sesiones siempre son reales
      await ctx.http().post('/auth/login').set(P).send({ username: 'cajera2', password: 'Clave#1234' }).expect(200);
    });

    it('si el sistema se actualiza (cambia la estructura), la práctica se vuelve a crear sola', async () => {
      await ctx.http().post('/practica/entrar').set(auth(admin)).expect(201);
      await ctx.prisma.real.$executeRawUnsafe(`COMMENT ON SCHEMA practica IS '{"huella":"vieja","creadaEn":"2020-01-01T00:00:00.000Z"}'`);
      const e = await ctx.http().post('/practica/entrar').set(auth(admin)).expect(201);
      expect(e.body.creadaEn).not.toBe('2020-01-01T00:00:00.000Z');
    });
  });

  async function abrirCajaPractica(s: Sesion) {
    await ctx.http().post('/caja/abrir').set(auth(s)).set(P).send({ montoInicial: 0 }).expect(201);
  }

  // ---------------------------------------------------------------- Empezar de cero
  describe('Empezar de cero (solo el dueño)', () => {
    const preparar = async () => {
      await abrirCaja(ctx, vend, 100);
      const p = await crearProducto(ctx, { nombre: 'Leche Gloria', precio: 5, lotes: [{ cantidad: 10, costo: 4, venceEn: 30 }] });
      await vender(ctx, vend, p.id, 3, 15).expect(201);
      const cli = await ctx.http().post('/clientes').set(auth(admin)).send({ nombre: 'Vecino', limiteCredito: 100 }).expect(201);
      await ctx.http().post('/ventas').set(auth(vend)).send({ items: [{ productoId: p.id, cantidad: 1 }], pagos: [], clienteId: cli.body.id, esFiado: true }).expect(201);
      return p;
    };

    it('pide contraseña y la frase exacta; un vendedor no puede', async () => {
      const base = { clave: 'Clave#1234', confirmacion: 'EMPEZAR DE CERO', stock: 'CERO', borrarClientes: true };
      await ctx.http().post('/sistema/empezar-de-cero').set(auth(vend)).send(base).expect(403);
      await ctx.http().post('/sistema/empezar-de-cero').set(auth(admin)).send({ ...base, clave: 'mala' }).expect(403);
      await ctx.http().post('/sistema/empezar-de-cero').set(auth(admin)).send({ ...base, confirmacion: 'borrar' }).expect(400);
      await ctx.http().post('/sistema/empezar-de-cero').set(auth(admin)).set(P).send(base).expect(403);
    });

    it('CERO: borra movimientos y deja el stock en 0, con copia de seguridad antes', async () => {
      const p = await preparar();
      const r = await ctx.http().post('/sistema/empezar-de-cero').set(auth(admin))
        .send({ clave: 'Clave#1234', confirmacion: 'empezar de cero', stock: 'CERO', borrarClientes: true }).expect(200);
      expect(r.body.borrado).toMatchObject({ ventas: 2, cajas: 1, clientes: 1 });
      expect(existsSync(join(respaldos, r.body.copia))).toBe(true);

      expect(await contarReal()).toEqual({ v: 0, c: 0 });
      expect(await ctx.prisma.cliente.count()).toBe(0);
      expect(await ctx.prisma.lote.count()).toBe(0);
      expect((await ctx.prisma.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe('0');
      expect(await ctx.prisma.producto.count()).toBe(1); // los productos se quedan
      expect(await ctx.prisma.usuario.count()).toBe(2);   // los usuarios también
      const aud = await ctx.prisma.auditoria.findMany();
      expect(aud.map((a) => a.accion)).toEqual(['DATOS_REINICIADOS']);

      // Se puede volver a vender desde el ticket 1
      await abrirCaja(ctx, vend, 0);
      const p2 = await crearProducto(ctx, { nombre: 'Pan', precio: 0.5, lotes: [{ cantidad: 10, costo: 0.3, venceEn: 2 }] });
      const v = await vender(ctx, vend, p2.id, 2, 1).expect(201);
      expect(v.body.numero).toBe(1);
    });

    it('MANTENER: conserva el stock de hoy como stock inicial y los clientes sin deuda', async () => {
      const p = await preparar(); // 10 - 3 - 1 = 6
      await ctx.http().post('/sistema/empezar-de-cero').set(auth(admin))
        .send({ clave: 'Clave#1234', confirmacion: 'EMPEZAR DE CERO', stock: 'MANTENER', borrarClientes: false }).expect(200);
      expect((await ctx.prisma.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe('6');
      const k = await ctx.prisma.movimientoKardex.findMany();
      expect(k).toHaveLength(1);
      expect(k[0]).toMatchObject({ tipo: 'STOCK_INICIAL' });
      expect(k[0].cantidad.toString()).toBe('6');
      const c = await ctx.prisma.cliente.findFirstOrThrow();
      expect(c.saldoDeuda.toString()).toBe('0');
      expect(await ctx.prisma.compra.count()).toBe(0);
    });
  });

  // ---------------------------------------------------------------- Anulación de emergencia
  describe('Anulación de emergencia por el vendedor', () => {
    it('necesita usuario y contraseña del dueño; queda registrado quién pidió y quién autorizó', async () => {
      await abrirCaja(ctx, vend, 20);
      const p = await crearProducto(ctx, { nombre: 'Atún', precio: 6, lotes: [{ cantidad: 5, costo: 4, venceEn: 300 }] });
      const v = await vender(ctx, vend, p.id, 1, 6).expect(201);
      const url = `/ventas/${v.body.id}/anular`;
      await ctx.http().post(url).set(auth(vend)).send({ motivo: 'Cobré dos veces' }).expect(403);
      await ctx.http().post(url).set(auth(vend)).send({ motivo: 'Cobré dos veces', autorizaUsuario: 'admin', autorizaClave: 'mala' }).expect(403);
      await ctx.http().post(url).set(auth(vend)).send({ motivo: 'Cobré dos veces', autorizaUsuario: 'vendedor', autorizaClave: 'Clave#1234' }).expect(403);
      await ctx.http().post(url).set(auth(vend)).send({ motivo: 'Cobré dos veces', autorizaUsuario: 'ADMIN', autorizaClave: 'Clave#1234' }).expect(201);

      const venta = await ctx.prisma.venta.findUniqueOrThrow({ where: { id: v.body.id } });
      expect(venta).toMatchObject({ estado: 'ANULADA', anuladaPorId: admin.id });
      const aud = await ctx.prisma.auditoria.findFirstOrThrow({ where: { accion: 'ANULACION_VENTA' } });
      expect(aud.detalle).toMatchObject({ pedidoPor: 'vendedor', autorizadoPor: 'admin' });
      const caja = await ctx.http().get('/caja/actual').set(auth(vend)).expect(200);
      expect(caja.body.efectivoEsperado).toBe('20');
      expect((await ctx.prisma.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe('5');
    });

    it('un vendedor no puede anular ventas de otro vendedor', async () => {
      const otro = await crearUsuario(ctx, 'otro', 'VENDEDOR');
      await abrirCaja(ctx, otro, 0);
      const p = await crearProducto(ctx, { nombre: 'Agua', precio: 1.5, lotes: [{ cantidad: 5, costo: 1, venceEn: 300 }] });
      const v = await vender(ctx, otro, p.id, 1, 1.5).expect(201);
      await ctx.http().post(`/ventas/${v.body.id}/anular`).set(auth(vend))
        .send({ motivo: 'Error', autorizaUsuario: 'admin', autorizaClave: 'Clave#1234' }).expect(403);
    });
  });
});
