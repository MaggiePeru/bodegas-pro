import * as ExcelJS from 'exceljs';
import PDFDocument = require('pdfkit');
import { enPractica } from '../../common/modo';

export type TipoColumna = 'texto' | 'moneda' | 'numero' | 'porcentaje';
export interface Columna { clave: string; titulo: string; tipo: TipoColumna }
export interface Reporte {
  titulo: string;
  subtitulo?: string;
  columnas: Columna[];
  filas: Record<string, string | number | null>[];
  totales?: Record<string, string | number>;
}

const numero = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));

export async function aExcel(r: Reporte): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Bodegas Pro';
  const ws = wb.addWorksheet(r.titulo.slice(0, 30));
  ws.addRow([enPractica() ? `${r.titulo} (PRÁCTICA: datos de prueba)` : r.titulo]).font = { bold: true, size: 14 };
  if (r.subtitulo) ws.addRow([r.subtitulo]).font = { italic: true, color: { argb: 'FF666666' } };
  ws.addRow([]);
  const cab = ws.addRow(r.columnas.map((c) => c.titulo));
  cab.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cab.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } }; });
  const formato = (t: TipoColumna) => (t === 'moneda' ? '"S/" #,##0.00' : t === 'porcentaje' ? '0.0"%"' : t === 'numero' ? '#,##0.###' : '@');
  for (const f of r.filas) {
    const fila = ws.addRow(r.columnas.map((c) => (c.tipo === 'texto' ? f[c.clave] : numero(f[c.clave]))));
    fila.eachCell((cell, i) => { cell.numFmt = formato(r.columnas[i - 1].tipo); });
  }
  if (r.totales) {
    const t = ws.addRow(r.columnas.map((c, i) => (i === 0 ? 'TOTAL' : r.totales![c.clave] !== undefined ? (c.tipo === 'texto' ? r.totales![c.clave] : numero(r.totales![c.clave])) : null)));
    t.font = { bold: true };
    t.eachCell((cell, i) => { cell.numFmt = formato(r.columnas[i - 1].tipo); });
  }
  r.columnas.forEach((c, i) => { ws.getColumn(i + 1).width = Math.max(14, c.titulo.length + 4, i === 0 ? 30 : 0); });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const fmt = (v: unknown, t: TipoColumna) => {
  if (v === null || v === undefined || v === '') return '';
  if (t === 'moneda') return `S/ ${Number(v).toFixed(2)}`;
  if (t === 'porcentaje') return `${Number(v).toFixed(1)}%`;
  if (t === 'numero') return String(Number(Number(v).toFixed(3)));
  return String(v);
};

export function aPdf(r: Reporte): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 36, layout: r.columnas.length > 6 ? 'landscape' : 'portrait' });
  const trozos: Buffer[] = [];
  doc.on('data', (c: Buffer) => trozos.push(c));
  const fin = new Promise<Buffer>((ok) => doc.on('end', () => ok(Buffer.concat(trozos))));
  const ancho = doc.page.width - 72;
  const colW = ancho / r.columnas.length;

  if (enPractica()) doc.font('Helvetica-Bold').fontSize(10).fillColor('#B45309').text('MODO PRÁCTICA: datos de prueba, no son de la bodega real.').fillColor('black');
  doc.font('Helvetica-Bold').fontSize(16).text(r.titulo);
  if (r.subtitulo) doc.font('Helvetica').fontSize(9).fillColor('#666666').text(r.subtitulo).fillColor('black');
  doc.moveDown();

  const cabecera = () => {
    const y = doc.y;
    doc.rect(36, y - 2, ancho, 16).fill('#059669').fillColor('white').font('Helvetica-Bold').fontSize(8);
    r.columnas.forEach((c, i) => doc.text(c.titulo, 38 + i * colW, y + 2, { width: colW - 4, align: c.tipo === 'texto' ? 'left' : 'right' }));
    doc.fillColor('black').font('Helvetica');
    doc.y = y + 18;
  };
  const dibujar = (f: Record<string, unknown>, negrita = false) => {
    if (doc.y > doc.page.height - 60) { doc.addPage(); cabecera(); }
    const y = doc.y;
    doc.font(negrita ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
    r.columnas.forEach((c, i) => doc.text(fmt(f[c.clave], c.tipo), 38 + i * colW, y, { width: colW - 4, align: c.tipo === 'texto' ? 'left' : 'right', lineBreak: false, ellipsis: true }));
    doc.y = y + 13;
  };
  cabecera();
  for (const f of r.filas) dibujar(f);
  if (r.totales) dibujar({ [r.columnas[0].clave]: 'TOTAL', ...r.totales }, true);
  if (r.filas.length === 0) doc.moveDown().fontSize(10).text('Sin datos en el período elegido.');
  doc.end();
  return fin;
}
