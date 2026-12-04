import { Candy, Croissant, CupSoda, LucideIcon, Milk, Package, ShowerHead, Snowflake, SprayCan, Wheat } from 'lucide-react';

/** Cada categoría tiene su color e icono: se reconoce de un vistazo, sin leer. */
export interface EstiloCategoria { icono: LucideIcon; fondo: string; claro: string; texto: string }

const ESTILOS: { claves: string[]; estilo: EstiloCategoria }[] = [
  { claves: ['abarrote', 'arroz', 'grano'], estilo: { icono: Wheat, fondo: 'bg-mandarina', claro: 'bg-[#FFE8D6]', texto: 'text-[#8A3A00]' } },
  { claves: ['lacteo', 'leche', 'huevo'], estilo: { icono: Milk, fondo: 'bg-cielo', claro: 'bg-[#DDF2FD]', texto: 'text-[#055A85]' } },
  { claves: ['panaderia', 'pan', 'desayuno'], estilo: { icono: Croissant, fondo: 'bg-sol', claro: 'bg-[#FFF5CC]', texto: 'text-[#6B5200]' } },
  { claves: ['bebida', 'gaseosa'], estilo: { icono: CupSoda, fondo: 'bg-chicle', claro: 'bg-[#FFE0EE]', texto: 'text-[#8C0F47]' } },
  { claves: ['snack', 'golosina', 'galleta', 'dulce'], estilo: { icono: Candy, fondo: 'bg-uva', claro: 'bg-[#EDE4FE]', texto: 'text-[#4B1FA8]' } },
  { claves: ['embutido', 'congelado', 'carne'], estilo: { icono: Snowflake, fondo: 'bg-menta', claro: 'bg-[#D6F7F4]', texto: 'text-[#0B6158]' } },
  { claves: ['limpieza', 'hogar'], estilo: { icono: SprayCan, fondo: 'bg-lima', claro: 'bg-[#E9F7D6]', texto: 'text-[#365A0B]' } },
  { claves: ['higiene', 'personal', 'aseo'], estilo: { icono: ShowerHead, fondo: 'bg-[#5B7BFF]', claro: 'bg-[#E3E9FF]', texto: 'text-[#1F3AA8]' } },
];
const POR_DEFECTO: EstiloCategoria = { icono: Package, fondo: 'bg-suave', claro: 'bg-fondo', texto: 'text-tinta' };

const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function estiloCategoria(nombre?: string | null): EstiloCategoria {
  if (!nombre) return POR_DEFECTO;
  const n = sinTildes(nombre);
  return ESTILOS.find((e) => e.claves.some((c) => n.includes(c)))?.estilo ?? POR_DEFECTO;
}

export function IconoCategoria({ nombre, tam = 'md' }: { nombre?: string | null; tam?: 'sm' | 'md' | 'lg' }) {
  const e = estiloCategoria(nombre);
  const Icono = e.icono;
  const caja = tam === 'lg' ? 'h-16 w-16' : tam === 'sm' ? 'h-9 w-9' : 'h-12 w-12';
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-2xl text-white ${e.fondo} ${caja}`} aria-hidden="true">
      <Icono size={tam === 'lg' ? 36 : tam === 'sm' ? 20 : 28} strokeWidth={2.4} />
    </span>
  );
}
