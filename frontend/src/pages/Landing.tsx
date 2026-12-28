import { Car, Clapperboard, HeartPulse, House, Utensils } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { APP_NAME } from "../brand";
import { Logo, Wordmark } from "../components/brand/Logo";
import { ThemeToggle } from "../components/common/ThemeToggle";
import { Card } from "../components/ui/Card";

// Datos de ejemplo de la maqueta: alto de la barra de cada día de diciembre (0 = sin gasto).
const DAYS = [0, 64, 0, 58, 98, 0, 0, 48, 0, 40, 0, 121, 0, 61, 0, 107, 77, 222, 285, 215, 125, 141, 159, 211, 0, 0, 0, 0, 0, 0, 0];
const TODAY = 23;
const RECENT_FROM = 17; // en claro se marcan los días recientes
const HIGHEST = [17, 18]; // en oscuro, los dos días más altos, como en el inicio

const CHIPS: [LucideIcon, string][] = [
  [Utensils, "Comida"],
  [House, "Vivienda"],
  [Clapperboard, "Entretenimiento"],
  [HeartPulse, "Salud"],
  [Car, "Transporte"],
];

const HEADING = "mb-2.5 text-3xl font-extrabold tracking-tight";
const CTA = "inline-flex min-h-14 items-center rounded-control px-7 text-lg font-bold hover:opacity-90";

function barClass(day: number, height: number): string {
  if (day === TODAY) return "fill-gold";
  const light = day >= RECENT_FROM && height > 0 ? "fill-ink" : "fill-[#d5d8dc]";
  if (HIGHEST.includes(day)) return `${light} dark:fill-chart`;
  return `${light} ${height > 0 ? "dark:fill-bar" : "dark:fill-track"}`;
}

function Sample({ className = "text-muted" }: { className?: string }) {
  return <p className={`mt-4 text-xs font-semibold ${className}`}>Datos de ejemplo</p>;
}

function SpendingChart() {
  return (
    <svg
      viewBox="0 0 1440 400"
      preserveAspectRatio="xMaxYMax slice"
      role="img"
      aria-label="Gasto por día de diciembre, con datos de ejemplo; hoy, 24, son $1,375"
      className="block h-[clamp(230px,28vw,400px)] w-full"
    >
      {DAYS.map((height, day) => (
        <rect
          key={day}
          x={Math.round(24 + day * 45.5)}
          y={360 - (height || 10)}
          width="30"
          height={height || 10}
          rx={height ? 8 : 5}
          className={barClass(day, height)}
        />
      ))}
      <g className="fill-ink text-[19px] font-semibold" textAnchor="middle">
        <text x="858" y="61">$1,860</text>
        <text x="1086" y="135" textAnchor="start">Hoy, $1,375</text>
        <text x="39" y="390">1 dic</text>
        <text x="676" y="390">15 dic</text>
        <text x="1404" y="390">31</text>
      </g>
    </svg>
  );
}

