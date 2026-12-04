import { PackagePlus } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { api } from '../lib/api';
import { num, soles } from '../lib/formato';
import { Boton, Campo, Modal, Opciones, Selector, useAviso, useDatos } from './ui';

// ---------------------------------------------------------------- Nuevo producto (pocos clics)
export function ModalNuevoProducto({ alCerrar, alGuardar, codigoInicial = '' }: { alCerrar: () => void; alGuardar: (producto: any) => void; codigoInicial?: string }) {
  const aviso = useAviso();
  const categorias = useDatos(() => api('/categorias'), []);
  const [f, setF] = useState({ nombre: '', codigo: codigoInicial, categoria: '', categoriaNueva: '', esPorPeso: false, unidad: 'KG', precioCompra: '', precioVenta: '', stockInicial: '', stockMinimo: '', vence: '' });
  const [cargando, setCargando] = useState(false);
  const set = (k: keyof typeof f, v: any) => setF((x) => ({ ...x, [k]: v }));
  const ganancia = num(f.precioVenta) - num(f.precioCompra);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setCargando(true);
    try {
      const creado = await api('/productos', {
        method: 'POST',
        body: {
          nombre: f.nombre, codigo: f.codigo.trim() || undefined,
          ...(f.categoria === '__nueva' ? { categoriaNombre: f.categoriaNueva } : { categoriaId: f.categoria }),
          esPorPeso: f.esPorPeso, unidad: f.esPorPeso ? f.unidad : 'UNIDAD',
          precioCompra: num(f.precioCompra), precioVenta: num(f.precioVenta),
          stockMinimo: num(f.stockMinimo), stockInicial: num(f.stockInicial),
          fechaVencimiento: f.vence || undefined,
        },
      });
      aviso(`${f.nombre} creado.`, 'exito'); alGuardar(creado);
    } catch (err: any) { aviso(err.message, 'error'); } finally { setCargando(false); }
  };

  return (
    <Modal titulo="Nuevo producto" alCerrar={alCerrar} ancho="max-w-3xl">
      <form onSubmit={guardar} className="space-y-4">
        {codigoInicial && <p className="rounded-xl bg-cobrar-claro p-3 text-lg">Código escaneado: <b className="num">{codigoInicial}</b></p>}
        <Campo etiqueta="Nombre" value={f.nombre} onChange={(e) => set('nombre', e.target.value)} placeholder="Ej: Atún Florida 170g" required autoFocus />
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Código de barras (opcional)" value={f.codigo} onChange={(e) => set('codigo', e.target.value)} placeholder="Pasa el producto por el lector"
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
          <Selector etiqueta="Categoría" value={f.categoria} onChange={(e) => set('categoria', e.target.value)} required>
            <option value="">Elige una</option>
            {categorias.datos?.map((c: any) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            <option value="__nueva">+ Nueva categoría</option>
          </Selector>
        </div>
        {f.categoria === '__nueva' && <Campo etiqueta="Nombre de la nueva categoría" value={f.categoriaNueva} onChange={(e) => set('categoriaNueva', e.target.value)} required />}
        <div>
          <p className="mb-1 text-lg font-bold">¿Cómo se vende?</p>
          <Opciones valor={f.esPorPeso ? 'peso' : 'unidad'} alCambiar={(v) => set('esPorPeso', v === 'peso')} opciones={[{ valor: 'unidad', texto: 'Por unidad' }, { valor: 'peso', texto: 'Al peso o a granel' }]} />
          {f.esPorPeso && <div className="mt-2"><Opciones valor={f.unidad} alCambiar={(v) => set('unidad', v)} opciones={[{ valor: 'KG', texto: 'Kilo' }, { valor: 'LITRO', texto: 'Litro' }]} /></div>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta={`Te cuesta (S/${f.esPorPeso ? ' por ' + (f.unidad === 'KG' ? 'kilo' : 'litro') : ''})`} inputMode="decimal" value={f.precioCompra} onChange={(e) => set('precioCompra', e.target.value)} required />
          <Campo etiqueta={`Lo vendes a (S/${f.esPorPeso ? ' por ' + (f.unidad === 'KG' ? 'kilo' : 'litro') : ''})`} inputMode="decimal" value={f.precioVenta} onChange={(e) => set('precioVenta', e.target.value)} required
            ayuda={f.precioVenta && f.precioCompra ? `Ganas ${soles(ganancia)} por ${f.esPorPeso ? (f.unidad === 'KG' ? 'kilo' : 'litro') : 'unidad'}` : undefined} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="¿Cuántos tienes ahora?" inputMode="decimal" value={f.stockInicial} onChange={(e) => set('stockInicial', e.target.value)} />
          <Campo etiqueta="Avisarme cuando queden" inputMode="decimal" value={f.stockMinimo} onChange={(e) => set('stockMinimo', e.target.value)} />
          <Campo etiqueta="Vence (opcional)" type="date" value={f.vence} onChange={(e) => set('vence', e.target.value)} />
        </div>
        {ganancia < 0 && <p className="rounded-xl bg-fiado-claro p-3 text-lg font-bold text-fiado-texto">Ojo: lo vendes más barato de lo que te cuesta.</p>}
        <Boton type="submit" color="cobrar" tamano="lg" icono={PackagePlus} ancho cargando={cargando}>GUARDAR PRODUCTO</Boton>
      </form>
    </Modal>
  );
}

