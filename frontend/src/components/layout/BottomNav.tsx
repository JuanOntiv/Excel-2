import { Link, useLocation } from "react-router-dom";
import { Plus } from "lucide-react";
import { useNewMovement } from "../../context/NewMovementContextValue";
import { MOBILE_NAV_ITEMS, MOVEMENTS_PATHS } from "./navItems";
import type { NavItem } from "./navItems";

export function BottomNav() {
  const { pathname } = useLocation();
  const { openCreate } = useNewMovement();

  function renderItem({ to, label, icon: Icon }: NavItem) {
    const active =
      to === "/movements" ? MOVEMENTS_PATHS.includes(pathname) : pathname === to || pathname.startsWith(`${to}/`);
    return (
      <Link
        key={to}
        to={to}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-11 min-w-0 basis-0 flex-col items-center justify-center gap-[3px] rounded-chip py-[7px] text-[12px] max-[22.5rem]:text-[10px] ${
          // «Movimientos» es la etiqueta más larga: se le da algo más de ancho.
          to === "/movements" ? "grow-[1.25]" : "grow"
        } ${active ? "font-bold text-ink" : "font-medium text-muted"}`}
      >
        <Icon size={22} strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
        <span className="max-w-full truncate">{label}</span>
      </Link>
    );
  }

  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-3 bottom-[calc(14px+env(safe-area-inset-bottom))] z-40 flex items-center rounded-[26px] bg-card px-1.5 py-2 shadow-[0_8px_28px_rgb(10_20_40/0.16)] md:hidden dark:shadow-[0_8px_28px_rgb(10_20_40/0.45)]"
    >
      {MOBILE_NAV_ITEMS.slice(0, 2).map(renderItem)}
      <button
        type="button"
        onClick={() => openCreate()}
        aria-label="Nuevo movimiento"
        className="mx-[5px] flex h-14 w-14 shrink-0 items-center justify-center rounded-[19px] bg-lime text-on-accent"
      >
        <Plus size={26} strokeWidth={2.6} aria-hidden="true" />
      </button>
      {MOBILE_NAV_ITEMS.slice(2).map(renderItem)}
    </nav>
  );
}
