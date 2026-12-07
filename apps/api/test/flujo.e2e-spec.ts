import { Ctx, Sesion, abrirCaja, auth, crearApp, crearProducto, crearUsuario, limpiarBD, vender } from './helpers';
import { CATALOGO_VERSION, ejecutarSeed, importarCatalogo, leerCatalogo } from '../src/seed/seed';

describe('Flujo completo del sistema', () => {
  let ctx: Ctx;
  let admin: Sesion;
  let vend: Sesion;

  beforeAll(async () => { ctx = await crearApp(); });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => {
    await limpiarBD(ctx.prisma);
    admin = await crearUsuario(ctx, 'admin', 'ADMIN');
    vend = await crearUsuario(ctx, 'vendedor', 'VENDEDOR');
  });

  // ---------------------------------------------------------------- Seguridad
  describe('Seguridad y errores en español', () => {
    it('sin token -> 401; con rol insuficiente -> 403; ruta inexistente -> 404; todos con el mismo formato', async () => {
      const a = await ctx.http().get('/productos').expect(401);
      expect(a.body).toMatchObject({ statusCode: 401, error: 'No autenticado' });
      expect(a.body.mensaje).toMatch(/iniciar sesión/);
      const b = await ctx.http().post('/usuarios').set(auth(vend)).send({}).expect(403);
      expect(b.body).toMatchObject({ statusCode: 403, error: 'Sin permiso' });
      const c = await ctx.http().get('/productos/00000000-0000-4000-8000-000000000000').set(auth(admin)).expect(404);
      expect(c.body.mensaje).toBe('Producto no encontrado.');
    });
    it('validación en español (400)', async () => {
      const r = await ctx.http().post('/caja/abrir').set(auth(vend)).send({ montoInicial: 'abc' }).expect(400);
      expect(r.body.mensaje).toMatch(/montoInicial/);
    });
    it('login incorrecto -> 401 y refresh token rota (el anterior deja de servir)', async () => {
      await ctx.http().post('/auth/login').send({ username: 'admin', password: 'mala' }).expect(401);
      const l = await ctx.http().post('/auth/login').send({ username: 'admin', password: 'Clave#1234' }).expect(200);
      const r1 = await ctx.http().post('/auth/refresh').send({ refreshToken: l.body.refreshToken }).expect(200);
      expect(r1.body.accessToken).toBeDefined();
      await ctx.http().post('/auth/refresh').send({ refreshToken: l.body.refreshToken }).expect(401);
    });
    it('varios dispositivos a la vez: PC y celular del mismo usuario no se expulsan entre sí', async () => {
      const pc = await ctx.http().post('/auth/login').set('User-Agent', 'PC mostrador').send({ username: 'admin', password: 'Clave#1234' }).expect(200);
      const cel = await ctx.http().post('/auth/login').set('User-Agent', 'Celular').send({ username: 'admin', password: 'Clave#1234' }).expect(200);
      // Los dos renuevan su sesión sin problema
      const pc2 = await ctx.http().post('/auth/refresh').send({ refreshToken: pc.body.refreshToken }).expect(200);
      const cel2 = await ctx.http().post('/auth/refresh').send({ refreshToken: cel.body.refreshToken }).expect(200);
      expect(await ctx.prisma.sesionUsuario.count({ where: { usuario: { username: 'admin' } } })).toBeGreaterThanOrEqual(2);
      // Cerrar sesión en el celular no cierra la PC
      await ctx.http().post('/auth/logout').set({ Authorization: `Bearer ${cel2.body.accessToken}` }).send({ refreshToken: cel2.body.refreshToken }).expect(200);
      await ctx.http().post('/auth/refresh').send({ refreshToken: cel2.body.refreshToken }).expect(401);
      const pc3 = await ctx.http().post('/auth/refresh').send({ refreshToken: pc2.body.refreshToken }).expect(200);
      // Cambiar la contraseña cierra TODAS las sesiones
      await ctx.http().patch(`/usuarios/${admin.id}`).set(auth(admin)).send({ password: 'OtraClave#99' }).expect(200);
      await ctx.http().post('/auth/refresh').send({ refreshToken: pc3.body.refreshToken }).expect(401);
      expect(await ctx.prisma.sesionUsuario.count({ where: { usuarioId: admin.id } })).toBe(0);
    });

    it('reusar un refresh token ya usado cierra esa sesión (posible robo)', async () => {
      const l = await ctx.http().post('/auth/login').send({ username: 'vendedor', password: 'Clave#1234' }).expect(200);
      const r1 = await ctx.http().post('/auth/refresh').send({ refreshToken: l.body.refreshToken }).expect(200);
      await ctx.http().post('/auth/refresh').send({ refreshToken: l.body.refreshToken }).expect(401); // token viejo
      await ctx.http().post('/auth/refresh').send({ refreshToken: r1.body.refreshToken }).expect(401); // la sesión quedó cerrada
    });

    it('usuario desactivado pierde acceso al instante', async () => {
      await ctx.http().patch(`/usuarios/${vend.id}`).set(auth(admin)).send({ activo: false }).expect(200);
      await ctx.http().get('/productos').set(auth(vend)).expect(401);
    });
    it('no se puede dejar al sistema sin administrador', async () => {
      const r = await ctx.http().patch(`/usuarios/${admin.id}`).set(auth(admin)).send({ activo: false }).expect(409);
      expect(r.body.mensaje).toMatch(/al menos un administrador/);
    });
    it('el VENDEDOR no ve costos', async () => {
      const p = await crearProducto(ctx, { nombre: 'Azúcar', precio: 3.8, lotes: [{ cantidad: 10, costo: 3.2, venceEn: null }] });
      const v = await ctx.http().get('/productos').set(auth(vend)).expect(200);
      expect(v.body.datos[0].precioCompra).toBeUndefined();
      const a = await ctx.http().get('/productos').set(auth(admin)).expect(200);
      expect(a.body.datos[0].precioCompra).toBeDefined();
      await ctx.http().post('/productos').set(auth(vend)).send({ nombre: 'X', precioCompra: 1, precioVenta: 2, categoriaNombre: 'Y' }).expect(403);
      await ctx.http().get(`/productos/${p.id}/lotes`).set(auth(vend)).expect(403);
    });
  });

  // ---------------------------------------------------------------- Catálogo
  describe('Catálogo', () => {
    it('crea producto rápido (categoría por nombre + stock inicial), busca por nombre/código y desactiva (borrado lógico)', async () => {
      const r = await ctx.http().post('/productos').set(auth(admin)).send({
        nombre: 'Atún Florida 170g', categoriaNombre: 'Conservas', precioCompra: 4.5, precioVenta: 5.9, stockMinimo: 6, stockInicial: 12, fechaVencimiento: '2030-05-01',
      }).expect(201);
      const id = r.body.id;
      expect((await ctx.prisma.lote.findMany({ where: { productoId: id } })).length).toBe(1);
      expect((await ctx.prisma.movimientoKardex.findFirstOrThrow({ where: { productoId: id } })).tipo).toBe('STOCK_INICIAL');

      const b1 = await ctx.http().get('/productos?q=ATUN florida').set(auth(vend)).expect(200);
      expect(b1.body.datos.map((x: any) => x.id)).toContain(id); // sin tilde y en mayúsculas igual lo encuentra
      const b2 = await ctx.http().get('/productos?q=florida 170').set(auth(vend)).expect(200);
      expect(b2.body.datos.map((x: any) => x.id)).toContain(id);
      await ctx.http().get(`/productos/por-codigo/${r.body.codigo}`).set(auth(vend)).expect(200);
      await ctx.http().post('/productos').set(auth(admin)).send({ codigo: r.body.codigo, nombre: 'Repetido', categoriaNombre: 'Conservas', precioCompra: 1, precioVenta: 2 }).expect(409);

      await ctx.http().delete(`/productos/${id}`).set(auth(admin)).expect(200);
      expect(await ctx.prisma.producto.count({ where: { id } })).toBe(1); // sigue existiendo
      const lista = await ctx.http().get('/productos?q=florida').set(auth(vend)).expect(200);
      expect(lista.body.total).toBe(0); // pero no aparece
    });
    it('historial de precios: guarda anterior, nuevo, fecha y usuario', async () => {
      const p = await crearProducto(ctx, { nombre: 'Aceite', precio: 9.5, lotes: [{ cantidad: 5, costo: 8, venceEn: 100 }] });
      await ctx.http().patch(`/productos/${p.id}`).set(auth(admin)).send({ precioVenta: 10.2 }).expect(200);
      const h = await ctx.http().get(`/productos/${p.id}/historial-precios`).set(auth(admin)).expect(200);
      expect(h.body).toHaveLength(1);
      expect(h.body[0].precioVentaAnterior).toBe('9.5');
      expect(h.body[0].precioVentaNuevo).toBe('10.2');
      expect(h.body[0].usuario.nombre).toBe('admin');
      expect(await ctx.prisma.auditoria.count({ where: { accion: 'CAMBIO_PRECIO' } })).toBe(1);
    });
  });

  // ---------------------------------------------------------------- Caja
  describe('Caja', () => {
    it('no se vende con la caja cerrada; una sola caja abierta por usuario', async () => {
      const p = await crearProducto(ctx, { nombre: 'Pan', precio: 0.3, lotes: [{ cantidad: 100, costo: 0.2, venceEn: 2 }] });
      const r = await vender(ctx, vend, p.id, 1, 0.3).expect(409);
      expect(r.body.mensaje).toMatch(/ABRIR tu caja/);
      await abrirCaja(ctx, vend, 100);
      const dup = await ctx.http().post('/caja/abrir').set(auth(vend)).send({ montoInicial: 10 }).expect(409);
      expect(dup.body.mensaje).toMatch(/Ya tienes una caja abierta/);
    });
    it('cierre con cuadre: esperado vs contado, totales por método, y luego ya no se vende', async () => {
      const p = await crearProducto(ctx, { nombre: 'Inca Kola', precio: 6.5, lotes: [{ cantidad: 50, costo: 5, venceEn: 90 }] });
      await abrirCaja(ctx, vend, 100);
      await vender(ctx, vend, p.id, 2, 13).expect(201); // efectivo 13
      await ctx.http().post('/ventas').set(auth(vend)).send({ items: [{ productoId: p.id, cantidad: 1 }], pagos: [{ metodo: 'YAPE', monto: 6.5, referencia: 'OP123' }] }).expect(201);
      await ctx.http().post('/ventas').set(auth(vend)).send({ items: [{ productoId: p.id, cantidad: 1 }], pagos: [{ metodo: 'TARJETA', monto: 6.5 }] }).expect(201);

      const actual = await ctx.http().get('/caja/actual').set(auth(vend)).expect(200);
      expect(actual.body.efectivoEsperado).toBe('113');

      const c = await ctx.http().post('/caja/cerrar').set(auth(vend)).send({ efectivoContado: 111 }).expect(201);
      expect(c.body.cuadre).toMatchObject({ efectivoEsperado: '113', efectivoContado: '111', diferencia: '-2', resultado: 'FALTANTE' });
      expect(c.body.totalesPorMetodo).toMatchObject({ EFECTIVO: '113', YAPE: '6.5', PLIN: '0', TARJETA: '6.5' });
      const r = await vender(ctx, vend, p.id, 1, 6.5).expect(409);
      expect(r.body.mensaje).toMatch(/ABRIR tu caja/);
      expect(await ctx.prisma.auditoria.count({ where: { accion: 'CIERRE_CAJA' } })).toBe(1);
    });
  });

  // ---------------------------------------------------------------- Ventas
  describe('Punto de venta', () => {
    beforeEach(async () => { await abrirCaja(ctx, vend, 100); });

    it('FEFO + bloquea lote vencido', async () => {
      const p = await crearProducto(ctx, {
        nombre: 'Yogurt', precio: 3,
        lotes: [{ cantidad: 5, costo: 2, venceEn: -1 }, { cantidad: 2, costo: 2.1, venceEn: 10 }], // 5 VENCIDOS + 2 buenos
      });
      const r = await vender(ctx, vend, p.id, 3, 9).expect(409);
      expect(r.body.mensaje).toMatch(/solo quedan 2/);
      expect(r.body.mensaje).toMatch(/vencido/);
      await vender(ctx, vend, p.id, 2, 6).expect(201);
      const vencido = await ctx.prisma.lote.findFirstOrThrow({ where: { productoId: p.id, cantidadInicial: 5 } });
      expect(vencido.cantidadDisponible.toString()).toBe('5'); // el vencido NUNCA se tocó
    });

    it('pagos mixtos + vuelto; el vendedor no ve utilidad; el admin sí', async () => {
      const p = await crearProducto(ctx, { nombre: 'Leche', precio: 4.3, lotes: [{ cantidad: 20, costo: 3.5, venceEn: 60 }] });
      const r = await ctx.http().post('/ventas').set(auth(vend)).send({
        items: [{ productoId: p.id, cantidad: 3 }], // 12.90
        pagos: [{ metodo: 'YAPE', monto: 5 }, { metodo: 'PLIN', monto: 2.9 }, { metodo: 'EFECTIVO', monto: 5 }],
        efectivoRecibido: 10,
      }).expect(201);
      expect(r.body.total).toBe('12.9');
      expect(r.body.vuelto).toBe('5');
      expect(r.body.pagos).toHaveLength(3);
      expect(r.body.utilidad).toBeUndefined();
      const adm = await ctx.http().get(`/ventas/${r.body.id}`).set(auth(admin)).expect(200);
      expect(adm.body.utilidad).toBe('2.4'); // 12.90 - 3*3.50
    });

    it('rechaza pagos que no cuadran con el total', async () => {
      const p = await crearProducto(ctx, { nombre: 'Arroz', precio: 4.8, lotes: [{ cantidad: 20, costo: 4, venceEn: 60 }] });
      const r = await ctx.http().post('/ventas').set(auth(vend)).send({ items: [{ productoId: p.id, cantidad: 1 }], pagos: [{ metodo: 'YAPE', monto: 4 }] }).expect(400);
      expect(r.body.mensaje).toMatch(/suman/);
      expect(await ctx.prisma.venta.count()).toBe(0);
    });

    it('REDONDEO de efectivo: S/ 10.97 se cobra S/ 11.00 y S/ 10.94 se cobra S/ 10.90', async () => {
      const p = await crearProducto(ctx, { nombre: 'Galleta', precio: 10.97, lotes: [{ cantidad: 5, costo: 8, venceEn: 60 }] });
      const r = await ctx.http().post('/ventas').set(auth(vend)).send({ items: [{ productoId: p.id, cantidad: 1 }], pagos: [{ metodo: 'EFECTIVO', monto: 10.97 }], efectivoRecibido: 20 }).expect(201);
      expect(r.body).toMatchObject({ total: '10.97', redondeo: '0.03', montoPagado: '11', vuelto: '9' });
      const p2 = await crearProducto(ctx, { nombre: 'Galleta 2', precio: 10.94, lotes: [{ cantidad: 5, costo: 8, venceEn: 60 }] });
      const r2 = await ctx.http().post('/ventas').set(auth(vend)).send({ items: [{ productoId: p2.id, cantidad: 1 }], pagos: [{ metodo: 'EFECTIVO', monto: 10.94 }], efectivoRecibido: 20 }).expect(201);
      expect(r2.body).toMatchObject({ total: '10.94', redondeo: '-0.04', montoPagado: '10.9', vuelto: '9.1' });
      // Con Yape no hay redondeo: se cobra exacto
      const r3 = await ctx.http().post('/ventas').set(auth(vend)).send({ items: [{ productoId: p.id, cantidad: 1 }], pagos: [{ metodo: 'YAPE', monto: 10.97 }] }).expect(201);
      expect(r3.body.redondeo).toBe('0');
      const caja = await ctx.http().get('/caja/actual').set(auth(vend)).expect(200);
      expect(caja.body.efectivoEsperado).toBe('121.9'); // 100 + 11.00 + 10.90
    });

    it('PRODUCTO AL PESO: 0.350 kg x S/ 4.20 = S/ 1.47; no acepta decimales en productos por unidad', async () => {
      const kg = await crearProducto(ctx, { nombre: 'Arroz granel', precio: 4.2, porPeso: true, lotes: [{ cantidad: 50, costo: 3.5, venceEn: 200 }] });
      const un = await crearProducto(ctx, { nombre: 'Gaseosa', precio: 6, lotes: [{ cantidad: 10, costo: 5, venceEn: 200 }] });
      const r = await vender(ctx, vend, kg.id, 0.35, 1.47).expect(201);
      expect(r.body.total).toBe('1.47');
      expect((await ctx.prisma.producto.findUniqueOrThrow({ where: { id: kg.id } })).stockActual.toString()).toBe('49.65');
      const e = await vender(ctx, vend, un.id, 1.5, 9).expect(400);
      expect(e.body.mensaje).toMatch(/números enteros/);
    });

    it('UTILIDAD EXACTA: una venta que cruza dos lotes usa el costo real de cada uno', async () => {
      const p = await crearProducto(ctx, { nombre: 'Aceite', precio: 10, lotes: [{ cantidad: 2, costo: 6, venceEn: 10 }, { cantidad: 5, costo: 8, venceEn: 90 }] });
      const r = await vender(ctx, vend, p.id, 4, 40).expect(201);
      const adm = await ctx.http().get(`/ventas/${r.body.id}`).set(auth(admin)).expect(200);
      expect(adm.body.totalCosto).toBe('28'); // 2x6 + 2x8
      expect(adm.body.utilidad).toBe('12');
    });

    it('IGV 18% en boleta, operación exonerada, y exige DNI sobre S/ 700', async () => {
      const gravado = await crearProducto(ctx, { nombre: 'Aceite', precio: 11.8, lotes: [{ cantidad: 100, costo: 8, venceEn: 90 }] });
      const exo = await crearProducto(ctx, { nombre: 'Papa (exonerada)', precio: 3, afecto: false, lotes: [{ cantidad: 100, costo: 2, venceEn: 20 }] });
      const r = await ctx.http().post('/ventas').set(auth(vend)).send({
        tipoComprobante: 'BOLETA', clienteTipoDoc: 'DNI', clienteNumeroDoc: '45678912', clienteNombre: 'Juan Pérez',
        items: [{ productoId: gravado.id, cantidad: 1 }, { productoId: exo.id, cantidad: 1 }], pagos: [{ metodo: 'YAPE', monto: 14.8 }],
      }).expect(201);
      expect(r.body).toMatchObject({ serie: 'B001', numero: 1, opGravada: '10', opExonerada: '3', igv: '1.8', total: '14.8', estadoSunat: 'PENDIENTE' });

      const grande = await ctx.http().post('/ventas').set(auth(vend)).send({
        tipoComprobante: 'BOLETA', items: [{ productoId: gravado.id, cantidad: 61 }], pagos: [{ metodo: 'YAPE', monto: 719.8 }],
      }).expect(400);
      expect(grande.body.mensaje).toMatch(/700/);
      await ctx.http().post('/ventas').set(auth(vend)).send({
        tipoComprobante: 'BOLETA', clienteTipoDoc: 'DNI', clienteNumeroDoc: '123', items: [{ productoId: gravado.id, cantidad: 1 }], pagos: [{ metodo: 'YAPE', monto: 11.8 }],
      }).expect(400);
    });

    it('comprobante PDF (ticket 80 mm)', async () => {
      const p = await crearProducto(ctx, { nombre: 'Fideos', precio: 3.5, lotes: [{ cantidad: 10, costo: 2.8, venceEn: 90 }] });
      const v = await vender(ctx, vend, p.id, 2, 7).expect(201);
      const pdf = await ctx.http().get(`/ventas/${v.body.id}/comprobante`).set(auth(vend)).buffer(true).parse((res, cb) => {
        const chunks: Buffer[] = []; res.on('data', (c: Buffer) => chunks.push(c)); res.on('end', () => cb(null, Buffer.concat(chunks)));
      }).expect(200);
      expect(pdf.headers['content-type']).toMatch(/pdf/);
      expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    });
  });

  // ---------------------------------------------------------------- Anulación
  describe('Anulación (solo ADMIN)', () => {
    it('revierte dinero en caja y devuelve el stock a los MISMOS lotes', async () => {
      await abrirCaja(ctx, vend, 100);
      const p = await crearProducto(ctx, { nombre: 'Leche', precio: 4, lotes: [{ cantidad: 3, costo: 3, venceEn: 10 }, { cantidad: 10, costo: 3.2, venceEn: 90 }] });
      const [A, B] = p.lotes;
      const v = await vender(ctx, vend, p.id, 5, 20).expect(201); // 3 de A + 2 de B
      expect((await ctx.prisma.lote.findUniqueOrThrow({ where: { id: A.id } })).cantidadDisponible.toString()).toBe('0');
      expect((await ctx.prisma.lote.findUniqueOrThrow({ where: { id: B.id } })).cantidadDisponible.toString()).toBe('8');

      await ctx.http().post(`/ventas/${v.body.id}/anular`).set(auth(vend)).send({ motivo: 'Error' }).expect(403);
      await ctx.http().post(`/ventas/${v.body.id}/anular`).set(auth(admin)).send({}).expect(400); // motivo obligatorio
      await ctx.http().post(`/ventas/${v.body.id}/anular`).set(auth(admin)).send({ motivo: 'Cliente se arrepintió' }).expect(201);

      expect((await ctx.prisma.lote.findUniqueOrThrow({ where: { id: A.id } })).cantidadDisponible.toString()).toBe('3');
      expect((await ctx.prisma.lote.findUniqueOrThrow({ where: { id: B.id } })).cantidadDisponible.toString()).toBe('10');
      expect((await ctx.prisma.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe('13');
      const caja = await ctx.http().get('/caja/actual').set(auth(vend)).expect(200);
      expect(caja.body.efectivoEsperado).toBe('100'); // el dinero volvió
      const venta = await ctx.prisma.venta.findUniqueOrThrow({ where: { id: v.body.id } });
      expect(venta).toMatchObject({ estado: 'ANULADA', motivoAnulacion: 'Cliente se arrepintió', anuladaPorId: admin.id });
      expect(await ctx.prisma.movimientoKardex.count({ where: { tipo: 'ANULACION_VENTA' } })).toBe(2);
      expect(await ctx.prisma.auditoria.count({ where: { accion: 'ANULACION_VENTA' } })).toBe(1);
      await ctx.http().post(`/ventas/${v.body.id}/anular`).set(auth(admin)).send({ motivo: 'otra vez' }).expect(409);
    });

    it('dos anulaciones simultáneas de la misma venta: solo una se aplica', async () => {
      await abrirCaja(ctx, vend, 0);
      const p = await crearProducto(ctx, { nombre: 'Gaseosa', precio: 5, lotes: [{ cantidad: 10, costo: 4, venceEn: 90 }] });
      const v = await vender(ctx, vend, p.id, 2, 10).expect(201);
      const rs = await Promise.all([1, 2, 3].map(() => ctx.http().post(`/ventas/${v.body.id}/anular`).set(auth(admin)).send({ motivo: 'Duplicado' })));
      expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
      expect(rs.filter((r) => r.status === 409)).toHaveLength(2);
      expect((await ctx.prisma.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe('10'); // devuelto UNA vez
    });
  });

  // ---------------------------------------------------------------- Fiado
  describe('Fiado y créditos', () => {
    it('límite de crédito, pago inicial, abonos parciales y estado de cuenta', async () => {
      await abrirCaja(ctx, vend, 0);
      const p = await crearProducto(ctx, { nombre: 'Arroz 1kg', precio: 5, lotes: [{ cantidad: 100, costo: 4, venceEn: 90 }] });
      const c = await ctx.http().post('/clientes').set(auth(admin)).send({ nombre: 'Doña Rosa', tipoDocumento: 'DNI', numeroDocumento: '12345678', limiteCredito: 100 }).expect(201);

      // Fía 12 unidades (S/ 60) dejando S/ 10 de pago inicial -> deuda 50
      await ctx.http().post('/ventas').set(auth(vend)).send({ esFiado: true, clienteId: c.body.id, items: [{ productoId: p.id, cantidad: 12 }], pagos: [{ metodo: 'EFECTIVO', monto: 10 }] }).expect(201);
      let est = await ctx.http().get(`/clientes/${c.body.id}/estado-cuenta`).set(auth(vend)).expect(200);
      expect(est.body.deudaTotal).toBe('50');
      expect(est.body.disponible).toBe('50');

      // Intenta fiar S/ 60 más -> pasaría el límite de S/ 100
      const lim = await ctx.http().post('/ventas').set(auth(vend)).send({ esFiado: true, clienteId: c.body.id, items: [{ productoId: p.id, cantidad: 12 }], pagos: [] }).expect(409);
      expect(lim.body.mensaje).toMatch(/límite de crédito/);

      // Abono parcial por Yape
      const ab = await ctx.http().post(`/clientes/${c.body.id}/abonos`).set(auth(vend)).send({ monto: 20, metodoPago: 'YAPE' }).expect(201);
      expect(ab.body.saldoRestante).toBe('30');
      await ctx.http().post(`/clientes/${c.body.id}/abonos`).set(auth(vend)).send({ monto: 31, metodoPago: 'EFECTIVO' }).expect(409); // más que la deuda
      est = await ctx.http().get(`/clientes/${c.body.id}/estado-cuenta`).set(auth(vend)).expect(200);
      expect(est.body.ventasPendientes[0].saldoPendiente).toBe('30');
      expect(est.body.movimientos.map((m: any) => m.tipo)).toEqual(['ABONO', 'CARGO']);

      // Caja: 10 efectivo inicial + abono 20 por Yape
      const caja = await ctx.http().get('/caja/actual').set(auth(vend)).expect(200);
      expect(caja.body.totalesPorMetodo).toMatchObject({ EFECTIVO: '10', YAPE: '20' });

      // Liquida
      await ctx.http().post(`/clientes/${c.body.id}/abonos`).set(auth(vend)).send({ monto: 30, metodoPago: 'EFECTIVO' }).expect(201);
      expect((await ctx.prisma.cliente.findUniqueOrThrow({ where: { id: c.body.id } })).saldoDeuda.toString()).toBe('0');
      expect(await ctx.prisma.venta.count({ where: { saldoPendiente: { gt: 0 } } })).toBe(0);
      expect(await ctx.prisma.auditoria.count({ where: { accion: 'ABONO_FIADO' } })).toBe(2);
    });

    it('no se puede fiar sin cliente, y el vendedor no fija límites de crédito', async () => {
      await abrirCaja(ctx, vend, 0);
      const p = await crearProducto(ctx, { nombre: 'X', precio: 5, lotes: [{ cantidad: 10, costo: 4, venceEn: 90 }] });
      await ctx.http().post('/ventas').set(auth(vend)).send({ esFiado: true, items: [{ productoId: p.id, cantidad: 1 }], pagos: [] }).expect(400);
      const c = await ctx.http().post('/clientes').set(auth(vend)).send({ nombre: 'Nuevo', limiteCredito: 5000 }).expect(201);
      expect(c.body.limiteCredito).toBe('0');
    });

    it('anular venta fiada reduce la deuda; si ya tuvo abonos, se bloquea', async () => {
      await abrirCaja(ctx, vend, 0);
      const p = await crearProducto(ctx, { nombre: 'X', precio: 10, lotes: [{ cantidad: 10, costo: 4, venceEn: 90 }] });
      const c = await ctx.http().post('/clientes').set(auth(admin)).send({ nombre: 'Pedro', limiteCredito: 500 }).expect(201);
      const v1 = await ctx.http().post('/ventas').set(auth(vend)).send({ esFiado: true, clienteId: c.body.id, items: [{ productoId: p.id, cantidad: 2 }], pagos: [] }).expect(201);
      await ctx.http().post(`/ventas/${v1.body.id}/anular`).set(auth(admin)).send({ motivo: 'Se equivocaron' }).expect(201);
      expect((await ctx.prisma.cliente.findUniqueOrThrow({ where: { id: c.body.id } })).saldoDeuda.toString()).toBe('0');
      const v2 = await ctx.http().post('/ventas').set(auth(vend)).send({ esFiado: true, clienteId: c.body.id, items: [{ productoId: p.id, cantidad: 2 }], pagos: [] }).expect(201);
      await ctx.http().post(`/clientes/${c.body.id}/abonos`).set(auth(vend)).send({ monto: 5, metodoPago: 'EFECTIVO' }).expect(201);
      const r = await ctx.http().post(`/ventas/${v2.body.id}/anular`).set(auth(admin)).send({ motivo: 'x x x' }).expect(409);
      expect(r.body.mensaje).toMatch(/abonos/);
    });
  });

  // ---------------------------------------------------------------- Inventario
  describe('Compras, lotes, kardex y mermas', () => {
    it('la compra crea lotes con costo real y vencimiento, actualiza stock/costo y deja kardex + auditoría', async () => {
      const p = await crearProducto(ctx, { nombre: 'Leche', precio: 4.3, lotes: [{ cantidad: 5, costo: 3.5, venceEn: 60 }] });
      const prov = await ctx.prisma.proveedor.create({ data: { nombre: 'Distribuidora' } });
      const r = await ctx.http().post('/compras').set(auth(admin)).send({
        proveedorId: prov.id, numeroDocumento: 'F001-123',
        items: [{ productoId: p.id, cantidad: 20, costoUnitario: 3.7, fechaVencimiento: '2031-01-15' }],
      }).expect(201);
      expect(r.body.total).toBe('74');
      expect(r.body.detalles[0].lote.cantidadDisponible).toBe('20');
      const prod = await ctx.prisma.producto.findUniqueOrThrow({ where: { id: p.id } });
      expect(prod.stockActual.toString()).toBe('25');
      expect(prod.precioCompra.toString()).toBe('3.7');
      const k = await ctx.http().get(`/kardex?productoId=${p.id}`).set(auth(admin)).expect(200);
      expect(k.body.datos[0]).toMatchObject({ tipo: 'COMPRA', cantidad: '20', stockResultante: '25' });
      expect(await ctx.prisma.auditoria.count({ where: { accion: 'COMPRA' } })).toBe(1);
      const vencido = await ctx.http().post('/compras').set(auth(admin)).send({ proveedorId: prov.id, items: [{ productoId: p.id, cantidad: 1, costoUnitario: 1, fechaVencimiento: '2020-01-01' }] }).expect(400);
      expect(vencido.body.mensaje).toMatch(/vencido/);
    });

    it('merma: motivo escrito obligatorio, baja el stock y queda en kardex y auditoría', async () => {
      const p = await crearProducto(ctx, { nombre: 'Yogurt', precio: 3, lotes: [{ cantidad: 10, costo: 2, venceEn: 1 }] });
      const lote = p.lotes[0];
      await ctx.http().post('/mermas').set(auth(admin)).send({ loteId: lote.id, cantidad: 2, motivo: 'VENCIMIENTO' }).expect(400);
      await ctx.http().post('/mermas').set(auth(admin)).send({ loteId: lote.id, cantidad: 2, motivo: 'VENCIMIENTO', detalle: '  ' }).expect(400);
      await ctx.http().post('/mermas').set(auth(admin)).send({ loteId: lote.id, cantidad: 11, motivo: 'ROTURA', detalle: 'Se rompieron' }).expect(409);
      const m = await ctx.http().post('/mermas').set(auth(admin)).send({ loteId: lote.id, cantidad: 4, motivo: 'VENCIMIENTO', detalle: 'Pasó su fecha' }).expect(201);
      expect(m.body.costoTotal).toBe('8');
      expect((await ctx.prisma.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe('6');
      expect(await ctx.prisma.movimientoKardex.count({ where: { tipo: 'MERMA' } })).toBe(1);
      expect(await ctx.prisma.auditoria.count({ where: { accion: 'MERMA' } })).toBe(1);
    });
  });

  // ---------------------------------------------------------------- Alertas y reportes
  describe('Alertas y reportes', () => {
    it('stock bajo con días estimados + lotes por vencer/vencidos + resumen del día', async () => {
      await abrirCaja(ctx, vend, 0);
      const a = await crearProducto(ctx, { nombre: 'Pan', precio: 1, minimo: 50, lotes: [{ cantidad: 60, costo: 0.5, venceEn: 2 }] });
      const b = await crearProducto(ctx, { nombre: 'Sal', precio: 1, minimo: 5, lotes: [{ cantidad: 100, costo: 0.5, venceEn: 400 }] });
      const c = await crearProducto(ctx, { nombre: 'Viejo', precio: 1, minimo: 0, lotes: [{ cantidad: 3, costo: 0.5, venceEn: -2 }] });
      await vender(ctx, vend, a.id, 30, 30).expect(201); // quedan 30 (< mínimo 50)

      const r = await ctx.http().get('/alertas?dias=7').set(auth(vend)).expect(200);
      expect(r.body.stockBajo).toHaveLength(1);
      expect(r.body.stockBajo[0]).toMatchObject({ nombre: 'Pan', stockActual: '30', vendidoUltimos30Dias: '30', diasRestantes: 30 });
      const estados = Object.fromEntries(r.body.porVencer.map((x: any) => [x.nombre, x.estado]));
      expect(estados).toEqual({ Viejo: 'VENCIDO', Pan: 'POR_VENCER' });
      expect(r.body.porVencer.find((x: any) => x.nombre === 'Sal')).toBeUndefined();

      const d = await ctx.http().get('/resumen-dia').set(auth(vend)).expect(200);
      expect(d.body).toMatchObject({ totalVendido: '30', cantidadVentas: 1, montoRecaudado: '30', productosStockBajo: 1, fiadoPendiente: '0' });
    });

    it('reportes ADMIN en JSON, Excel y PDF (y vedados al vendedor)', async () => {
      await abrirCaja(ctx, vend, 0);
      const a = await crearProducto(ctx, { nombre: 'Producto A', precio: 10, lotes: [{ cantidad: 100, costo: 6, venceEn: 90 }] });
      const b = await crearProducto(ctx, { nombre: 'Producto B', precio: 1, lotes: [{ cantidad: 100, costo: 0.5, venceEn: 90 }] });
      await vender(ctx, vend, a.id, 9, 90).expect(201);
      await vender(ctx, vend, b.id, 10, 10).expect(201);

      await ctx.http().get('/reportes/abc').set(auth(vend)).expect(403);
      const top = await ctx.http().get('/reportes/top-productos?ordenarPor=utilidad').set(auth(admin)).expect(200);
      expect(top.body.filas[0]).toMatchObject({ producto: 'Producto A', ingresos: 90, utilidad: 36 });
      const abc = await ctx.http().get('/reportes/abc').set(auth(admin)).expect(200);
      expect(abc.body.filas.map((f: any) => f.clase)).toEqual(['A', 'B']);
      for (const ruta of ['ventas-por-hora', 'utilidad', 'mermas', 'deudas']) {
        const r = await ctx.http().get(`/reportes/${ruta}`).set(auth(admin)).expect(200);
        expect(r.body.columnas.length).toBeGreaterThan(0);
      }
      const bin = (res: any, cb: any) => { const c: Buffer[] = []; res.on('data', (x: Buffer) => c.push(x)); res.on('end', () => cb(null, Buffer.concat(c))); };
      const xlsx = await ctx.http().get('/reportes/top-productos?formato=xlsx').set(auth(admin)).buffer(true).parse(bin).expect(200);
      expect(xlsx.headers['content-type']).toMatch(/spreadsheetml/);
      expect((xlsx.body as Buffer).subarray(0, 2).toString()).toBe('PK'); // .xlsx es un zip
      const pdf = await ctx.http().get('/reportes/utilidad?formato=pdf').set(auth(admin)).buffer(true).parse(bin).expect(200);
      expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    });
  });

  // ---------------------------------------------------------------- Barreras de la base de datos
  describe('Barreras en la base de datos (aunque el código tuviera un bug)', () => {
    it('kardex, auditoría e historial son inmutables; no hay stock negativo ni mermas sin motivo', async () => {
      const p = await crearProducto(ctx, { nombre: 'X', precio: 5, lotes: [{ cantidad: 10, costo: 4, venceEn: 90 }] });
      await ctx.prisma.movimientoKardex.create({ data: { productoId: p.id, tipo: 'AJUSTE', cantidad: 1, stockResultante: 11, costoUnitario: 4, usuarioId: admin.id } });
      await ctx.prisma.auditoria.create({ data: { accion: 'CONFIG_CAMBIADA', entidad: 'X', entidadId: '1' } });
      await expect(ctx.prisma.$executeRawUnsafe(`UPDATE kardex SET cantidad = 99`)).rejects.toThrow(/historico/);
      await expect(ctx.prisma.$executeRawUnsafe(`DELETE FROM kardex`)).rejects.toThrow(/historico/);
      await expect(ctx.prisma.$executeRawUnsafe(`DELETE FROM auditoria`)).rejects.toThrow(/historico/);
      await expect(ctx.prisma.$executeRawUnsafe(`UPDATE lotes SET "cantidadDisponible" = -5`)).rejects.toThrow(/lotes_cantidad_valida|check/i);
      await expect(ctx.prisma.$executeRawUnsafe(`UPDATE productos SET "stockActual" = -1`)).rejects.toThrow(/productos_stock_no_negativo|check/i);
      await expect(ctx.prisma.merma.create({ data: { productoId: p.id, loteId: p.lotes[0].id, cantidad: 1, motivo: 'OTRO', detalle: '', costoUnitario: 1, costoTotal: 1, usuarioId: admin.id } })).rejects.toThrow();
    });
  });

  // ---------------------------------------------------------------- Seed
  describe('Seed automático (catálogo peruano)', () => {
    it('carga los 213 productos del catálogo con categorías y lotes; stock = suma de lotes', async () => {
      await ctx.prisma.sesionUsuario.deleteMany({ where: { usuario: { rol: 'VENDEDOR' } } });
      await ctx.prisma.usuario.deleteMany({ where: { rol: 'VENDEDOR' } });
      await ejecutarSeed(ctx.prisma);
      const catalogo = leerCatalogo();
      expect(await ctx.prisma.producto.count()).toBe(catalogo.length);
      expect(catalogo.length).toBe(213);
      const nombres = (await ctx.prisma.producto.findMany()).map((p) => p.nombre).join('|');
      for (const esperado of ['Gaseosa Inca Kola Botella 1.5 L', 'Leche Evaporada Gloria Etiqueta Azul Lata 390 g', 'Arroz a granel', 'Pan francés', 'Huevos Pardos La Calera a Granel']) {
        expect(nombres).toContain(esperado);
      }
      expect(await ctx.prisma.producto.count({ where: { esPorPeso: true } })).toBe(3);
      expect(await ctx.prisma.producto.count({ where: { unidad: 'BOLSA' } })).toBeGreaterThan(0);
      expect(await ctx.prisma.categoria.count()).toBe(8);
      for (const p of await ctx.prisma.producto.findMany()) {
        const s = await ctx.prisma.lote.aggregate({ where: { productoId: p.id }, _sum: { cantidadDisponible: true } });
        expect((s._sum.cantidadDisponible ?? 0).toString()).toBe(p.stockActual.toString());
      }
      expect((await ctx.prisma.configuracion.findUniqueOrThrow({ where: { id: 1 } })).catalogoVersion).toBe(CATALOGO_VERSION);
    });

    it('no se vuelve a importar ni duplica: respeta códigos cambiados y productos que ya existían', async () => {
      const previo = await crearProducto(ctx, { nombre: 'Pan francés', precio: 0.35, codigo: 'MI-PAN', lotes: [{ cantidad: 10, costo: 0.2, venceEn: 1 }] });
      await ejecutarSeed(ctx.prisma);
      expect(await ctx.prisma.producto.count({ where: { nombre: 'Pan francés' } })).toBe(1); // no duplicó por nombre
      expect((await ctx.prisma.producto.findUniqueOrThrow({ where: { id: previo.id } })).precioVenta.toString()).toBe('0.35');
      // El dueño asigna el código de barras real a un producto del catálogo
      const agua = await ctx.prisma.producto.findFirstOrThrow({ where: { codigo: '77502000109' } });
      await ctx.http().patch(`/productos/${agua.id}`).set(auth(admin)).send({ codigo: '7751271001235' }).expect(200);
      const total = await ctx.prisma.producto.count();
      await ejecutarSeed(ctx.prisma); // segundo arranque
      expect(await ctx.prisma.producto.count()).toBe(total);
      expect(await importarCatalogo(ctx.prisma)).toBe(0);
    });

    it('sin stock de ejemplo: STOCK_DE_EJEMPLO=false carga el catálogo con stock 0', async () => {
      process.env.STOCK_DE_EJEMPLO = 'false';
      try {
        await ejecutarSeed(ctx.prisma);
        expect(await ctx.prisma.lote.count()).toBe(0);
        expect(await ctx.prisma.producto.count({ where: { stockActual: { gt: 0 } } })).toBe(0);
      } finally { delete process.env.STOCK_DE_EJEMPLO; }
    });

    it('instalación real: catálogo vacío si CARGAR_CATALOGO=false, y no se vuelve a ofrecer', async () => {
      process.env.CARGAR_CATALOGO = 'false';
      try { await ejecutarSeed(ctx.prisma); } finally { delete process.env.CARGAR_CATALOGO; }
      expect(await ctx.prisma.producto.count()).toBe(0);
      await ejecutarSeed(ctx.prisma); // siguiente arranque, ya sin la variable
      expect(await ctx.prisma.producto.count()).toBe(0);
    });

    it('con el seed cargado se vende de inmediato y sale primero el lote que vence antes', async () => {
      await ejecutarSeed(ctx.prisma);
      await abrirCaja(ctx, admin, 50);
      const conDos = await ctx.prisma.$queryRaw<{ productoId: string }[]>`SELECT "productoId" FROM lotes GROUP BY "productoId" HAVING COUNT(*) = 2 LIMIT 1`;
      const p = await ctx.prisma.producto.findUniqueOrThrow({ where: { id: conDos[0].productoId } });
      const antes = await ctx.prisma.lote.findMany({ where: { productoId: p.id }, orderBy: { fechaVencimiento: 'asc' } });
      await vender(ctx, admin, p.id, 1, Number(p.precioVenta)).expect(201);
      const despues = await ctx.prisma.lote.findMany({ where: { productoId: p.id }, orderBy: { fechaVencimiento: 'asc' } });
      expect(despues[0].cantidadDisponible.toString()).toBe(antes[0].cantidadDisponible.minus(1).toString());
      expect(despues[1].cantidadDisponible.toString()).toBe(antes[1].cantidadDisponible.toString());
    });
  });

  // ---------------------------------------------------------------- Código de barras
  describe('Código de barras', () => {
    it('asignar un código escaneado a un producto: único, auditado y luego se encuentra por código', async () => {
      const a = await crearProducto(ctx, { nombre: 'Atún', precio: 5, lotes: [{ cantidad: 5, costo: 4, venceEn: 300 }] });
      const b = await crearProducto(ctx, { nombre: 'Sardina', precio: 4, lotes: [{ cantidad: 5, costo: 3, venceEn: 300 }] });
      await ctx.http().patch(`/productos/${a.id}`).set(auth(admin)).send({ codigo: '7750885012345' }).expect(200);
      const r = await ctx.http().patch(`/productos/${b.id}`).set(auth(admin)).send({ codigo: '7750885012345' }).expect(409);
      expect(r.body.mensaje).toMatch(/Atún/);
      await ctx.http().patch(`/productos/${b.id}`).set(auth(vend)).send({ codigo: '123' }).expect(403);
      const encontrado = await ctx.http().get('/productos/por-codigo/7750885012345').set(auth(vend)).expect(200);
      expect(encontrado.body.id).toBe(a.id);
      await ctx.http().get('/productos/por-codigo/0000000000000').set(auth(vend)).expect(404);
      expect(await ctx.prisma.auditoria.count({ where: { accion: 'PRODUCTO_EDITADO' } })).toBe(1);
    });

    it('direcciones para conectar celulares: requiere sesión y solo da IPs privadas', async () => {
      await ctx.http().get('/sistema/conexion').expect(401);
      const r = await ctx.http().get('/sistema/conexion').set(auth(vend)).expect(200);
      expect(r.body.puerto).toBeGreaterThan(0);
      for (const d of r.body.direcciones) expect(d.url).toMatch(/^http:\/\/(192\.168|10\.|172\.)/);
    });

        it('nombre del negocio visible sin iniciar sesión (pantalla de ingreso)', async () => {
      const r = await ctx.http().get('/configuracion/publica').expect(200);
      expect(r.body).toEqual({ nombreNegocio: 'Mi Bodega' });
    });
  });
});
