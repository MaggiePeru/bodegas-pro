import { AlertTriangle, BellRing, CalendarClock, Coins, LucideIcon, NotebookPen, PackageX, ShoppingCart, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TarjetaPractica } from '../components/Practica';
import { Boton, Cargando, ErrorCarga, Opciones, useDatos } from '../components/ui';
import { api } from '../lib/api';
import { useAuth, useCaja, useConfig } from '../lib/contexto';
import { cantidad, fechaSimple, soles } from '../lib/formato';

export default function Inicio() {
  const { usuario, practica } = useAuth();
  const { caja } = useCaja();
  const { config } = useConfig();
  const [dias, setDias] = useState<number | null>(null);
  const diasUsados = dias ?? config?.diasAlertaVencimiento ?? 15;
  const resumen = useDatos(() => api('/resumen-dia'), []);
  const alertas = useDatos(() => api(`/alertas?dias=${diasUsados}`), [diasUsados]);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl">¡Hola, {usuario?.nombre.split(' ')[0]}!</h1>
        {caja && !caja.abierta ? (
          <Link to="/caja"><Boton color="cobrar" tamano="lg" icono={Wallet}>ABRIR CAJA</Boton></Link>
        ) : (
          <Link to="/vender"><Boton color="cobrar" tamano="lg" icono={ShoppingCart}>EMPEZAR A VENDER</Boton></Link>
        )}
      </div>

      {/* Resumen del día */}
      {resumen.cargando ? <Cargando /> : resumen.error ? <ErrorCarga mensaje={resumen.error} reintentar={resumen.recargar} /> : resumen.datos && (
        <section aria-label="Resumen de hoy" className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Dato titulo="Vendido hoy" icono={ShoppingCart} color="bg-cobrar text-white" valor={soles(resumen.datos.totalVendido)} detalle={`${resumen.datos.cantidadVentas} ${resumen.datos.cantidadVentas === 1 ? 'venta' : 'ventas'}`} />
          <Dato titulo="Cobrado hoy" icono={Coins} color="bg-cielo text-[#05324A]" valor={soles(resumen.datos.montoRecaudado)} detalle="ventas y abonos" />
          <Dato titulo="Fiado por cobrar" icono={NotebookPen} color="bg-fiado text-fiado-texto" valor={soles(resumen.datos.fiadoPendiente)} detalle={`${resumen.datos.clientesConDeuda} ${resumen.datos.clientesConDeuda === 1 ? 'cliente' : 'clientes'}`} />
          <Dato titulo="Avisos" icono={BellRing} color="bg-chicle text-white" valor={`${resumen.datos.productosStockBajo + resumen.datos.lotesPorVencer}`} detalle={`${resumen.datos.productosStockBajo} por acabarse, ${resumen.datos.lotesPorVencer} por vencer`} />
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Se está acabando */}
        <section className="rounded-3xl border-3 border-linea bg-papel p-5">
          <h2 className="mb-4 flex items-center gap-2 text-2xl font-bold"><PackageX className="text-fiado-hover" size={30} /> Se está acabando</h2>
          {alertas.cargando ? <Cargando /> : alertas.datos?.stockBajo.length === 0 ? (
            <p className="text-lg text-suave">Todo con stock suficiente.</p>
          ) : (
            <ul className="space-y-2">
              {alertas.datos?.stockBajo.map((p: any) => (
                <li key={p.id} className="flex items-center justify-between gap-3 rounded-2xl border-3 border-fiado bg-fiado-claro p-3">
                  <div>
                    <p className="text-lg font-bold">{p.nombre}</p>
                    <p className="text-fiado-texto">Quedan {cantidad(p.stockActual, p.unidad)} (mínimo {cantidad(p.stockMinimo, p.unidad)})</p>
                  </div>
                  <span className="shrink-0 rounded-xl bg-papel px-3 py-2 text-center font-bold text-fiado-texto">
                    {p.mensaje === 'AGOTADO' ? 'AGOTADO' : p.diasRestantes !== null ? <>~{Math.floor(p.diasRestantes)} días</> : 'Sin ventas recientes'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Por vencer */}
        <section className="rounded-3xl border-3 border-linea bg-papel p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-2xl font-bold"><CalendarClock className="text-fiado-hover" size={30} /> Por vencer</h2>
            <Opciones valor={diasUsados} alCambiar={setDias} opciones={[7, 15, 30].map((d) => ({ valor: d, texto: `${d} días` }))} />
          </div>
          {alertas.cargando ? <Cargando /> : alertas.datos?.porVencer.length === 0 ? (
            <p className="text-lg text-suave">Nada vence en los próximos {diasUsados} días.</p>
          ) : (
            <ul className="space-y-2">
              {alertas.datos?.porVencer.map((l: any) => {
                const vencido = l.estado === 'VENCIDO';
                return (
                  <li key={l.loteId} className={`flex items-center justify-between gap-3 rounded-2xl border-3 p-3 ${vencido ? 'border-peligro bg-peligro-claro' : 'border-fiado bg-fiado-claro'}`}>
                    <div>
                      <p className="text-lg font-bold">{l.nombre}</p>
                      <p>{cantidad(l.cantidad, l.unidad)}, vence el {fechaSimple(l.fechaVencimiento)}</p>
                    </div>
                    <span className={`shrink-0 rounded-xl bg-papel px-3 py-2 font-bold ${vencido ? 'text-peligro' : 'text-fiado-texto'}`}>
                      {vencido ? <span className="flex items-center gap-1"><AlertTriangle size={20} /> VENCIDO</span> : l.diasParaVencer === 0 ? 'Vence hoy' : l.diasParaVencer === 1 ? 'Mañana' : `${l.diasParaVencer} días`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {alertas.datos?.porVencer.some((l: any) => l.estado === 'VENCIDO') && (
            <p className="mt-3 text-lg">Lo vencido no se puede vender. Dalo de baja en <Link className="font-bold underline" to="/productos">Productos</Link>.</p>
          )}
        </section>
      </div>
      <Link to="/fiado" className="mt-6 inline-flex items-center gap-2 text-lg font-bold underline"><NotebookPen size={22} /> Ver quién debe</Link>
      {!practica && <TarjetaPractica />}
    </div>
  );
}

function Dato({ titulo, valor, detalle, color, icono: Icono }: { titulo: string; valor: string; detalle: string; color: string; icono: LucideIcon }) {
  return (
    <div className={`relative overflow-hidden rounded-3xl p-5 ${color}`}>
      <Icono aria-hidden="true" size={84} strokeWidth={1.8} className="absolute -bottom-3 -right-3 opacity-25" />
      <p className="text-lg font-bold opacity-90">{titulo}</p>
      <p className="num whitespace-nowrap font-display text-3xl font-bold sm:text-4xl">{valor}</p>
      <p className="opacity-90">{detalle}</p>
    </div>
  );
}
