import { APP_NAME } from "../../brand";

type LogoProps = {
  /** Lado del cuadro en px (el logo es cuadrado). */
  size?: number;
  className?: string;
};

/**
 * Logo de la marca: tres barras ascendentes. public/favicon.svg repite el mismo
 * dibujo, así que un cambio aquí se copia allá.
 */
export function Logo({ size = 38, className = "" }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 38 38"
      role="img"
      aria-label={APP_NAME}
      className={`shrink-0 ${className}`}
    >
      <rect width="38" height="38" rx="11" className="fill-hero" />
      <rect x="9" y="20" width="5" height="9" rx="1.5" fill="#ffffff" />
      <rect x="16.5" y="14.5" width="5" height="14.5" rx="1.5" fill="#ffffff" />
      <rect x="24" y="9" width="5" height="20" rx="1.5" className="fill-lime" />
    </svg>
  );
}

/** Nombre de la app como logotipo, en minúsculas. En textos y en la pestaña se usa APP_NAME. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-brand font-extrabold text-[1.6875rem] leading-none tracking-[-0.045em] ${className}`}>
      {APP_NAME.toLowerCase()}
    </span>
  );
}
