import { Link, useLocation, useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { MOBILE_NAV_ITEMS, MOVEMENTS_PATHS } from "./navItems";
import type { NavItem } from "./navItems";

export function BottomNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  function renderItem({ to, label, icon: Icon }: NavItem) {
    const active =
      to === "/movements" ? MOVEMENTS_PATHS.includes(pathname) : pathname === to || pathname.startsWith(`${to}/`);
    return (
      <Link
        key={to}
        to={to}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-chip text-[11px] ${
          active ? "font-extrabold text-ink" : "font-medium text-muted"
        }`}
      >
        <span className={`flex h-7 w-12 items-center justify-center rounded-full ${active ? "bg-chip" : ""}`}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <span className="max-w-full truncate">{label}</span>
      </Link>
    );
  }

  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-center bg-card px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgb(0_0_0/0.08)] md:hidden"
    >
      {MOBILE_NAV_ITEMS.slice(0, 2).map(renderItem)}
      {/* Hasta que exista el formulario global (tarea 6), lleva a Movimientos. */}
      <button
        type="button"
        onClick={() => navigate("/movements")}
        aria-label="Nuevo movimiento"
        className="flex h-12 w-12 items-center justify-center justify-self-center rounded-full bg-hero text-white dark:bg-lime dark:text-on-accent"
      >
        <Plus size={24} aria-hidden="true" />
      </button>
      {MOBILE_NAV_ITEMS.slice(2).map(renderItem)}
    </nav>
  );
}
