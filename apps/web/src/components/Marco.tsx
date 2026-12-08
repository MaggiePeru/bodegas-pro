import { BarChart3, Home, LogOut, NotebookPen, Package, Receipt, Settings, ShoppingCart, Truck, Wallet } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth, useCaja, useConfig } from '../lib/contexto';
import { TiraToldo } from './Kiosko';
import { BarraPractica } from './Practica';

/** Cada opción del menú con su propio color: se aprende por color, no solo por texto. */
const MENU = [
  { a: '/', texto: 'Inicio', icono: Home, color: 'bg-cielo' },
  { a: '/vender', texto: 'Vender', icono: ShoppingCart, color: 'bg-cobrar' },
  { a: '/caja', texto: 'Caja', icono: Wallet, color: 'bg-sol text-tinta' },
  { a: '/fiado', texto: 'Fiado', icono: NotebookPen, color: 'bg-fiado text-fiado-texto' },
  { a: '/ventas', texto: 'Ventas', icono: Receipt, color: 'bg-chicle' },
  { a: '/productos', texto: 'Productos', icono: Package, color: 'bg-uva' },
  { a: '/compras', texto: 'Compras', icono: Truck, color: 'bg-menta', admin: true },
  { a: '/reportes', texto: 'Reportes', icono: BarChart3, color: 'bg-mandarina', admin: true },
  { a: '/ajustes', texto: 'Ajustes', icono: Settings, color: 'bg-[#8A94B8]', admin: true },
];

export function Marco() {
  const { usuario, esAdmin, salir, practica } = useAuth();
  const { caja } = useCaja();
  const { config } = useConfig();
  const items = MENU.filter((m) => !m.admin || esAdmin);

  return (
    <div className="flex h-full flex-col md:flex-row">
      {/* Menú siempre visible, en azul fuerte: a la izquierda en tablet/PC, abajo en celular */}
      <nav aria-label="Menú principal" className={`order-2 flex shrink-0 gap-1 overflow-x-auto p-2 md:order-1 md:w-[124px] md:flex-col md:overflow-y-auto ${practica ? 'bg-tinta' : 'bg-menu'}`}>
        {items.map(({ a, texto, icono: Icono, color }) => (
          <NavLink key={a} to={a} end={a === '/'}
            className={({ isActive }) => `group flex min-h-[78px] min-w-[74px] flex-col items-center justify-center gap-1 rounded-2xl px-1 font-display text-[16px] font-semibold transition-colors ${isActive ? 'bg-sol text-tinta shadow-[0_4px_0_#C99A00]' : 'text-white hover:bg-menu-oscuro'}`}>
            {({ isActive }) => (
              <>
                <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${isActive ? 'bg-papel text-tinta' : `${color} ${color.includes('text-') ? '' : 'text-white'}`}`}>
                  <Icono size={26} strokeWidth={2.4} />
                </span>
                {texto}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="order-1 flex min-h-0 flex-1 flex-col md:order-2">
        <header className="bg-papel">
          {practica ? <BarraPractica /> : <TiraToldo />}
          <div className="flex items-center justify-between gap-3 border-b-3 border-linea px-4 py-2">
            <div className="flex min-w-0 items-center gap-3">
              <span className="truncate font-display text-xl font-semibold sm:text-2xl">{config?.nombreNegocio ?? 'Bodegas Pro'}</span>
              {caja && (
                <NavLink to="/caja" className={`shrink-0 whitespace-nowrap rounded-full border-3 px-3 py-1 font-display text-base font-semibold sm:px-4 ${caja.abierta ? 'border-cobrar bg-cobrar-claro text-cobrar' : 'border-peligro bg-peligro-claro text-peligro'}`}>
                  {caja.abierta ? 'Caja abierta' : 'Caja cerrada'}
                </NavLink>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className="hidden text-lg lg:inline"><b>{usuario?.nombre}</b> <span className="text-suave">({usuario?.rol === 'ADMIN' ? 'Administrador' : 'Vendedor'})</span></span>
              <button onClick={salir} aria-label="Salir" className="flex min-h-[60px] min-w-[60px] items-center justify-center gap-2 rounded-2xl border-3 border-linea px-3 font-display text-lg font-semibold hover:bg-fondo sm:px-4">
                <LogOut size={24} /> <span className="hidden sm:inline">Salir</span>
              </button>
            </div>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
