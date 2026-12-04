import { FileSpreadsheet, FileText } from 'lucide-react';
import { useState } from 'react';
import { Boton, Cargando, ErrorCarga, Opciones, Titulo, useAviso, useDatos } from '../components/ui';
import { api, descargar } from '../lib/api';
import { haceDiasYmd, hoyYmd } from '../lib/formato';

const REPORTES = [
  { ruta: 'top-productos', texto: 'Lo que más se vende' },
  { ruta: 'top-productos?ordenarPor=utilidad', texto: 'Lo que más deja ganancia' },
  { ruta: 'utilidad', texto: 'Ganancia por día' },
  { ruta: 'abc', texto: 'Productos importantes (ABC)' },
  { ruta: 'ventas-por-hora', texto: 'Ventas por hora' },
  { ruta: 'mermas', texto: 'Bajas de mercadería' },
  { ruta: 'deudas', texto: 'Quién me debe' },
];

export default function Reportes() {
  const aviso = useAviso();
  const [rep, setRep] = useState(REPORTES[0].ruta);
  const [desde, setDesde] = useState(haceDiasYmd(29));
  const [hasta, setHasta] = useState(hoyYmd());
  const [bajando, setBajando] = useState<string | null>(null);
  const sep = rep.includes('?') ? '&' : '?';
  const url = `/reportes/${rep}${sep}desde=${desde}&hasta=${hasta}`;
  const datos = useDatos(() => api(url), [url]);

  const bajar = async (formato: 'xlsx' | 'pdf') => {
    setBajando(formato);
    try { await descargar(`${url}&formato=${formato}`, `${rep.split('?')[0]}-${desde}-a-${hasta}.${formato}`); }
    catch (e: any) { aviso(e.message, 'error'); } finally { setBajando(null); }
  };
  const fmt = (v: any, tipo: string) => v === null || v === undefined || v === '' ? '' : tipo === 'moneda' ? `S/ ${Number(v).toFixed(2)}` : tipo === 'porcentaje' ? `${Number(v).toFixed(1)}%` : tipo === 'numero' ? String(Number(Number(v).toFixed(3))) : String(v);

  return (
    <div className="mx-auto max-w-6xl">
      <Titulo acciones={<>
        <Boton color="cobrar" icono={FileSpreadsheet} cargando={bajando === 'xlsx'} onClick={() => bajar('xlsx')}>Descargar Excel</Boton>
        <Boton color="peligro" icono={FileText} cargando={bajando === 'pdf'} onClick={() => bajar('pdf')}>Descargar PDF</Boton>
      </>}>Reportes</Titulo>
      <Opciones valor={rep} alCambiar={setRep} opciones={REPORTES.map((r) => ({ valor: r.ruta, texto: r.texto }))} />
      {rep !== 'deudas' && (
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <label className="text-lg font-bold">Desde<input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} className="mt-1 block min-h-[60px] rounded-xl border-3 border-linea bg-papel px-3 text-xl" /></label>
          <label className="text-lg font-bold">Hasta<input type="date" value={hasta} min={desde} max={hoyYmd()} onChange={(e) => setHasta(e.target.value)} className="mt-1 block min-h-[60px] rounded-xl border-3 border-linea bg-papel px-3 text-xl" /></label>
          <Opciones valor={desde} alCambiar={(d) => { setDesde(d); setHasta(hoyYmd()); }} opciones={[{ valor: hoyYmd(), texto: 'Hoy' }, { valor: haceDiasYmd(6), texto: '7 días' }, { valor: haceDiasYmd(29), texto: '30 días' }]} />
        </div>
      )}
      <section className="mt-5 rounded-3xl border-3 border-linea bg-papel p-5">
        {datos.cargando && !datos.datos ? <Cargando /> : datos.error ? <ErrorCarga mensaje={datos.error} /> : datos.datos && (
          <>
            <h2 className="text-2xl font-bold">{datos.datos.titulo}</h2>
            {datos.datos.subtitulo && <p className="mb-4 text-lg text-suave">{datos.datos.subtitulo}</p>}
            {datos.datos.filas.length === 0 ? <p className="py-6 text-xl text-suave">No hay datos en estas fechas.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-lg">
                  <thead className="border-b-3 border-tinta">
                    <tr>{datos.datos.columnas.map((c: any) => <th key={c.clave} className={`p-2 ${c.tipo === 'texto' ? 'text-left' : 'text-right'}`}>{c.titulo}</th>)}</tr>
                  </thead>
                  <tbody>
                    {datos.datos.filas.map((f: any, i: number) => (
                      <tr key={i} className="border-b border-linea">
                        {datos.datos.columnas.map((c: any) => (
                          <td key={c.clave} className={`p-2 ${c.tipo === 'texto' ? 'text-left' : 'num text-right'} ${c.clave === 'clase' ? 'font-bold' : ''}`}>
                            {c.clave === 'clase' ? <span className={`rounded-lg px-3 py-1 ${f.clase === 'A' ? 'bg-cobrar text-white' : f.clase === 'B' ? 'bg-fiado text-fiado-texto' : 'bg-fondo'}`}>{f.clase}</span> : fmt(f[c.clave], c.tipo)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                  {datos.datos.totales && (
                    <tfoot className="border-t-3 border-tinta font-bold">
                      <tr>{datos.datos.columnas.map((c: any, i: number) => <td key={c.clave} className={`p-2 ${c.tipo === 'texto' ? 'text-left' : 'num text-right'}`}>{i === 0 ? 'TOTAL' : fmt(datos.datos.totales[c.clave], c.tipo)}</td>)}</tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