export default function Landing() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="bg-card dark:bg-canvas">
        <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 md:px-6">
          <div className="flex items-center gap-2">
            <Logo size={34} />
            <Wordmark className="pb-1" />
          </div>
          <nav aria-label="Cuenta" className="flex items-center gap-1">
            <ThemeToggle />
            <Link to="/login" className="inline-flex min-h-11 items-center px-2 text-sm font-bold sm:px-4 sm:text-base">
              Entrar
            </Link>
            <Link to="/register" className="inline-flex min-h-11 items-center rounded-control bg-ink px-3 text-sm font-bold text-card sm:px-5 sm:text-base">
              Crear cuenta
            </Link>
          </nav>
        </header>

        <section className="mx-auto max-w-7xl px-4 pt-8 text-center md:px-6 md:pt-14">
          <h1 className="text-[clamp(50px,8.2vw,116px)] leading-[0.96] font-extrabold tracking-tighter">
            Tu dinero,<br />a tu ritmo
          </h1>
          <p className="mx-auto mt-5 mb-6 max-w-[29em] text-lg">
            Anota lo que entra y lo que sale. {APP_NAME} aparta tus pagos y te dice cuánto puedes gastar.
          </p>
          <Link to="/register" className={`${CTA} bg-hero text-white dark:bg-lime dark:text-on-accent`}>
            Crear cuenta gratis
          </Link>
        </section>

        <div className="mt-4 overflow-hidden">
          <SpendingChart />
          <p className="px-4 pb-3 text-right text-xs font-semibold text-muted md:px-6">Datos de ejemplo</p>
        </div>
      </div>

      <main className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 md:gap-4 md:px-6 md:py-14">
        <div className="flex flex-wrap gap-3 md:gap-4">
          <Card className="flex flex-[7_1_420px] flex-col md:p-8">
            <h2 className={HEADING}>Sabes cuánto puedes gastar, no solo cuánto tienes</h2>
            <p className="max-w-[25em]">La renta y el internet ya van descontados. Lo que ves ya descuenta tus pagos fijos.</p>
            <div className="mt-auto pt-8">
              <p className="font-semibold">Puedes gastar</p>
              <p className="mt-1 mb-4 text-[clamp(60px,7vw,96px)] leading-none font-extrabold tracking-tighter">$8,420</p>
              <div aria-hidden="true" className="h-4 overflow-hidden rounded-full bg-track">
                <div className="h-full w-[65%] rounded-full bg-ink dark:bg-lime" />
              </div>
              <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-sm">
                <span>Tienes $12,900</span>
                <span>Por pagar $4,480</span>
              </p>
              <Sample />
            </div>
          </Card>

          <Card tone="wine" className="flex flex-[5_1_320px] flex-col md:p-8">
            <h2 className={HEADING}>Los pagos fijos no te sorprenden</h2>
            <p className="max-w-[25em]">Regístralos una vez y {APP_NAME} los tiene presentes cada mes.</p>
            <div className="mt-auto pt-8">
              <ul>
                {[["Sábado 26, internet", "$599"], ["Lunes 28, renta", "$3,881"]].map(([label, amount]) => (
                  <li key={label} className="flex justify-between gap-3 border-t border-white/25 py-3">
                    <span>{label}</span>
                    <b className="text-gold">{amount}</b>
                  </li>
                ))}
              </ul>
              <Sample className="text-white/80" />
            </div>
          </Card>
        </div>

        <div className="flex flex-wrap gap-3 md:gap-4">
          <Card className="flex flex-[5_1_320px] flex-col md:p-8">
            <h2 className={HEADING}>Cada gasto en su lugar</h2>
            <p className="max-w-[25em]">Usa las categorías que vienen listas o crea las tuyas.</p>
            <ul className="mt-7 flex flex-wrap gap-2">
              {CHIPS.map(([Icon, label]) => (
                <li key={label} className="inline-flex min-h-10 items-center gap-2 rounded-chip bg-chip px-4 font-semibold">
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
            <div className="mt-auto">
              <Sample />
            </div>
          </Card>

          <Card tone="lime" className="flex flex-[7_1_420px] flex-col md:p-8">
            <h2 className={HEADING}>Ahorra para algo con nombre</h2>
            <p className="max-w-[25em]">Viaje a Oaxaca: llevas $3,500 de $5,000.</p>
            <div className="mt-auto pt-7">
              <p className="mb-3 text-7xl leading-none font-extrabold tracking-tighter">70%</p>
              <div aria-hidden="true" className="h-4 overflow-hidden rounded-full bg-[#94b622]">
                <div className="h-full w-[70%] rounded-full bg-on-accent" />
              </div>
              <Sample className="text-on-accent/80" />
            </div>
          </Card>
        </div>
      </main>

      <footer className="bg-wine text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-4 py-12 md:px-6">
          <div>
            <p className="text-4xl font-extrabold tracking-tight">Empieza con un gasto</p>
            <p className="mt-2.5 text-white/85">El café de hoy cuenta. Descarga tus movimientos cuando quieras.</p>
          </div>
          <Link to="/register" className={`${CTA} bg-gold text-on-accent`}>
            Crear cuenta gratis
          </Link>
        </div>
      </footer>
    </div>
  );
}
