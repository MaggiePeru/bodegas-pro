import { ReactNode, useId } from 'react';

const ROJO = '#E8322F';
const ROJO_OSCURO = '#B81F22';

/** Toldo a rayas rojo y blanco con borde ondulado, como el de un kiosko de mercado. */
export function Toldo({ franjas = 10, className = '' }: { franjas?: number; className?: string }) {
  const ancho = franjas * 60;
  return (
    <svg viewBox={`0 0 ${ancho} 128`} className={`block w-full ${className}`} preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width={ancho} height="22" rx="8" fill={ROJO_OSCURO} />
      {Array.from({ length: franjas }, (_, i) => {
        const x = i * 60;
        const color = i % 2 === 0 ? ROJO : '#FFFFFF';
        return (
          <g key={i}>
            <path d={`M${x} 18 H${x + 60} V92 A30 30 0 0 1 ${x} 92 Z`} fill={color} />
            <path d={`M${x} 92 A30 30 0 0 0 ${x + 60} 92`} fill="none" stroke="rgba(0,0,0,.12)" strokeWidth="3" />
          </g>
        );
      })}
      <rect x="0" y="18" width={ancho} height="8" fill="rgba(0,0,0,.10)" />
    </svg>
  );
}

/** Tira de toldo para la cabecera de la aplicación (se repite a lo ancho). */
export function TiraToldo() {
  const id = useId().replace(/:/g, '');
  return (
    <svg className="block h-[18px] w-full" aria-hidden="true">
      <defs>
        <pattern id={id} width="44" height="18" patternUnits="userSpaceOnUse">
          <rect width="22" height="8" fill={ROJO} />
          <rect x="22" width="22" height="8" fill="#FFFFFF" />
          <path d="M0 8 H22 A11 10 0 0 1 0 8 Z" fill={ROJO} />
          <path d="M22 8 H44 A11 10 0 0 1 22 8 Z" fill="#FFFFFF" />
        </pattern>
      </defs>
      <rect width="100%" height="18" fill={`url(#${id})`} />
    </svg>
  );
}

/** Kiosko completo: toldo, postes de madera, pizarra blanca al centro (contenido) y mostrador. */
export function Kiosko({ children, letrero }: { children: ReactNode; letrero: string }) {
  return (
    <div className="mx-auto w-[min(94vw,620px)] drop-shadow-[0_18px_24px_rgba(28,34,64,.25)]">
      <Toldo />
      <div className="-mt-3 grid grid-cols-[20px_1fr_20px] gap-2 px-3 sm:grid-cols-[28px_1fr_28px] sm:gap-3 sm:px-5">
        <div className="madera-poste rounded-b-md" />
        <div className="my-3 rounded-2xl border-[6px] border-[#E7D6BD] bg-papel px-5 py-6 sm:px-8">{children}</div>
        <div className="madera-poste rounded-b-md" />
      </div>
      <div className="madera-mostrador flex h-[92px] items-center justify-center rounded-b-xl px-4 pt-3">
        <span className="font-display text-2xl font-bold tracking-wide text-[#7A3E0D] [text-shadow:0_2px_0_#F8D9A8] sm:text-3xl">{letrero}</span>
      </div>
    </div>
  );
}
