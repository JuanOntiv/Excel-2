import { APP_NAME } from "../../brand";

type LogoProps = {
  /** Lado del cuadro en px (el logo es cuadrado). */
  size?: number;
  className?: string;
};

type Metal = { top: string; side: string; rim: string };

// Colores del dibujo, iguales en los dos temas. favicon.svg repite estos valores.
const WINE: Metal = { top: "#a8324a", side: "#6a1828", rim: "#e08a9b" };
const GOLD: Metal = { top: "#e9b03c", side: "#a9771a", rim: "#f7d58c" };
const LIME: Metal = { top: "#c4ee3d", side: "#8fb31f", rim: "#e6fb9c" };

type StackProps = {
  x: number;
  /** Altura de la base de la pila. */
  base: number;
  coins: number;
  rx: number;
  ry: number;
  /** Grosor de cada moneda. */
  thickness: number;
  metal: Metal;
  /** Estrías del canto; 0 en la versión chica, donde no se distinguen. */
  ridges?: number;
};

/** Pila de monedas, dibujada de abajo hacia arriba. */
function CoinStack({ x, base, coins, rx, ry, thickness, metal, ridges = 0 }: StackProps) {
  return (
    <>
      {Array.from({ length: coins }, (_, i) => {
        const y = base - thickness * (i + 1);
        return (
          <g key={i}>
            <path
              d={`M${x - rx} ${y}V${y + thickness}A${rx} ${ry} 0 0 0 ${x + rx} ${y + thickness}V${y}Z`}
              fill={metal.side}
            />
            {Array.from({ length: ridges }, (_, k) => {
              const angle = (Math.PI * (k + 1)) / (ridges + 1);
              const edgeY = y + ry * Math.sin(angle);
              return (
                <path
                  key={k}
                  d={`M${(x - rx * Math.cos(angle)).toFixed(2)} ${(edgeY + 1.2).toFixed(2)}V${(edgeY + thickness - 1).toFixed(2)}`}
                  stroke={metal.top}
                />
              );
            })}
            <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={metal.top} stroke="var(--hero)" strokeWidth="0.8" />
            <ellipse cx={x} cy={y} rx={rx * 0.7} ry={ry * 0.66} fill="none" stroke={metal.rim} />
          </g>
        );
      })}
    </>
  );
}

/**
 * Logo de la marca: tres pilas de monedas que crecen. Es la versión para tamaños
 * chicos; <LogoArt> es la detallada. public/favicon.svg repite este dibujo sin el cuadro,
 * así que un cambio aquí se copia allá.
 */
export function Logo({ size = 38, className = "" }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={APP_NAME}
      className={`shrink-0 ${className}`}
    >
      <rect width="100" height="100" rx="28" className="fill-hero" />
      <CoinStack x={21} base={75} coins={1} rx={14} ry={6} thickness={15} metal={WINE} />
      <CoinStack x={50} base={75} coins={2} rx={14} ry={6} thickness={15} metal={GOLD} />
      <CoinStack x={79} base={75} coins={3} rx={14} ry={6} thickness={15} metal={LIME} />
    </svg>
  );
}

/** Versión detallada y sin cuadro, de adorno, para superficies `bg-hero` grandes. */
export function LogoArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="8 6 84 84" aria-hidden="true" className={className}>
      <CoinStack x={23} base={82} coins={2} rx={13} ry={5} thickness={7} metal={WINE} ridges={7} />
      <CoinStack x={50} base={82} coins={4} rx={13} ry={5} thickness={7} metal={GOLD} ridges={7} />
      <CoinStack x={77} base={82} coins={6} rx={13} ry={5} thickness={7} metal={LIME} ridges={7} />
      <circle cx="77" cy="20" r="11.5" fill={GOLD.top} />
      <circle cx="77" cy="20" r="9" fill="none" stroke={GOLD.rim} strokeWidth="1.2" />
      <path d="M73.75 15H80.75V17.5H76.25V19H79.75V21.5H76.25V25H73.75Z" fill="#17191c" />
      <path d="M59 27V33M56 30H62M61 11V15M59 13H63" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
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
