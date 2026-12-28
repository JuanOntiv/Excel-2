import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../../context/AuthContextValue";
import { useMonthOverview } from "../../hooks/useMonthOverview";
import { formatCurrencyShort, formatDateOnly } from "../../utils/date";
import { Logo, Wordmark } from "../brand/Logo";
import { Card } from "../ui/Card";
import { AccountMenu } from "./AccountMenu";
import { ADMIN_ITEM, NAV_ITEMS } from "./navItems";

/** Tarjeta de ánimo: cómo va el mes. Sin movimientos o sin datos completos, no se muestra. */
function MoodCard() {
  const { data } = useMonthOverview();
  if (!data || (data.income === 0 && data.expenses === 0)) return null;

  const saved = Math.round((data.income - data.expenses) * 100) / 100;
  const month = formatDateOnly(data.today, { month: "long" });

  return (
    <Card tone="gold" as="div" className="hidden min-[68.75rem]:block">
      <p className="font-extrabold">{saved < 0 ? "Ojo con el ritmo" : "Vas bien"}</p>
      <p className="text-sm">
        {saved < 0
          ? `Salieron ${formatCurrencyShort(-saved)} más de los que entraron.`
          : `Guardaste ${formatCurrencyShort(saved)} en ${month}.`}
      </p>
    </Card>
  );
}

// Menú lateral: 220px desde 1100px; entre 768 y 1099, solo iconos.
export function Sidebar() {
  const { user } = useAuth();
  const items = user?.is_admin ? [...NAV_ITEMS, ADMIN_ITEM] : NAV_ITEMS;

  return (
    <aside className="sticky top-0 z-40 hidden h-dvh w-18 shrink-0 flex-col gap-3 bg-card px-3 py-4 md:flex min-[68.75rem]:w-55">
      <Link
        to="/dashboard"
        aria-label="Inicio de Finsy"
        className="flex min-h-11 items-center justify-center gap-2.5 min-[68.75rem]:justify-start min-[68.75rem]:px-2"
      >
        <Logo size={36} />
        <Wordmark className="hidden pb-1 text-ink min-[68.75rem]:inline" />
      </Link>

      <nav aria-label="Principal" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-0.5">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            aria-label={label}
            title={label}
            className={({ isActive }) =>
              `flex min-h-11 shrink-0 items-center justify-center gap-3 rounded-control text-sm font-semibold min-[68.75rem]:justify-start min-[68.75rem]:px-3 ${
                isActive ? "bg-hero text-white dark:bg-ink dark:text-card" : "text-muted hover:bg-chip hover:text-ink"
              }`
            }
          >
            <Icon size={20} aria-hidden="true" className="shrink-0" />
            <span className="hidden min-[68.75rem]:inline">{label}</span>
          </NavLink>
        ))}
      </nav>

      <MoodCard />
      <AccountMenu placement="sidebar" />
    </aside>
  );
}
