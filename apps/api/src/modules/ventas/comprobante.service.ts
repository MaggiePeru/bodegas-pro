import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import PDFDocument = require('pdfkit');
import { UsuarioActual } from '../../common/decorators';
import { r2 } from '../../common/money';
import { PrismaService } from '../../prisma/prisma.service';
import { enPractica } from '../../common/modo';

const MM = 2.8346; // puntos por milímetro
const ANCHO = 80 * MM; // ticketera térmica de 80 mm
const MARGEN = 8;

const fecha = (d: Date) => new Date(d.getTime() - 5 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
const num = (n: number) => String(n).padStart(8, '0');

@Injectable()
export class ComprobanteService {
  constructor(private readonly prisma: PrismaService) {}

  /** PDF listo para ticketera térmica (80 mm) o para descargar. Sirve para Ticket simple y Boleta. */
  async generarPdf(ventaId: string, u: UsuarioActual): Promise<Buffer> {
    const v = await this.prisma.venta.findUnique({
      where: { id: ventaId }, include: { detalles: true, pagos: true, vendedor: { select: { nombre: true } } },
    });
    if (!v) throw new NotFoundException('Venta no encontrada.');
    if (u.rol !== 'ADMIN' && v.vendedorId !== u.id) throw new ForbiddenException('Esa venta no es tuya.');
    const cfg = await this.prisma.configuracion.findUniqueOrThrow({ where: { id: 1 } });

    const esBoleta = v.tipoComprobante === 'BOLETA';
    const practica = enPractica();
    const alto = (practica ? 40 : 0) + 330 + v.detalles.length * 34 + v.pagos.length * 12 + (esBoleta ? 70 : 0) + (v.esFiado ? 40 : 0) + (v.estado === 'ANULADA' ? 30 : 0);
    const doc = new PDFDocument({ size: [ANCHO, alto], margin: MARGEN, info: { Title: `${v.serie}-${num(v.numero)}` } });
    const trozos: Buffer[] = [];
    doc.on('data', (c: Buffer) => trozos.push(c));
    const fin = new Promise<Buffer>((ok) => doc.on('end', () => ok(Buffer.concat(trozos))));
    const W = ANCHO - MARGEN * 2;
    const linea = () => { doc.moveDown(0.3).fontSize(7).text('-'.repeat(46), { align: 'center' }).moveDown(0.3); };
    const fila = (izq: string, der: string, size = 8, bold = false) => {
      const y = doc.y;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).text(izq, MARGEN, y, { width: W * 0.62 });
      doc.text(der, MARGEN + W * 0.6, y, { width: W * 0.4, align: 'right' });
      doc.font('Helvetica');
    };

    if (practica) {
      doc.font('Helvetica-Bold').fontSize(10).text('*** PRÁCTICA ***', { align: 'center' });
      doc.font('Helvetica').fontSize(7).text('Sin valor. No es una venta real.', { align: 'center' }).moveDown(0.4);
    }
    doc.font('Helvetica-Bold').fontSize(11).text(cfg.nombreNegocio, { align: 'center' });
    doc.font('Helvetica').fontSize(8);
    if (cfg.ruc) doc.text(`RUC: ${cfg.ruc}`, { align: 'center' });
    if (cfg.direccion) doc.text(cfg.direccion, { align: 'center' });
    if (cfg.telefono) doc.text(`Tel: ${cfg.telefono}`, { align: 'center' });
    linea();
    doc.font('Helvetica-Bold').fontSize(9).text(esBoleta ? 'BOLETA DE VENTA' : 'TICKET DE VENTA', { align: 'center' });
    doc.text(`${v.serie}-${num(v.numero)}`, { align: 'center' });
    doc.font('Helvetica').fontSize(8).text(`Fecha: ${fecha(v.fecha)}`).text(`Atendió: ${v.vendedor.nombre}`);
    if (v.estado === 'ANULADA') doc.font('Helvetica-Bold').fontSize(10).fillColor('red').text('*** ANULADA ***', { align: 'center' }).fillColor('black').font('Helvetica');
    if (esBoleta) {
      doc.text(`Cliente: ${v.clienteNombre ?? 'CLIENTES VARIOS'}`);
      if (v.clienteTipoDoc !== 'SIN_DOCUMENTO') doc.text(`${v.clienteTipoDoc}: ${v.clienteNumeroDoc ?? ''}`);
    } else if (v.clienteNombre) doc.text(`Cliente: ${v.clienteNombre}`);
    linea();

    for (const d of v.detalles) {
      doc.font('Helvetica').fontSize(8).text(d.nombreProducto, MARGEN, doc.y, { width: W });
      fila(`  ${d.cantidad.toString()} ${d.unidad.toLowerCase()} x ${r2(d.precioUnitario).toFixed(2)}`, r2(d.subtotal).toFixed(2));
    }
    linea();
    if (esBoleta) {
      fila('Op. Gravada', `S/ ${r2(v.opGravada).toFixed(2)}`);
      if (v.opExonerada.gt(0)) fila('Op. Exonerada', `S/ ${r2(v.opExonerada).toFixed(2)}`);
      fila('IGV (18%)', `S/ ${r2(v.igv).toFixed(2)}`);
    }
    if (!v.redondeo.isZero()) fila('Redondeo', `S/ ${r2(v.redondeo).toFixed(2)}`);
    fila('TOTAL', `S/ ${r2(v.total.plus(v.redondeo)).toFixed(2)}`, 11, true);
    linea();
    for (const p of v.pagos) fila(`Pago ${p.metodoPago}`, `S/ ${r2(p.monto).toFixed(2)}`);
    if (v.efectivoRecibido) fila('Efectivo recibido', `S/ ${r2(v.efectivoRecibido).toFixed(2)}`);
    if (v.vuelto.gt(0)) fila('VUELTO', `S/ ${r2(v.vuelto).toFixed(2)}`, 9, true);
    if (v.esFiado) fila('QUEDA A CUENTA (FIADO)', `S/ ${r2(v.saldoPendiente).toFixed(2)}`, 9, true);
    linea();
    doc.fontSize(8).text(cfg.mensajePieTicket, MARGEN, doc.y, { align: 'center', width: W });
    if (esBoleta) {
      doc.moveDown(0.4).fontSize(6.5).text(
        v.estadoSunat === 'ACEPTADO' ? 'Representación impresa de la boleta electrónica.' : 'Documento pendiente de envío a SUNAT.',
        { align: 'center', width: W },
      );
    }
    doc.end();
    return fin;
  }
}
