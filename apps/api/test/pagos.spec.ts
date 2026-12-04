import { D, redondeoEfectivo } from '../src/common/money';
import { resolverPagos } from '../src/modules/ventas/pagos';

describe('Redondeo de efectivo (.95-.99 sube al sol siguiente; el resto baja a S/ 0.10)', () => {
  it.each([
    ['10.97', '0.03'], ['10.95', '0.05'], ['10.99', '0.01'], ['2.99', '0.01'], ['0.96', '0.04'],
    ['10.94', '-0.04'], ['10.47', '-0.07'], ['10.90', '0'], ['0.30', '0'], ['4.81', '-0.01'], ['11', '0'],
  ])('total %s -> redondeo %s', (total, esperado) => {
    expect(redondeoEfectivo(total).toString()).toBe(esperado);
  });
});

describe('resolverPagos', () => {
  it('efectivo exacto con vuelto', () => {
    const r = resolverPagos(D('10.97'), false, [{ metodo: 'EFECTIVO', monto: 10.97 }], 20);
    expect(r.redondeo.toString()).toBe('0.03');
    expect(r.totalACobrar.toString()).toBe('11');
    expect(r.vuelto.toString()).toBe('9');
  });
  it('pago mixto Yape + Efectivo (sin redondeo)', () => {
    const r = resolverPagos(D('10.97'), false, [{ metodo: 'YAPE', monto: 5 }, { metodo: 'EFECTIVO', monto: 5.97 }], 10);
    expect(r.redondeo.toString()).toBe('0');
    expect(r.vuelto.toString()).toBe('4.03');
  });
  it('rechaza pagos que no suman el total', () => {
    expect(() => resolverPagos(D(10), false, [{ metodo: 'YAPE', monto: 9 }])).toThrow(/suman/);
  });
  it('rechaza efectivo recibido menor al cobro', () => {
    expect(() => resolverPagos(D(10), false, [{ metodo: 'EFECTIVO', monto: 10 }], 5)).toThrow(/no alcanza/);
  });
  it('fiado con pago inicial deja saldo pendiente', () => {
    const r = resolverPagos(D(50), true, [{ metodo: 'EFECTIVO', monto: 20 }]);
    expect(r.saldoPendiente.toString()).toBe('30');
    expect(r.redondeo.toString()).toBe('0');
  });
  it('fiado pagando todo es un error', () => {
    expect(() => resolverPagos(D(50), true, [{ metodo: 'EFECTIVO', monto: 50 }])).toThrow(/no es fiado/);
  });
});
